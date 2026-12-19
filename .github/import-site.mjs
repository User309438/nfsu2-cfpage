// One-time import of the built page into dist/, taken from the live site, with the
// game module retry fix applied to main.js. The result is checked against the tested build.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const BASE = 'https://nfsu2-static.pages.dev/';
const LIVE_MAIN_SHA = '3634ff47d297ca040888ba0e88c599198d594f9b37494e9b46c3dcde72d71080';
const PATCHED_MAIN_SHA = 'adbc4bdf2c10a0a51c1de545d7f393ede42e258bf4911b278ced7a52eb4101d3';
const FILES = [
  'audio/worklet.js', 'backup.html', 'backup.js', 'boot.js', 'changelog.json', 'data-manifest',
  'favicon-16.png', 'favicon-32.png', 'flags.png', 'game.json', 'gpu/png-worker.js', 'horns.dat',
  'host/game-worker.js', 'host/io-worker.js', 'host/predownload-worker.js', 'icon-180.png',
  'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'index.html',
  'lang/chinese.json', 'lang/czech.json', 'lang/danish.json', 'lang/dutch.json', 'lang/french.json',
  'lang/german.json', 'lang/greek.json', 'lang/hungarian.json', 'lang/italian.json', 'lang/japanese.json',
  'lang/korean.json', 'lang/polish.json', 'lang/portuguese.json', 'lang/russian.json', 'lang/slovak.json',
  'lang/spanish.json', 'lang/swedish.json', 'lang/thai.json', 'lang/turkish.json', 'lang/ukrainian.json',
  'lastfm.html', 'lastfm.js', 'main.css', 'main.js', 'manifest.json', 'net/worker.js', 'server.js', 'sw.js',
];

const sha = buf => crypto.createHash('sha256').update(buf).digest('hex');

function patchMain(s) {
  function rep(a, b) {
    const n = s.split(a).length - 1;
    if (n !== 1) throw new Error('patch: count ' + n + ' for: ' + a.slice(0, 80));
    s = s.replace(a, () => b);
  }
  rep(
    'async function Y_(n){for(let e=1;;e++){let t=await fetch("/game.json",{cache:"no-store",signal:n});if(!t.ok)throw new Error(`/game.json: HTTP ${t.status} (build the game module on the Mac: web/build.sh)`);let r=await t.json(),s=new URL(r.module?`/game.wasm?v=${encodeURIComponent(r.module)}`:"/game.wasm",location.href).href,i=await fetch(s,{cache:r.module?"default":"no-cache",signal:n});if(i.status===409&&e<3){await i.body?.cancel();continue}if(!i.ok)throw new Error(`/game.wasm: HTTP ${i.status}`);return{info:r,url:s,r:i}}}',
    'async function Y_(n,e=0){for(let t=1;;t++){let r=await fetch("/game.json",{cache:"no-store",signal:n});if(!r.ok)throw new Error(`/game.json: HTTP ${r.status} (build the game module on the Mac: web/build.sh)`);let s=await r.json(),i=new URL(s.module?`/game.wasm?v=${encodeURIComponent(s.module)}${e?`&retry=${e}`:""}`:`/game.wasm${e?`?retry=${e}`:""}`,location.href).href,o=await fetch(i,{cache:e?"no-store":s.module?"default":"no-cache",signal:n});if(o.status===409&&t<3){await o.body?.cancel();continue}if(!o.ok)throw new Error(`/game.wasm: HTTP ${o.status}`);return{info:s,url:i,r:o}}}'
  );
  rep(
    'async function wy(n,e){let t=performance.now(),{info:r,url:s,r:i}=await Y_(e),',
    'async function wy(n,e,t=0){let t0=performance.now(),{info:r,url:s,r:i}=await Y_(e,t),'
  );
  rep(
    '[l]=await Promise.all([WebAssembly.compileStreaming(i),o]),c=performance.now()-t,',
    '[l]=await Promise.all([WebAssembly.compileStreaming(i),o]),c=performance.now()-t0,'
  );
  rep(
    'je=await wy((n,e)=>{Su(e?n/e:0),Tn==="boot"&&ww(ye("Loading the game: {got} of {total}.",{got:Be(n),total:Be(e)}))}),Su(1),z.add(',
    'je=await wy((n,e)=>{Su(e?n/e:0),Tn==="boot"&&ww(ye("Loading the game: {got} of {total}.",{got:Be(n),total:Be(e)}))},void 0,js),Su(1),z.add('
  );
  rep(
    'En(Se("module",h("Game module"),"fail",h("The game didn\'t load. Trying again in {n} s, or press Retry."),"MODULE-LOAD",{n:e})),_T=setTimeout(',
    'N("#log-btn").hidden=!1,En(Se("module",h("Game module"),"fail",h("The game didn\'t load. Trying again in {n} s, or press Retry.")+" "+String(n?.message??n).slice(0,300),"MODULE-LOAD",{n:e})),_T=setTimeout('
  );
  return s;
}

for (const name of FILES) {
  const res = await fetch(BASE + name, { cache: 'no-store' });
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  let buf = Buffer.from(await res.arrayBuffer());
  if (name === 'main.js') {
    if (sha(buf) !== LIVE_MAIN_SHA) throw new Error('the live main.js is not the version this patch was made for');
    buf = Buffer.from(patchMain(buf.toString('utf8')), 'utf8');
    if (sha(buf) !== PATCHED_MAIN_SHA) throw new Error('the patched main.js does not match the tested build');
    if (!buf.toString('utf8').includes('retry=${e}')) throw new Error('patch marker missing');
  }
  const out = path.join('dist', name);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, buf);
  console.log(name, buf.length);
}
fs.rmSync('.github/import-site.mjs');
fs.rmSync('.github/workflows/import-site.yml');
console.log('import done');
