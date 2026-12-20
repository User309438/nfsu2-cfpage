// Game data backup: saves the preloaded game data (the browser's OPFS folder "cache") to one file,
// and loads such a file back into this browser. Same origin as the game, so the game sees the data.
//
// File layout (single pass, no compression):
//   [0..8)              "NFSU2D01"
//   files...            the raw bytes of each file of OPFS "cache" (data files and their ".have" block lists)
//   table               JSON: { v: 1, made: "<date>", files: [{ name, size, off, crc }] }
//   footer (16 bytes)   "NFSU2D01", uint32 LE table length, uint32 LE CRC32 of the table
// It also loads the game data from an offline file (nfsu2-offline.bin, made by make-offline.sh),
// layout "NFSU2O01": its "data/<path>" files go into the browser under the game's cache names.
const MAGIC = 'NFSU2D01';
const OFFLINE_MAGIC = 'NFSU2O01';
const CHUNK = 4 * 1024 * 1024;      // read/write size
const BLOCK = 1048576;              // the game's block size: one ".have" byte per 1 MB
const CACHE_DIR = 'cache';

const enc = new TextEncoder(), dec = new TextDecoder();
const $ = id => document.getElementById(id);
const el = { have: $('have'), save: $('save'), open: $('open'), bar: $('bar'), fill: $('fill'), msg: $('msg') };

let busy = false;
const fmt = n => n >= 1e9 ? `${(n / 1e9).toFixed(2)} GB` : n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.ceil(n / 1e3)} KB`;
function say(text, warn = false) { el.msg.textContent = text; el.msg.classList.toggle('warn', warn); }
function progress(done, total) {
  el.bar.hidden = false;
  el.fill.style.width = `${total ? Math.min(100, (done / total) * 100).toFixed(1) : 0}%`;
}
function setBusy(b) {
  busy = b;
  el.save.disabled = b || !hasData;
  el.open.disabled = b;
}

/* CRC32 (the usual zip/PNG one) */
const CRC = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC[n] = c >>> 0;
}
function crcUpdate(crc, bytes) {
  for (let i = 0; i < bytes.length; i++) crc = CRC[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return crc;
}
const crc32 = bytes => (crcUpdate(0xffffffff, bytes) ^ 0xffffffff) >>> 0;

/** the game's cache folder: the data files and their ".have" block lists, by name */
async function listCache() {
  const root = await navigator.storage.getDirectory();
  let dir;
  try { dir = await root.getDirectoryHandle(CACHE_DIR); } catch { return { dir: null, files: [], total: 0 }; }
  const files = [];
  let total = 0;
  for await (const [name, handle] of dir.entries()) {
    if (handle.kind !== 'file') continue;
    const f = await handle.getFile();
    files.push({ name, handle, size: f.size });
    total += f.size;
  }
  files.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return { dir, files, total };
}

let hasData = false;
async function count() {
  try {
    const { total, files } = await listCache();
    hasData = files.length > 0;
    const blocks = files.filter(f => f.name.endsWith('.have')).length;
    el.have.textContent = hasData
      ? `${fmt(total)} of game data is in this browser (${blocks} files, ${files.length - blocks} block lists).`
      : 'There is no game data in this browser yet. Open the game and press "Preload the game data" first.';
  } catch (e) {
    el.have.textContent = `This browser does not let this page see its storage (${e?.message ?? e}).`;
  }
  el.save.disabled = busy || !hasData;
  el.open.disabled = busy;
}

/* ---------- save ---------- */

async function save() {
  if (busy) return;
  let out = null, parts = null;
  // ask for the file first, while the button click still counts as a user action
  if (window.showSaveFilePicker) {
    try {
      const h = await window.showSaveFilePicker({
        suggestedName: 'nfsu2-preload.bin',
        types: [{ description: 'NFSU2 game data backup', accept: { 'application/octet-stream': ['.bin'] } }],
      });
      out = await h.createWritable();
    } catch (e) {
      if (e?.name === 'AbortError') return;       // the user closed the dialog
      say(`Could not open a file to save to: ${e?.message ?? e}`, true);
      return;
    }
  }
  setBusy(true);
  try {
    const { files, total: sum } = await listCache();
    if (!files.length) throw new Error('There is no game data in this browser to save.');
    if (!out) {
      parts = [];
      say('This browser can only download the file into memory. Use Chrome or Edge if it stops with an error.');
    }
    say('Saving…');
    const total = sum + 64 + files.length * 110;
    let done = 0, off = MAGIC.length, last = 0;
    const write = parts ? async b => { parts.push(b); } : async b => { await out.write(b); };
    await write(enc.encode(MAGIC));
    const table = [];
    for (const it of files) {
      const f = await it.handle.getFile();
      const e = { name: it.name, size: f.size, off, crc: 0 };
      table.push(e);
      let crc = 0xffffffff;
      for (let p = 0; p < f.size; p += CHUNK) {
        const buf = new Uint8Array(await f.slice(p, Math.min(f.size, p + CHUNK)).arrayBuffer());
        crc = crcUpdate(crc, buf);
        await write(buf);
        done += buf.length; off += buf.length;
        const now = performance.now();
        if (now - last > 150) { last = now; progress(done, total); say(`Saving… ${fmt(done)} of ${fmt(sum)}`); }
      }
      e.crc = (crc ^ 0xffffffff) >>> 0;
    }
    const tbuf = enc.encode(JSON.stringify({ v: 1, made: new Date().toISOString(), files: table }));
    await write(tbuf);
    const foot = new Uint8Array(16);
    foot.set(enc.encode(MAGIC), 0);
    const dv = new DataView(foot.buffer);
    dv.setUint32(8, tbuf.length, true);
    dv.setUint32(12, crc32(tbuf), true);
    await write(foot);
    if (parts) {
      const blob = new Blob(parts, { type: 'application/octet-stream' });
      parts = null;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'nfsu2-preload.bin';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      say(`Saved ${files.length} files (${fmt(sum)}) to your Downloads folder as nfsu2-preload.bin. Copy it to your USB drive.`);
    } else {
      await out.close();
      say(`Saved ${files.length} files (${fmt(sum)}) to the file. Copy it to your USB drive.`);
    }
    progress(1, 1);
  } catch (e) {
    try { if (out) await out.abort?.(); } catch {}
    say(`Saving stopped: ${e?.message ?? e}`, true);
    el.bar.hidden = true;
  } finally {
    setBusy(false);
    count();
  }
}

/* ---------- load ---------- */

/* The game finds its cached data by these flat names (the same rule as the game itself):
   the path with other characters replaced by "_", then the size and the modified time. */
const flatName = m => `${m.path.replace(/[^A-Za-z0-9._-]/g, '_')}.${m.size}.${m.mtime}`;

async function manifestByPath() {
  const r = await fetch('/data-manifest', { cache: 'no-store' });
  if (!r.ok) throw new Error(`This page cannot read the game data list (HTTP ${r.status}). Open this page from the game's site.`);
  const m = await r.json();
  const map = new Map();
  for (const e of m?.files ?? []) if (!e.d && typeof e.p === 'string') map.set(e.p, { path: e.p, size: e.s ?? 0, mtime: e.m ?? 0 });
  return map;
}

async function load(file) {
  if (busy) return;
  setBusy(true);
  progress(0, 1);
  let done = 0, total = 0;
  try {
    say('Reading the backup file…');
    const size = file.size;
    if (size < 8 + 16) throw new Error('This file is too small to be a game data backup.');
    const tail = new Uint8Array(await file.slice(size - 16).arrayBuffer());
    const magic = dec.decode(tail.subarray(0, 8));
    if (magic !== MAGIC && magic !== OFFLINE_MAGIC)
      throw new Error('This is not a game data backup file made by this page. Pick the file you saved with "Save to a file", or a full nfsu2-offline.bin with your game data inside.');
    const tv = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);
    const tlen = tv.getUint32(8, true), tcrc = tv.getUint32(12, true);
    if (tlen > size - 8 - 16) throw new Error('This backup file is incomplete or damaged. Copy it to the USB drive again.');
    const tbuf = new Uint8Array(await file.slice(size - 16 - tlen, size - 16).arrayBuffer());
    if (crc32(tbuf) !== tcrc) throw new Error('This backup file is damaged (its list is not correct). Copy it to the USB drive again.');
    let tab;
    try { tab = JSON.parse(dec.decode(tbuf)); } catch { throw new Error('This backup file has a list this page cannot read.'); }
    if (tab?.v !== 1 || !Array.isArray(tab.files)) throw new Error('This backup file has an unknown version. Use the backup page from the same site version.');
    const end = size - 16 - tlen;
    /* items: the files to write into the browser's cache folder. have: blocks for its ".have" list (0 = none) */
    const items = [];
    let leftOut = 0;
    if (magic === MAGIC) {
      for (const e of tab.files) {
        if (typeof e?.name !== 'string' || !/^[A-Za-z0-9._-]+$/.test(e.name) || e.name === '.' || e.name === '..')
          throw new Error('This backup file has a bad file name inside. It cannot be loaded.');
        if (!(e.off >= 8) || !(e.size >= 0) || e.off + e.size > end)
          throw new Error('This backup file is incomplete or damaged. Copy it to the USB drive again.');
        items.push({ name: e.name, off: e.off, size: e.size, crc: e.crc, have: 0 });
      }
    } else {
      const man = await manifestByPath();
      for (const e of tab.files) {
        if (typeof e?.name !== 'string' || !/^[A-Za-z0-9._/-]+$/.test(e.name) || e.name.startsWith('/') || e.name.split('/').includes('..'))
          throw new Error('This offline file has a bad file name inside. It cannot be loaded.');
        if (!(e.off >= 8) || !(e.size >= 0) || e.off + e.size > end)
          throw new Error('This offline file is incomplete or damaged. Copy it to the USB drive again.');
        if (!e.name.startsWith('data/')) continue;    // the site and game.wasm files: the site already has them
        const m = man.get(e.name.slice(5));
        if (!m || m.size !== e.size) { leftOut++; continue; }   // data this site does not use
        items.push({ name: flatName(m), off: e.off, size: e.size, crc: e.crc, have: Math.ceil(e.size / BLOCK) });
      }
      if (!items.length)
        throw new Error('This offline file has no game data inside. Make the full nfsu2-offline.bin with your game folder, or pick the backup file you saved with "Save to a file".');
    }
    total = items.reduce((n, e) => n + e.size + e.have, 0);
    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle(CACHE_DIR, { create: true });
    for (const e of items) {
      const fh = await dir.getFileHandle(e.name, { create: true });
      const w = await fh.createWritable();
      let crc = 0xffffffff, last = 0;
      try {
        for (let p = 0; p < e.size; p += CHUNK) {
          const buf = new Uint8Array(await file.slice(e.off + p, e.off + Math.min(e.size, p + CHUNK)).arrayBuffer());
          crc = crcUpdate(crc, buf);
          await w.write(buf);
          done += buf.length;
          const now = performance.now();
          if (now - last > 150) { last = now; progress(done, total); say(`Loading… ${fmt(done)} of ${fmt(total)}`); }
        }
      } catch (err) {
        try { await w.abort?.(); } catch {}
        await dir.removeEntry(e.name).catch(() => {});
        if (err?.name === 'QuotaExceededError')
          throw new Error('This browser has not enough free disk space for the game data. Free some space and try again.');
        throw err;
      }
      await w.close();
      if (((crc ^ 0xffffffff) >>> 0) !== e.crc) throw new Error(`"${e.name}" did not load correctly. Copy the backup file to the USB drive again.`);
      if (e.have) {
        const hh = await dir.getFileHandle(`${e.name}.have`, { create: true });
        const hw = await hh.createWritable();
        try {
          await hw.write(new Uint8Array(e.have).fill(1));
        } catch (err) {
          try { await hw.abort?.(); } catch {}
          if (err?.name === 'QuotaExceededError')
            throw new Error('This browser has not enough free disk space for the game data. Free some space and try again.');
          throw err;
        }
        await hw.close();
        done += e.have;
      }
    }
    progress(1, 1);
    say(`Loaded ${items.length} files (${fmt(total)}) into this browser.${leftOut ? ` ${leftOut} files in the file are not used by this site and were left out.` : ''} Go back to the game and reload the page: the data is on this device now.`);
  } catch (e) {
    say(`Loading stopped: ${e?.message ?? e}`, true);
    if (!total) el.bar.hidden = true;
  } finally {
    setBusy(false);
    count();
  }
}

el.save.addEventListener('click', save);
el.open.addEventListener('change', () => {
  const f = el.open.files?.[0];
  el.open.value = '';
  if (f) load(f);
});
count();
