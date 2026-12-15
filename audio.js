// PM-SETU · film sound: one music bus, a bed of ambience loops that crossfade between shots, and one-shot effects.
// All recordings are public domain / CC0 (assets/story/audio/sources.json lists each file, its author and its licence).
// The village's own Sound on / off button (aaa.js) mutes this too: both read the same 'pm-setu-muted' setting.
export function createAudio(base = new URL('./assets/story/audio/', import.meta.url).href) {
  let ctx = null, master, buses = {}, have = null;
  const buffers = new Map(), beds = new Map();
  let music = null, duckDepth = 0;

  const muted = () => { try { return localStorage.getItem('pm-setu-muted') === '1'; } catch (e) { return false; } };
  // only the files that exist are ever requested (sources.json), so a missing recording never shows up as a 404
  const manifest = fetch(base + 'sources.json').then(r => r.ok ? r.json() : []).catch(() => [])
    .then(list => { have = new Set((Array.isArray(list) ? list : []).map(e => String(e.file || '').replace(/\.m4a$/, ''))); });

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return ctx; }
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = muted() ? 0 : 1;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3; comp.attack.value = .02; comp.release.value = .3;
    master.connect(comp).connect(ctx.destination);
    for (const [k, g] of [['music', .55], ['amb', .8], ['sfx', .9]]) { const b = ctx.createGain(); b.gain.value = g; b.connect(master); buses[k] = b; }
    // follow the mute button (it lives in aaa.js and only writes localStorage)
    setInterval(() => { const m = muted() ? 0 : 1; if (Math.abs(master.gain.value - m) > .01) master.gain.setTargetAtTime(m, ctx.currentTime, .15); }, 400);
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
  const TRIM = { sfx_handpump: 2.6, sfx_pen: 2.0, sfx_coins: 2.0, sfx_footsteps: 3.0, sfx_shutter: 1.35, sfx_page: 1.35 };
  async function sfx(name, opts = {}) { const b = await load(name); return b ? voice(b, { bus: 'sfx', ...opts, gain: (opts.gain ?? 1) * (TRIM[name] || 1) }) : null; }

  // the ambience bed: { amb_birds: .6, amb_river: .3 } – every loop not named fades out, named ones fade to their level.
  // Call it a beat BEFORE a picture cut and the sound leads the picture (a J-cut).
  async function bed(levels = {}, sec = 1.2) {
    for (const [name, v] of beds) if (!(name in levels)) { v.stop(sec); beds.delete(name); }
    await Promise.all(Object.entries(levels).map(async ([name, lv]) => {
      const cur = beds.get(name); if (cur) { cur.fade(lv, sec); return; }
      const b = await load(name); if (!b) return;
      if (beds.has(name)) return;                                                  // a later call got there first
      beds.set(name, voice(b, { bus: 'amb', gain: lv, loop: true, fadeIn: sec }));
    }));
  }

  // music: crossfade to a track (null fades the current one out)
  async function playMusic(name, { gain = .7, fade = 2.5, offset = 0, loop = false } = {}) {
    const old = music; music = null;
    if (old) old.stop(fade);
    if (!name) return null;
    const b = await load(name); if (!b) return null;
    music = voice(b, { bus: 'music', gain, fadeIn: fade, offset, loop }); music.name = name; music.level = gain; applyDuck(); return music;
  }
  // under a voice line or subtitle the music steps back
  function applyDuck() { if (!ctx) return; buses.music.gain.setTargetAtTime(.55 * (1 - .55 * duckDepth), ctx.currentTime, .25); }
  function duck(on) { duckDepth = on ? 1 : 0; applyDuck(); }

  function stopAll(sec = .6) { if (!ctx) return; for (const v of beds.values()) v.stop(sec); beds.clear(); if (music) { music.stop(sec); music = null; } }

  return { init, load, preload, sfx, bed, music: playMusic, duck, stopAll, ready: manifest, has: n => !!have?.has(n), get ctx() { return ctx; } };
}
