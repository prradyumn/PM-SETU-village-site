// PM-SETU · film sound: one music bus, a bed of ambience loops that crossfade between shots, and one-shot effects.
// Recordings are public domain / CC0, plus a few effects generated for the V2 story with ElevenLabs (assets/story/audio/
// sources.json lists each file, its author and its licence).
// The village's own Sound on / off button (aaa.js) mutes this too: both read the same 'pm-setu-muted' setting.
export function createAudio(base = new URL('./assets/story/audio/', import.meta.url).href) {
  let ctx = null, master, buses = {}, have = null;
  const buffers = new Map(), beds = new Map(), sends = {};
  // a small room's impulse response: decaying stereo noise with its highs dying first (the lab, the corridor)
  function roomIR(c, sec) {
    const n = Math.round(c.sampleRate * sec), b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let lp = 0;
      for (let i = 0; i < n; i++) { const t = i / n, k = .35 + .6 * (1 - t); lp += (Math.random() * 2 - 1 - lp) * k; d[i] = lp * Math.pow(1 - t, 3.2) * (i < c.sampleRate * .012 ? i / (c.sampleRate * .012) : 1); } }
    return b;
  }
  let music = null, duckDepth = 0, swellK = 1, world = null, verb = null;
  // offline (tools/social-cut.mjs): the whole mix is scheduled on an OfflineAudioContext against the page's (virtual) clock
  // and rendered at the end, so a frame-stepped recording gets a sample-exact soundtrack
  const OFF = typeof window !== 'undefined' && window.__offlineAudio;

  const muted = () => { try { return localStorage.getItem('pm-setu-muted') === '1'; } catch (e) { return false; } };
  // only the files that exist are ever requested (sources.json), so a missing recording never shows up as a 404
  const manifest = fetch(base + 'sources.json').then(r => r.ok ? r.json() : []).catch(() => [])
    .then(list => { have = new Set((Array.isArray(list) ? list : []).map(e => String(e.file || '').replace(/\.m4a$/, ''))); });

  function init() {
    if (ctx) { if (!OFF && ctx.state === 'suspended') ctx.resume().catch(() => {}); return ctx; }
    if (OFF) {
      ctx = new OfflineAudioContext(2, Math.ceil(OFF.seconds * 48000), 48000);
      const t0 = performance.now(); Object.defineProperty(ctx, 'currentTime', { get: () => (performance.now() - t0) / 1000 });
    } else ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = muted() && !OFF ? 0 : 1;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3; comp.attack.value = .02; comp.release.value = .3;
    master.connect(comp).connect(ctx.destination);
    // the world (ambience and effects) runs through one low-pass, so a memory or a still can muffle it, and sends to a room
    world = ctx.createBiquadFilter(); world.type = 'lowpass'; world.frequency.value = 20000; world.Q.value = .5; world.connect(master);
    verb = ctx.createConvolver(); verb.buffer = roomIR(ctx, 1.6); const vOut = ctx.createGain(); vOut.gain.value = .9; verb.connect(vOut).connect(master);
    for (const [k, g] of [['music', .55], ['amb', .8], ['sfx', .9], ['vo', 1]]) {
      const b = ctx.createGain(); b.gain.value = g; b.connect(k === 'amb' || k === 'sfx' ? world : master); buses[k] = b;
      if (k === 'amb' || k === 'sfx') { const s = ctx.createGain(); s.gain.value = 0; b.connect(s).connect(verb); sends[k] = s; }
    }
    // close bird calls (dawn()): slices of the birdsong bed with its low dawn hush filtered off, so only the calls come through
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1500; hp.Q.value = .6; hp.connect(buses.amb); buses.dawn = hp;
    // follow the mute button (it lives in aaa.js and only writes localStorage)
    if (!OFF) setInterval(() => { const m = muted() ? 0 : 1; if (Math.abs(master.gain.value - m) > .01) master.gain.setTargetAtTime(m, ctx.currentTime, .15); }, 400);
    return ctx;
  }
  async function load(name) {
    await manifest; if (!have.has(name)) return null;
    if (!buffers.has(name)) buffers.set(name, fetch(base + name + '.m4a').then(r => r.ok ? r.arrayBuffer() : null)
      .then(b => b && init().decodeAudioData(b)).catch(() => null));
    return buffers.get(name);
  }
  const preload = names => Promise.all(names.map(load));

  // a voice: buffer source -> its own gain (fades) -> optional stereo pan -> bus
  function voice(buf, { bus = 'sfx', gain = 1, loop = false, rate = 1, pan = 0, at = 0, offset = 0, fadeIn = 0 } = {}) {
    const c = init(), src = c.createBufferSource(), g = c.createGain(), t = c.currentTime + at;
    src.buffer = buf; src.loop = loop; src.playbackRate.value = rate;
    let node = src.connect(g);
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; node = g.connect(p); } else node = g;
    node.connect(buses[bus]);
    g.gain.setValueAtTime(fadeIn ? 0 : gain, t); if (fadeIn) g.gain.linearRampToValueAtTime(gain, t + fadeIn);
    src.start(t, loop ? (offset || Math.random() * buf.duration) % buf.duration : offset);
    return {
      src, g, get duration() { return buf.duration / rate; },
      fade(to, sec = .8) { const n = c.currentTime; g.gain.cancelScheduledValues(n); g.gain.setValueAtTime(g.gain.value, n); g.gain.linearRampToValueAtTime(to, n + sec); },
      stop(sec = .4) { const n = c.currentTime; g.gain.cancelScheduledValues(n); g.gain.setValueAtTime(g.gain.value, n); g.gain.linearRampToValueAtTime(0, n + sec); try { src.stop(n + sec + .05); } catch (e) {} },
    };
  }

  // one-shot effect; returns its voice (or null if that recording isn't there)
  // some recordings came in quieter than the rest (spiky sources kept clean rather than limited): bring them up to match
  const TRIM = { sfx_handpump: 2.6, sfx_pen: 2.0, sfx_coins: 2.0, sfx_footsteps: 3.0, sfx_shutter: 1.35, sfx_page: 1.35,
    sfx_gas_ignite: 1.4, sfx_paper_slide: 1.6, sfx_ripple: 1.5, sfx_trowel_hammer: 1.3, sfx_glass_clink: 1.3 };
  async function sfx(name, opts = {}) { const b = await load(name); return b ? voice(b, { bus: 'sfx', ...opts, gain: (opts.gain ?? 1) * (TRIM[name] || 1) }) : null; }

  // any file by URL (the voice-over, when the mix is rendered offline)
  const urlBufs = new Map();
  async function playUrl(url, opts = {}) {
    if (!urlBufs.has(url)) urlBufs.set(url, fetch(url).then(r => r.ok ? r.arrayBuffer() : null).then(b => b && init().decodeAudioData(b)).catch(() => null));
    const b = await urlBufs.get(url); return b ? voice(b, { bus: 'vo', ...opts }) : null;
  }
  // an effect timed to END a given number of seconds from now (a riser that resolves on the stamp)
  async function sfxEndingIn(name, sec, opts = {}) { const b = await load(name); if (!b) return null; return sfx(name, { ...opts, at: Math.max(0, sec - b.duration / (opts.rate || 1)) }); }
  // the space the world sounds in: 0 dry (outdoors) .. 1 a hard room; and how muffled it is (Hz of the low-pass)
  function space(wet = 0, sec = 1) { if (!init()) return; const n = ctx.currentTime; for (const k in sends) sends[k].gain.setTargetAtTime(wet * (k === 'sfx' ? .5 : .3), n, sec / 3); }
  function muffle(hz = 20000, sec = 1) { init(); world.frequency.cancelScheduledValues(ctx.currentTime); world.frequency.setValueAtTime(world.frequency.value, ctx.currentTime); world.frequency.exponentialRampToValueAtTime(Math.max(80, hz), ctx.currentTime + Math.max(.02, sec)); }
  // the music steps up for a moment (the stamp, the last span of the bridge) and settles back
  function swell(k = 1.5, sec = 1.5, hold = 2) { swellK = k; applyDuck(sec); setTimeout(() => { swellK = 1; applyDuck(sec * 1.6); }, (sec + hold) * 1000); }
  // offline only: render everything scheduled so far, as a 16-bit stereo WAV
  async function render() {
    if (!OFF || !ctx) return null; const b = await ctx.startRendering(), n = b.length, out = new DataView(new ArrayBuffer(44 + n * 4));
    const w = (o, s) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
    w(0, 'RIFF'); out.setUint32(4, 36 + n * 4, true); w(8, 'WAVEfmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 2, true);
    out.setUint32(24, b.sampleRate, true); out.setUint32(28, b.sampleRate * 4, true); out.setUint16(32, 4, true); out.setUint16(34, 16, true); w(36, 'data'); out.setUint32(40, n * 4, true);
    const L = b.getChannelData(0), R = b.getChannelData(1);
    for (let i = 0; i < n; i++) { out.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true); out.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i])) * 32767, true); }
    return out.buffer;
  }

  // the outdoor beds play as two copies of the loop from different points, panned apart: a wide, enveloping field
  // instead of one recording in the middle (uncorrelated, so .72 each keeps the level the same)
  const WIDE = new Set(['amb_birds', 'amb_river', 'amb_wind']);
  function wide(buf, lv, sec) {
    const o = { bus: 'amb', loop: true, fadeIn: sec }, a = voice(buf, { ...o, gain: lv * .72, pan: -.6 }), b = voice(buf, { ...o, gain: lv * .72, pan: .6, rate: .985 });
    return { fade(to, s) { a.fade(to * .72, s); b.fade(to * .72, s); }, stop(s) { a.stop(s); b.stop(s); } };
  }
  // dawn: single birds calling close by, now left, now right, now nearer, over the bed (0 stops them)
  let dawnLv = 0, dawnOn = false;
  async function dawn(level = .4) {
    dawnLv = level; if (!level || dawnOn) return;
    const b = await load('amb_birds'); if (!b || !dawnLv || dawnOn) return; dawnOn = true;
    const call = () => {
      if (!dawnLv || !ctx) { dawnOn = false; return; }
      const len = .8 + Math.random() * 1.7, g = dawnLv * (.45 + Math.random() * .65), v = voice(b, { bus: 'dawn', gain: g, pan: (Math.random() * 2 - 1) * .85,
        offset: Math.random() * (b.duration - len - .1), fadeIn: .18, rate: .95 + Math.random() * .12 }), t = ctx.currentTime;
      v.g.gain.setValueAtTime(g, t + len - .45); v.g.gain.linearRampToValueAtTime(0, t + len); try { v.src.stop(t + len + .05); } catch (e) {}
      setTimeout(call, (.6 + Math.random() * 2.2) * 1000);
    };
    call();
  }
  // the current track's level, if it is that track (the morning score creeping in under the montage, then opening up)
  function musicLevel(name, gain, sec = 2) { if (!music || music.name !== name) return false; music.fade(gain, sec); music.level = gain; return true; }

  // the ambience bed: { amb_birds: .6, amb_river: .3 } – every loop not named fades out, named ones fade to their level.
  // Call it a beat BEFORE a picture cut and the sound leads the picture (a J-cut).
  async function bed(levels = {}, sec = 1.2) {
    for (const [name, v] of beds) if (!(name in levels)) { v.stop(sec); beds.delete(name); }
    await Promise.all(Object.entries(levels).map(async ([name, lv]) => {
      const cur = beds.get(name); if (cur) { cur.fade(lv, sec); return; }
      const b = await load(name); if (!b) return;
      if (beds.has(name)) return;                                                  // a later call got there first
      beds.set(name, WIDE.has(name) ? wide(b, lv, sec) : voice(b, { bus: 'amb', gain: lv, loop: true, fadeIn: sec }));
    }));
  }

  // music: crossfade to a track (null fades the current one out)
  async function playMusic(name, { gain = .7, fade = 2.5, offset = 0, loop = false } = {}) {
    const old = music; music = null;
    if (old) old.stop(fade);
    if (!name) return null;
    const b = await load(name); if (!b) return null;
    music = voice(b, { bus: 'music', gain, fadeIn: fade, offset, loop }); music.name = name; music.level = gain; music.t0 = ctx.currentTime; music.off = loop ? null : offset; applyDuck(); return music;
  }
  // where the current track is (seconds into the file), for cutting on its beats; null for a loop that started at random
  function musicPos() { return music && music.off != null && ctx ? { name: music.name, t: ctx.currentTime - music.t0 + music.off } : null;
  }
  // under a voice line or subtitle the music steps back
  function applyDuck(sec = .75) { if (!ctx) return; buses.music.gain.setTargetAtTime(.55 * swellK * (1 - .55 * duckDepth), ctx.currentTime, sec / 3); }
  function duck(on) { duckDepth = on ? 1 : 0; applyDuck(); }

  function stopAll(sec = .6) { dawnLv = 0; if (!ctx) return; for (const v of beds.values()) v.stop(sec); beds.clear(); if (music) { music.stop(sec); music = null; } space(0, .3); muffle(20000, .3); swellK = 1; applyDuck(); }

  return { init, load, preload, sfx, sfxEndingIn, playUrl, bed, dawn, music: playMusic, musicLevel, musicPos, duck, space, muffle, swell, render, offline: !!OFF, stopAll, ready: manifest, has: n => !!have?.has(n), get ctx() { return ctx; } };
}
