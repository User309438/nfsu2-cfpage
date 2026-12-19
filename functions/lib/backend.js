// Where the game's files live, for the four functions: a Cloudflare R2 bucket (binding DATA) or a
// Backblaze B2 bucket (B2_KEY_ID, B2_APP_KEY, B2_BUCKET, and B2_ENDPOINT if you have another one).
//
// getObject(env, key, range) -> { body, size, range? } or null
// headObject(env, key)       -> { size } or null, or { size } for a 416
//
// A range is { offset, length }, { offset } or { suffix }, as R2 takes it. B2 gets the same as a
// "Range: bytes=…" header. B2 answers a complete file with 200 and no Content-Range; then `range`
// is undefined here, and the caller answers 200 and lets the page cut out the bytes it asked for.

const auths = new Map();   // B2 tokens, per key and bucket (a token lasts 24 hours)

async function authorize(env) {
  const base = env.B2_ENDPOINT || 'https://api.backblazeb2.com';
  const r = await fetch(`${base}/b2api/v4/b2_authorize_account`, {
    headers: { Authorization: `Basic ${btoa(`${env.B2_KEY_ID}:${env.B2_APP_KEY}`)}` },
  });
  if (!r.ok) throw new Error(`Backblaze B2 refused the application key (${r.status}): ${(await r.text()).slice(0, 200)}`);
  const j = await r.json();
  const downloadUrl = j.apiInfo?.storageApi?.downloadUrl ?? j.downloadUrl;
  if (!j.authorizationToken || !downloadUrl) throw new Error('Backblaze B2 answered without a token or a download address');
  return { token: j.authorizationToken, downloadUrl };
}

function b2Auth(env, fresh) {
  const cacheKey = `${env.B2_KEY_ID}/${env.B2_BUCKET}`;
  if (fresh) auths.delete(cacheKey);
  if (!auths.has(cacheKey)) auths.set(cacheKey, authorize(env));
  const p = auths.get(cacheKey);
  p.catch(() => auths.delete(cacheKey));
  return p;
}

const b2Url = (env, auth, key) =>
  `${auth.downloadUrl}/file/${encodeURIComponent(env.B2_BUCKET)}/${key.split('/').map(encodeURIComponent).join('/')}`;

/** the reason B2 gave, so the page shows it (a daily cap, a key without readFiles, a wrong key, ...) */
async function b2Failure(r, key) {
  let code = '', msg = '';
  try { const j = await r.json(); code = j.code ?? ''; msg = j.message ?? ''; } catch {}
  const hint = /cap_exceeded/.test(code)
    ? '. The daily Backblaze B2 limit is reached; it resets at 00:00 UTC'
    : '';
  return new Error(`Backblaze B2 answered ${r.status} for ${key}${code ? ` (${code}${msg ? `: ${String(msg).slice(0, 120)}` : ''})` : ''}${hint}`);
}

const rangeHeader = r => r.length !== undefined
  ? `bytes=${r.offset ?? 0}-${(r.offset ?? 0) + r.length - 1}`
  : r.suffix !== undefined ? `bytes=-${r.suffix}` : `bytes=${r.offset ?? 0}-`;

async function b2Get(env, key, range, retried = false) {
  const auth = await b2Auth(env, retried);
  const r = await fetch(b2Url(env, auth, key), {
    headers: { Authorization: auth.token, ...(range ? { Range: rangeHeader(range) } : {}) },
  });
  if (r.status === 401 && !retried) return b2Get(env, key, range, true);
  if (r.status === 404) return null;
  if (r.status === 416) {
    const size = +((/(?:\/|\*\/)(\d+)$/.exec(r.headers.get('content-range') ?? '') ?? [])[1] ?? 0);
    throw Object.assign(new Error('the range is past the end of the file'), { unsatisfiable: true, size });
  }
  if (!r.ok) throw await b2Failure(r, key);

  const m = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(r.headers.get('content-range') ?? '');
  const size = m ? +m[3] : +(r.headers.get('content-length') ?? 0);
  // a whole file, or a range that covers all of it: B2 sends 200 and no Content-Range
  return { body: r.body, size, range: m ? { offset: +m[1], length: +m[2] - +m[1] + 1 } : undefined };
}

async function b2Head(env, key, retried = false) {
  const auth = await b2Auth(env, retried);
  const r = await fetch(b2Url(env, auth, key), { method: 'HEAD', headers: { Authorization: auth.token } });
  if (r.status === 401 && !retried) return b2Head(env, key, true);
  if (r.status === 404) return null;
  if (!r.ok) throw await b2Failure(r, key);
  return { size: +(r.headers.get('content-length') ?? 0) };
}

const noStorage = () => Object.assign(
  new Error('no game data storage: bind an R2 bucket as DATA, or set B2_KEY_ID, B2_APP_KEY and B2_BUCKET'),
  { config: true },
);

export async function getObject(env, key, range) {
  if (env.DATA) return env.DATA.get(key, range ? { range } : undefined);
  if (env.B2_BUCKET) return b2Get(env, key, range);
  throw noStorage();
}

export async function headObject(env, key) {
  if (env.DATA) return env.DATA.head(key);
  if (env.B2_BUCKET) return b2Head(env, key);
  throw noStorage();
}

/** 416 with the file's size, for a range past its end */
export async function unsatisfiable(env, key) {
  const head = await headObject(env, key).catch(() => null);
  return head ? `bytes */${head.size}` : null;
}
