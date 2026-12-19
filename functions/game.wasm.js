// GET /game.wasm from R2 (binding DATA) or Backblaze B2: the game module, about 36 MB, which is over
// the 25 MiB limit for a file that Cloudflare Pages serves as a static asset.
import { getObject } from './lib/backend.js';

const ISO = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'X-Content-Type-Options': 'nosniff',
};

export async function onRequestGet({ request, env, waitUntil }) {
  const plain = (status, text) => new Response(text, {
    status, headers: { ...ISO, 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
  let obj;
  try { obj = await getObject(env, 'game.wasm'); }
  catch (e) { return plain(e?.config ? 500 : 502, `the module could not be read: ${String(e?.message ?? e)}\n`); }
  if (!obj) return plain(404, 'the module is not uploaded yet\n');
  const cache = request.method === 'GET' && typeof caches !== 'undefined' && caches.default ? caches.default : null;
  if (cache) {
    try { const hit = await cache.match(request); if (hit) return hit; } catch {}
  }
  const res = new Response(request.method === 'HEAD' ? null : obj.body, {
    headers: {
      ...ISO,
      'Content-Type': 'application/wasm',
      'Content-Length': String(obj.size),
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
  if (cache) {
    try {
      const put = cache.put(request, res.clone());
      if (waitUntil) waitUntil(put); else put.catch(() => {});
    } catch {}
  }
  return res;
}

export const onRequestHead = onRequestGet;
