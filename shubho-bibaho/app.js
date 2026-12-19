{
'use strict';
const $ = id => document.getElementById(id);
const FPS = 30, KEY = 'sb-invite-v3';
const DEF = {
  groom: 'Sumit', bride: 'Pallabi', groomFull: 'Sumit', brideFull: 'Pallabi', groomOf: '', brideOf: '',
  venue: 'Green Valley Resort, Kolkata', venueLabel: 'Venue', rsvpLabel: 'For RSVP & venue details', rsvp: '98990 11963  ·  98990 20790',
  titleBn: 'শুভ বিবাহ', titleEn: 'Shubho Bibaho',
  shloka: 'वक्रतुण्ड महाकाय सूर्यकोटि समप्रभः।\nनिर्विघ्नं कुरु मे देव सर्वकार्येषु सर्वदा॥',
  invite: 'We cordially invite you\nfor the wedding of', joiner: 'with',
  scenes: [
    { id: 's1', kind: 'title', dur: 8 },
    { id: 's2', kind: 'scroll', dur: 8 },
    { id: 's3', kind: 'event', art: 'aiburobhat', title: 'Aiburobhat', date: '21 February 2027', time: '12:00 PM onwards', venue: '', color: '#c8102e', dur: 8 },
    { id: 's4', kind: 'event', art: 'sangeet', title: 'Sangeet', date: '21 February 2027', time: '7:00 PM onwards', venue: '', color: '#b0186e', dur: 8 },
    { id: 's5', kind: 'event', art: 'haldi', title: 'Haldi', date: '22 February 2027', time: '12:00 PM onwards', venue: '', color: '#d98b00', dur: 8 },
    { id: 's6', kind: 'event', art: 'wedding', title: 'Shubho Bibaho', date: '22 February 2027', time: '7:00 PM onwards', venue: '', color: '#c8102e', dur: 8 },
    { id: 's7', kind: 'stay', art: 'stay', title: 'Your Stay', inLabel: 'Check-in', inDate: '21 February 2027', inTime: '10:00 AM', outLabel: 'Check-out', outDate: '23 February 2027', outTime: '10:00 AM', venue: '', color: '#1f7a6a', dur: 8 },
    { id: 's8', kind: 'regards', art: 'regards', title: 'Warm Regards', text: 'We warmly invite you to join us in celebrating these beautiful moments and bless the newlyweds as they begin their journey together.', sign: 'From the Mandal Family', color: '#c8102e', dur: 8 }
  ]
};
const ARTS = { aiburobhat: 'Aiburobhat feast', sangeet: 'Sangeet dance', haldi: 'Haldi', wedding: 'Wedding (shubho drishti)', stay: 'Resort welcome', regards: 'Lakeside dusk' };
const GLOBAL = [
  ['groom', 'Groom (short name)'], ['bride', 'Bride (short name)'],
  ['groomFull', 'Groom on the scroll'], ['brideFull', 'Bride on the scroll'],
  ['groomOf', 'Groom’s parents line', 'ta', 'Son of Mr. … & Mrs. …'], ['brideOf', 'Bride’s parents line', 'ta', 'Daughter of Mr. … & Mrs. …'],
  ['venue', 'Venue (used by every event)'], ['venueLabel', 'Venue label'], ['rsvpLabel', 'RSVP heading'], ['rsvp', 'RSVP phone numbers'],
  ['titleBn', 'Opening title (Bengali)'], ['titleEn', 'Opening title (English)'],
  ['shloka', 'Blessing on the scroll', 'ta'], ['invite', 'Invitation line', 'ta'], ['joiner', 'Word between the names']
];
const FIELDS = {
  title: [], scroll: [],
  event: [['title', 'Event name'], ['date', 'Date'], ['time', 'Time'], ['venue', 'Venue for this event', '', 'Uses the main venue'], ['art', 'Illustration', 'art'], ['color', 'Name colour', 'color']],
  stay: [['title', 'Heading'], ['inLabel', 'Check-in label'], ['inDate', 'Check-in date'], ['inTime', 'Check-in time'], ['outLabel', 'Check-out label'], ['outDate', 'Check-out date'], ['outTime', 'Check-out time'], ['venue', 'Venue', '', 'Uses the main venue'], ['color', 'Heading colour', 'color']],
  regards: [['title', 'Heading'], ['text', 'Message', 'ta'], ['sign', 'Signed'], ['color', 'Heading colour', 'color']]
};
const NAMES = { title: 'Opening title', scroll: 'Invitation scroll' };

let S;
try { S = JSON.parse(localStorage.getItem(KEY)); } catch (e) { }
if (!S || !Array.isArray(S.scenes)) S = structuredClone(DEF);

const cv = $('cv'), cx = cv.getContext('2d');
let t = 2, playing = false, last = 0, music = null, audioEl = null, busy = false;
const undo = [], redo = [];
let snapT = 0;

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tl = () => Invite.timeline(S);
const fmt = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${(s % 60).toFixed(2).padStart(5, '0')}`;

function save(pushUndo) {
  if (pushUndo) { const now = Date.now(); if (now - snapT > 600) { undo.push(JSON.stringify(S)); if (undo.length > 80) undo.shift(); redo.length = 0; } snapT = now; }
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { }
  window.claude?.hot?.snapshot?.(() => S);
}

// ---------- preview ----------
function sizeCanvas() {
  const r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(270, Math.min(1080, Math.round(r.width * dpr)));
  if (cv.width !== w) { cv.width = w; cv.height = Math.round(w * 16 / 9); }
}
function draw() {
  const T = tl();
  Invite.renderFrame(cx, t, S, cv.width / 1080);
  const n = Math.max(1, Math.round(T.total * FPS));
  const f = Math.min(n - 1, Math.round(t * FPS));
  $('scrub').max = n - 1; $('scrub').value = f;
  $('clock').textContent = `Frame ${f + 1} / ${n}  ·  ${fmt(t)} / ${fmt(T.total)}`;
  [...$('chips').children].forEach((b, i) => { const e = T.list[i]; b.classList.toggle('on', !!e && t >= e.start && t < e.end); });
}
function loop(now) {
  if (playing) {
    const T = tl();
    if (audioEl && !audioEl.paused) t = audioEl.currentTime; else t += (now - last) / 1000;
    if (t >= T.total) { t = 0; if (audioEl) audioEl.currentTime = 0; }
  }
  last = now; draw(); requestAnimationFrame(loop);
}
function setPlay(p) {
  playing = p; $('bPlay').textContent = p ? 'Pause' : 'Play';
  if (audioEl) { if (p) { audioEl.currentTime = t; audioEl.play().catch(() => { }); } else audioEl.pause(); }
}
function seekFrame(f) { const n = Math.round(tl().total * FPS); t = Math.max(0, Math.min(n - 1, f)) / FPS; if (audioEl) audioEl.currentTime = t; }
function chips() {
  const T = tl();
  $('chips').innerHTML = T.list.map((e, i) => `<button style="flex-grow:${e.sc.dur}" data-i="${i}" title="${esc(label(e.sc))}">${i + 1}. ${esc(label(e.sc))}</button>`).join('');
}
const label = sc => NAMES[sc.kind] || sc.title || 'Scene';

// ---------- editor ----------
function field(key, lab, type, ph, val, attrs) {
  const id = attrs.id;
  if (type === 'ta') return `<label>${esc(lab)}<textarea id="${id}" ${attrs.data} placeholder="${esc(ph || '')}">${esc(val)}</textarea></label>`;
  if (type === 'color') return `<label>${esc(lab)}<input type="color" id="${id}" ${attrs.data} value="${esc(val || '#c8102e')}"></label>`;
  if (type === 'art') return `<label>${esc(lab)}<select id="${id}" ${attrs.data}>${Object.entries(ARTS).map(([k, v]) => `<option value="${k}" ${k === val ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>`;
  return `<label>${esc(lab)}<input id="${id}" ${attrs.data} value="${esc(val)}" placeholder="${esc(ph || '')}"></label>`;
}
function renderGlobal() {
  $('global').innerHTML = GLOBAL.map(([k, l, ty, ph]) => field(k, l, ty, ph, S[k], { id: 'g-' + k, data: `data-g="${k}"` })).join('');
}
function renderScenes() {
  const open = new Set([...document.querySelectorAll('.scene[open]')].map(d => d.dataset.id));
  let n = 0;
  $('scenes').innerHTML = S.scenes.map((sc, i) => {
    const on = sc.on !== false; if (on) n++;
    const fs = (FIELDS[sc.kind] || []).map(([k, l, ty, ph]) => field(k, l, ty, ph, sc[k], { id: `f-${sc.id}-${k}`, data: `data-s="${i}" data-k="${k}"` })).join('');
    return `<details class="scene ${on ? '' : 'off'}" data-id="${esc(sc.id)}" ${open.has(sc.id) ? 'open' : ''}>
      <summary><span class="num">${on ? n : '–'}</span><b>${esc(label(sc))}</b><small>${esc(sc.date || '')} ${sc.dur}s</small></summary>
      <div class="body"><div class="grid2">${fs}
        <label>Length (seconds)<input type="number" min="2" max="30" step="0.5" id="f-${sc.id}-dur" data-s="${i}" data-k="dur" value="${sc.dur}"></label></div>
        <div class="tools">
          <button data-a="go" data-s="${i}">Preview</button>
          <button data-a="up" data-s="${i}" ${i ? '' : 'disabled'}>Move up</button>
          <button data-a="down" data-s="${i}" ${i < S.scenes.length - 1 ? '' : 'disabled'}>Move down</button>
          <button data-a="hide" data-s="${i}">${on ? 'Hide' : 'Show'}</button>
          ${sc.kind === 'event' ? `<button data-a="dup" data-s="${i}">Duplicate</button><button data-a="del" data-s="${i}">Delete</button>` : ''}
        </div></div></details>`;
  }).join('');
}
function all() { renderGlobal(); renderScenes(); chips(); draw(); }

document.addEventListener('input', e => {
  const el = e.target;
  if (el.dataset.g) { S[el.dataset.g] = el.value; save(true); draw(); chips(); }
  else if (el.dataset.k) {
    const sc = S.scenes[+el.dataset.s]; if (!sc) return;
    sc[el.dataset.k] = el.dataset.k === 'dur' ? Math.max(2, Math.min(30, parseFloat(el.value) || 8)) : el.value;
    save(true); chips(); draw();
    const sm = el.closest('.scene')?.querySelector('summary b'); if (sm) sm.textContent = label(sc);
  }
});
document.addEventListener('change', e => { if (e.target.dataset.k === 'dur') renderScenes(); });
$('scenes').addEventListener('click', e => {
  const b = e.target.closest('button[data-a]'); if (!b) return;
  const i = +b.dataset.s, a = b.dataset.a, L = S.scenes;
  if (a === 'go') { const T = tl(); const e2 = T.list.find(x => x.sc === L[i]); if (e2) { t = e2.start + .01; setPlay(false); } return draw(); }
  undo.push(JSON.stringify(S)); redo.length = 0;
  if (a === 'up' && i > 0) [L[i - 1], L[i]] = [L[i], L[i - 1]];
  if (a === 'down' && i < L.length - 1) [L[i + 1], L[i]] = [L[i], L[i + 1]];
  if (a === 'hide') L[i].on = L[i].on === false;
  if (a === 'dup') L.splice(i + 1, 0, { ...structuredClone(L[i]), id: 's' + Date.now() });
  if (a === 'del') L.splice(i, 1);
  save(); all();
});
$('bAdd').onclick = () => {
  undo.push(JSON.stringify(S)); redo.length = 0;
  const at = S.scenes.findIndex(s => s.kind === 'stay'); const id = 's' + Date.now();
  S.scenes.splice(at < 0 ? S.scenes.length : at, 0, { id, kind: 'event', art: 'wedding', title: 'Reception', date: '23 February 2027', time: '7:00 PM onwards', venue: '', color: '#c8102e', dur: 8 });
  save(); all(); const d = document.querySelector(`.scene[data-id="${id}"]`); if (d) { d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
};
$('bUndo').onclick = () => { if (!undo.length) return; redo.push(JSON.stringify(S)); S = JSON.parse(undo.pop()); save(); all(); };
$('bRedo').onclick = () => { if (!redo.length) return; undo.push(JSON.stringify(S)); S = JSON.parse(redo.pop()); save(); all(); };
$('bReset').onclick = () => { undo.push(JSON.stringify(S)); S = structuredClone(DEF); save(); all(); };

// ---------- transport ----------
$('bPlay').onclick = () => setPlay(!playing);
$('bPrevF').onclick = () => { setPlay(false); seekFrame(Math.round(t * FPS) - 1); };
$('bNextF').onclick = () => { setPlay(false); seekFrame(Math.round(t * FPS) + 1); };
$('bPrevS').onclick = () => { const T = tl(); const i = T.list.findIndex(e => t < e.end); const e = T.list[Math.max(0, (t - T.list[i]?.start < .3 ? i - 1 : i))]; if (e) { t = e.start; if (audioEl) audioEl.currentTime = t; } };
$('bNextS').onclick = () => { const T = tl(); const e = T.list.find(e => e.start > t + .01); if (e) { t = e.start; if (audioEl) audioEl.currentTime = t; } };
$('scrub').oninput = e => { setPlay(false); seekFrame(+e.target.value); };
$('chips').onclick = e => { const b = e.target.closest('button'); if (!b) return; const ev = tl().list[+b.dataset.i]; if (ev) { t = ev.start; if (audioEl) audioEl.currentTime = t; } };
addEventListener('keydown', e => {
  if (e.target.closest('input,textarea,select')) return;
  if (e.key === ' ') { e.preventDefault(); setPlay(!playing); }
  if (e.key === 'ArrowLeft') { e.preventDefault(); setPlay(false); seekFrame(Math.round(t * FPS) - (e.shiftKey ? FPS : 1)); }
  if (e.key === 'ArrowRight') { e.preventDefault(); setPlay(false); seekFrame(Math.round(t * FPS) + (e.shiftKey ? FPS : 1)); }
});

// ---------- music ----------
$('music').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const buf = await f.arrayBuffer();
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    music = await ac.decodeAudioData(buf.slice(0)); ac.close?.();
    if (audioEl) URL.revokeObjectURL(audioEl.src);
    audioEl = new Audio(URL.createObjectURL(f)); audioEl.loop = true;
    msg(`Music loaded: ${f.name} (${music.duration.toFixed(1)} s). It plays with the preview and goes into the export.`);
  } catch (err) { music = null; msg('That file could not be read as audio. Try an MP3, M4A or WAV file.'); }
};

// ---------- export ----------
let dl = null;
(async () => { try { dl = await window.claude?.use?.('downloads'); } catch (e) { dl = null; } })();
function msg(s, html) { const m = $('msg'); if (html) m.innerHTML = s; else m.textContent = s; }
function prog(p) { $('prog').style.width = (p * 100).toFixed(1) + '%'; }
async function deliver(name, blob) {
  const url = URL.createObjectURL(blob);
  const isVid = /\.(mp4|webm)$/.test(name);
  $('out').innerHTML = isVid ? `<video controls playsinline src="${url}"></video>` : '';
  if (dl) {
    try { await dl.save({ filename: name, data: blob }); msg(`Saved ${name} (${(blob.size / 1048576).toFixed(1)} MB).`); return; }
    catch (e) { if (e?.code === 'declined') { msg('The download was declined. Press the button again when you want the file.'); return; } }
  }
  msg(`Ready: <a href="${url}" download="${esc(name)}">${esc(name)}</a> (${(blob.size / 1048576).toFixed(1)} MB). If the link does not download here, open the video above and save it.`, true);
}
$('bFrame').onclick = async () => {
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1920;
  Invite.renderFrame(c.getContext('2d'), t, S, 1);
  c.toBlob(b => deliver(`invite-frame-${Math.round(t * FPS) + 1}.png`, b), 'image/png');
};

async function pickCodec(w, h) {
  for (const codec of ['avc1.640034', 'avc1.640033', 'avc1.64002a', 'avc1.4d0034', 'avc1.42e034', 'avc1.42e02a']) {
    const cfg = { codec, width: w, height: h, bitrate: w >= 1440 ? 20e6 : w >= 1080 ? 12e6 : 6e6, framerate: FPS, avc: { format: 'avc' } };
    try { const r = await VideoEncoder.isConfigSupported(cfg); if (r.supported) return cfg; } catch (e) { }
  }
  return null;
}
async function audioTrack(total) {
  if (!music) return null;
  const sr = 48000, len = Math.round(total * sr);
  const oac = new OfflineAudioContext(2, len, sr);
  const src = oac.createBufferSource(); src.buffer = music; src.loop = music.duration < total;
  const g = oac.createGain(); g.gain.setValueAtTime(1, Math.max(0, total - 2)); g.gain.linearRampToValueAtTime(0, total);
  src.connect(g).connect(oac.destination); src.start();
  const buf = await oac.startRendering();
  for (const codec of ['mp4a.40.2', 'opus']) {
    const cfg = { codec, sampleRate: sr, numberOfChannels: 2, bitrate: 160000 };
    try { if ((await AudioEncoder.isConfigSupported(cfg)).supported) return { buf, cfg, mux: codec === 'opus' ? 'opus' : 'aac' }; } catch (e) { }
  }
  return null;
}
async function exportMP4() {
  const w = +$('res').value, h = Math.round(w * 16 / 9), T = tl(), n = Math.round(T.total * FPS);
  if (!('VideoEncoder' in window)) return exportWebM(w, h, T, n);
  const cfg = await pickCodec(w, h);
  if (!cfg) return exportWebM(w, h, T, n);
  await document.fonts.ready;
  const au = typeof AudioEncoder !== 'undefined' ? await audioTrack(T.total) : null;
  const muxer = new Mp4Muxer.Muxer({
    target: new Mp4Muxer.ArrayBufferTarget(),
    video: { codec: 'avc', width: w, height: h, frameRate: FPS },
    audio: au ? { codec: au.mux, numberOfChannels: 2, sampleRate: 48000 } : undefined,
    fastStart: 'in-memory', firstTimestampBehavior: 'offset'
  });
  let fail = null;
  const ve = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: e => fail = e });
  ve.configure(cfg);
  const c = document.createElement('canvas'); c.width = w; c.height = h; const ctx = c.getContext('2d');
  for (let i = 0; i < n; i++) {
    if (fail) throw fail;
    Invite.renderFrame(ctx, i / FPS, S, w / 1080);
    const vf = new VideoFrame(c, { timestamp: Math.round(i * 1e6 / FPS), duration: Math.round(1e6 / FPS) });
    ve.encode(vf, { keyFrame: i % 60 === 0 }); vf.close();
    while (ve.encodeQueueSize > 6) await new Promise(r => setTimeout(r, 1));
    if (i % 8 === 0) { prog(i / n * (au ? .92 : 1)); msg(`Rendering frame ${i + 1} of ${n}…`); await new Promise(r => setTimeout(r, 0)); }
  }
  await ve.flush(); ve.close();
  if (au) {
    msg('Adding music…');
    const ae = new AudioEncoder({ output: (c2, m) => muxer.addAudioChunk(c2, m), error: e => fail = e });
    ae.configure(au.cfg);
    const L = au.buf.getChannelData(0), R = au.buf.getChannelData(1), step = 4800;
    for (let o = 0; o < L.length; o += step) {
      const k = Math.min(step, L.length - o), data = new Float32Array(k * 2);
      data.set(L.subarray(o, o + k), 0); data.set(R.subarray(o, o + k), k);
      const ad = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: k, numberOfChannels: 2, timestamp: Math.round(o / 48000 * 1e6), data });
      ae.encode(ad); ad.close();
    }
    await ae.flush(); ae.close();
    if (fail) throw fail;
  }
  muxer.finalize(); prog(1);
  await deliver(`shubho-bibaho-${S.groom}-${S.bride}-${w}p.mp4`.replace(/\s+/g, '-'), new Blob([muxer.target.buffer], { type: 'video/mp4' }));
}
async function exportWebM(w, h, T, n) {
  msg('This browser cannot encode MP4 here, so the video is recorded as WebM in real time.');
  const c = document.createElement('canvas'); c.width = w; c.height = h; const ctx = c.getContext('2d');
  const st = c.captureStream(0), tr = st.getVideoTracks()[0];
  if (audioEl) { try { const s2 = audioEl.captureStream ? audioEl.captureStream() : audioEl.mozCaptureStream(); s2.getAudioTracks().forEach(a => st.addTrack(a)); audioEl.currentTime = 0; audioEl.play(); } catch (e) { } }
  const mime = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m));
  const rec = new MediaRecorder(st, { mimeType: mime, videoBitsPerSecond: 10e6 }); const parts = [];
  rec.ondataavailable = e => e.data.size && parts.push(e.data);
  const done = new Promise(r => rec.onstop = r);
  rec.start(); const t0 = performance.now();
  for (let i = 0; i < n; i++) {
    const due = t0 + i * 1000 / FPS, wait = due - performance.now(); if (wait > 0) await new Promise(r => setTimeout(r, wait));
    Invite.renderFrame(ctx, i / FPS, S, w / 1080); tr.requestFrame?.(); if (i % 8 === 0) prog(i / n);
  }
  rec.stop(); await done; if (audioEl) audioEl.pause(); prog(1);
  await deliver(`shubho-bibaho-${w}p.webm`, new Blob(parts, { type: 'video/webm' }));
}
$('bExport').onclick = async () => {
  if (busy) return; busy = true; setPlay(false); $('bExport').disabled = true; $('out').innerHTML = '';
  try { await exportMP4(); } catch (e) { msg('Export stopped: ' + (e?.message || e)); }
  busy = false; $('bExport').disabled = false;
};

// hooks for offline rendering
window.__invite = { get state() { return S; }, set state(v) { S = v; all(); }, frames: () => Math.round(tl().total * FPS), frame(i, w = 1080) {
  const c = window.__c || (window.__c = document.createElement('canvas')); c.width = w; c.height = Math.round(w * 16 / 9);
  Invite.renderFrame(c.getContext('2d'), i / FPS, S, w / 1080); return c.toDataURL('image/jpeg', .94);
} };

function start(d) {
  if (d && Array.isArray(d.scenes)) S = d;
  sizeCanvas(); all();
  document.fonts.ready.then(draw);
  ['40px Galada', '40px "Great Vibes"', '40px Poppins', '700 italic 40px Poppins', 'italic 40px Poppins', '600 italic 40px Poppins', '700 40px Poppins', '40px "Tiro Devanagari Sanskrit"', 'italic 700 40px "Playfair Display"', 'italic 600 40px "Playfair Display"', '700 40px "Playfair Display"', '500 40px Poppins'].forEach(f => document.fonts.load(f, 'অআ अ Aa').then(draw).catch(() => { }));
  new ResizeObserver(() => { sizeCanvas(); draw(); }).observe(cv);
  requestAnimationFrame(loop);
}
const hot = window.claude?.hot;
if (hot?.ready) hot.ready(start); else start(hot?.data);
}
