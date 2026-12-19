// One-time import of the built page into dist/, taken from the live site, with the
// game module retry fix applied to main.js. Every file is checked against the tested build.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const BASE = 'https://nfsu2-static.pages.dev';
const LIVE_MAIN_SHA = '3634ff47d297ca040888ba0e88c599198d594f9b37494e9b46c3dcde72d71080';
const PATCHED_MAIN_SHA = 'adbc4bdf2c10a0a51c1de545d7f393ede42e258bf4911b278ced7a52eb4101d3';
const URLS = { 'index.html': '/', 'backup.html': '/backup', 'lastfm.html': '/lastfm' };
const EXPECTED = {
  'audio/worklet.js': '4f092f3958344c2aab1801fc83db0ddce833f1e860e301b9811d8dd95767d300',
  'backup.html': 'e7f52e4f4c6635e7dcaacc134ac39c1d8881ba14325b172034e4294758e11cb5',
  'backup.js': '8bddc4bc636c96afc483ff8509181de3c4e16d4d3ee1a8cf9b0e541b4f8fda67',
  'boot.js': '9da8edbf52beb2cbdb9e2d2faed88e612cb903df816d3d00b53e21cbcb540535',
  'changelog.json': 'b3d31fb81893f617fbe6bf6b2f1f90734b968eb304475c058b35501136de8b94',
  'data-manifest': '7f854008f5e0ed64e714d608123a7a9fafa1e8931c96f75e8af3ae7ea9f724eb',
  'favicon-16.png': '841877251a08146e7cd4ec45cd208431627cb51bf23d2d35f4443cd2bb7c55c5',
  'favicon-32.png': 'aff78a88ada814de92572e27f52e815ada57b79cbe8459f1c3f0af636fc63d30',
  'flags.png': '0a9b98b56d448b1e39d159911ccf56dfec76c100adcb708eaac2a0d750b76de2',
  'game.json': 'e2c4b34f5962cc60a5be26fe1e446af3c72676f24aff44df345ac7e652e3174a',
  'gpu/png-worker.js': '6dafb7634fe8686fad0db71b8d01e35c319528bb6709cb906ca34bb3226e2699',
  'horns.dat': '770f4bfae3b67413dd727e12d060934089dd9118ea0713a695372b51eb732679',
  'host/game-worker.js': '99c7cdbd69f94fd0410ca8d19691856faed6abc3916ddfc8f6194ccba7ca6975',
  'host/io-worker.js': '4de1d30c6910b38a6e5c865c55e0a12ebc4bf83fdd97667ffcf01291a6e07e9f',
  'host/predownload-worker.js': '169a3da37130e096712b84be9e9e2051e4f59a3caa792c9f22f4f3a462168286',
  'icon-180.png': '471b3e4d65f39106bf96e01c157f67150519389c902309aabd38554cd9dd32ec',
  'icon-192.png': 'd5197cb7cc60f0973dcb62d22daac7f092f01ca357082d0444cff72ca9c8de73',
  'icon-512.png': 'b74dc33acaa22b37e89f6aecdc70286ffe275fc3100f6678b34c61ec7f225b34',
  'icon-maskable-512.png': '93bbd473565694d6507626a69e8b8a32782a820a08017572c270e93bbafd9766',
  'index.html': 'a6d914c3f766998b29717793a92b5d686aead3379b115a36861969240b9b1a51',
  'lang/chinese.json': 'aaf1d2179c7a980bcc20e3c0f1ded4f8f22cf62c3860bb4809289da2f3347a84',
  'lang/czech.json': 'feaf64e63f965dc48a1e8fe8343c5a832629d99fe2fe7fea8ddcc75be9430c17',
  'lang/danish.json': '4a7af10e27ba2f79b676518b156847781cb086b0ae56b772c9e21528d4cd8ec5',
  'lang/dutch.json': '16b9d7e931f2a2fd99fef7425d261d406f0d54f7e427b5f37a494b0c64ad11fd',
  'lang/french.json': '21cdd09fb41b5b95b215f521a1afa3074abab26a4d97e8d8b3d88737e400f09e',
  'lang/german.json': 'dac0bfbf42c624187e48a8d91698291f48b2a7b51b39d89f3cb4b1d3bb9aefe6',
  'lang/greek.json': '4d3b5c7ce21d547132b1d52203d9b387956fb8e94a7652ba648196874687ea51',
  'lang/hungarian.json': 'f991a47a3e627de5968e44039ea961998c4737472fe104f5f24184e4bed1e920',
  'lang/italian.json': '703d49ac1e89171bbe3d6a71714ccc67071a53cc9bd8fded9adc921daca6915d',
  'lang/japanese.json': '57085ba1b8402ce0ca7e410c947c7863d5bf8c73be6194f5c5b6f22c4327ace8',
  'lang/korean.json': 'a1f709e2c6864fbfbd854ca5e86e1b85601061f50836de2930a0639d54df78c4',
  'lang/polish.json': '7bdf79bb25c00e9b69606f5c7a75ff7df681ed937f38c947855b02fac8621e33',
  'lang/portuguese.json': 'f5b3ac9a4d2c9f9b632f3973ba7617dbd617af6db36f09a5dc16535177a13133',
  'lang/russian.json': 'fa10890562220dfdaba2ba3aedd9ffa93744309dccb056152dd278f7c2a1a4e1',
  'lang/slovak.json': '4f5c5e59bed14160100ef077793b68fccf4eed8811d31093afc6f31765baee2c',
  'lang/spanish.json': '46435be43c72bfc18de9e0ea3d22d44b026ac441035f5b48f4f6115323daa5a9',
  'lang/swedish.json': '5f8fad963edf547ac4b13ab4e3a4e08de03e7073086af1e89d03c7a71f974fd1',
  'lang/thai.json': 'ee9474a2c11f6dfe0b25bc8ff417e72d67cf0032756cfe502240e5fee0f003bc',
  'lang/turkish.json': '7fa199c506fdc47da06e008351d724cf0d72409a9bbe9a3b8e85b1be648e8fa4',
  'lang/ukrainian.json': '3e94f3acdd640c913e4534c0c08d94de378c4d7c2a8cda21cc5546932fb04516',
  'lastfm.html': 'b1f8ea5b360681f48eb5020d58c4629a9c76b82c81e89acf461178a1886e03d9',
  'lastfm.js': '05cf1d15f99477ca0f0a17593e6fb5c5e58915186d870027989c61ad6eb72a70',
  'main.css': '0dba37be138091298ee99191c673a81f61733b5f75ef6c8a41136e5a7a83571f',
  'manifest.json': '99824516bfc5f1f61d96a55895ca97aa755bc668d699cc14d98e90561c0b2126',
  'net/worker.js': 'a8f4603f9a9d33179ac9f4faadb1be843e126167c7d11f93908a49aed46c2780',
  'server.js': 'a8161428911971b6e040c380dbecc4636afd1d0e8bc1fdc940a34f8113184a60',
  'sw.js': '2ace5258dcfed5ecf67c4b3e835808ab5563e5f0696336833fec4fdb3b944a07',
};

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

async function get(name) {
  const url = BASE + (URLS[name] ?? '/' + name);
  let last = new Error(`${name}: not fetched`);
  for (let i = 1; i <= 5; i++) {
    try {
      const res = await fetch(url, { cache: 'no-store', headers: { 'User-Agent': 'curl/8.5.0', 'Accept': '*/*' } });
      if (res.ok) return Buffer.from(await res.arrayBuffer());
      last = new Error(`${name}: HTTP ${res.status} from ${url}`);
      if (res.status < 500 && res.status !== 429) break;
    } catch (e) {
      last = new Error(`${name}: ${e?.message ?? e} from ${url}`);
    }
    await new Promise(r => setTimeout(r, i * 1500));
  }
  throw last;
}

for (const name of ['main.js', ...Object.keys(EXPECTED)]) {
  let buf = await get(name);
  if (name === 'main.js') {
    if (sha(buf) !== LIVE_MAIN_SHA) throw new Error('the live main.js is not the version this patch was made for');
    buf = Buffer.from(patchMain(buf.toString('utf8')), 'utf8');
    if (sha(buf) !== PATCHED_MAIN_SHA) throw new Error('the patched main.js does not match the tested build');
  } else if (sha(buf) !== EXPECTED[name]) {
    throw new Error(`${name}: downloaded bytes do not match the tested build`);
  }
  const out = path.join('dist', name);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, buf);
  console.log(name, buf.length);
}
fs.rmSync('.github/import-site.mjs');
fs.rmSync('.github/workflows/import-site.yml');
console.log('import done');
