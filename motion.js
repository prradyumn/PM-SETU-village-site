// The film's motion graphics, in GSAP (from jsDelivr, see the import map): subtitles that light up word by word with the
// voice, a monthly-balance counter that follows the family across the years, whip-pans and film burns between shots, the
// bridge drawn as a line before it is built, a hand-drawn ring that machines itself true on the chuck cut, the hook's word
// written on the water, and the ending, where earlier shots fly into the prints on the wall and the hook's line is answered.
// Everything here is decoration over the film: if GSAP can't load, every call does nothing and the film plays as before.
const DEV = "'Noto Sans Devanagari','Kohinoor Devanagari','Mukta',system-ui,sans-serif";
// letters for animating one at a time, as grapheme clusters, so a Devanagari letter keeps its vowel sign
const graphemes = el => { const t = el.textContent, seg = typeof Intl !== 'undefined' && Intl.Segmenter ? [...new Intl.Segmenter('hi', { granularity: 'grapheme' }).segment(t)].map(x => x.segment) : [...t];
  el.textContent = ''; return seg.map(c => { const s = document.createElement('span'); s.textContent = c; s.style.display = 'inline-block'; s.style.whiteSpace = 'pre'; el.appendChild(s); return s; }); };
const rs = n => (n < 0 ? '−' : n > 0 ? '+' : '') + '₹' + Math.abs(Math.round(n)).toLocaleString('en-IN');

export function createMotion(st) {
  const css = document.createElement('style');
  css.textContent = `
    .mo{position:absolute;inset:0;pointer-events:none;overflow:hidden}
    .mo-whip{position:absolute;inset:0;opacity:0;backdrop-filter:blur(22px) saturate(1.15);-webkit-backdrop-filter:blur(22px) saturate(1.15);
      background:linear-gradient(90deg,rgba(255,236,210,0),rgba(255,236,210,.28) 50%,rgba(255,236,210,0)) no-repeat;background-size:60% 100%}
    .mo-burn{position:absolute;inset:-20%;opacity:0;mix-blend-mode:screen;background:radial-gradient(ellipse 38% 55% at 50% 50%,rgba(255,214,150,.95),rgba(255,130,50,.6) 38%,rgba(190,40,10,.25) 62%,rgba(0,0,0,0) 78%)}
    .mo-bal{position:absolute;left:max(24px,3.4vw);top:calc(var(--bar) + 18px);opacity:0;color:#f5f0e6;text-shadow:0 1px 3px rgba(0,0,0,.8)}
    .mo-bal small{display:block;font:500 clamp(10px,.95vw,12px)/1.4 Inter,system-ui,sans-serif;letter-spacing:.18em;text-transform:uppercase;opacity:.85}
    .mo-bal b{display:block;font:700 clamp(30px,3.6vw,54px)/1.05 Inter,system-ui,sans-serif;font-variant-numeric:tabular-nums;letter-spacing:-.01em}
    .mo svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
    .mo-word{position:absolute;left:8vw;top:calc(var(--bar) + 8vh);font:700 clamp(56px,9vw,150px)/1 Kalam,${DEV};color:rgba(250,244,232,.9);text-shadow:0 2px 18px rgba(0,0,0,.35);opacity:0;white-space:nowrap}
    .mo-pay{position:absolute;left:0;right:0;top:calc(var(--bar) + 2.6vh);text-align:center;opacity:0;color:#f5f0e6;text-shadow:0 2px 10px rgba(0,0,0,.7)}
    .mo-pay .w{position:relative;display:inline-block;font:700 clamp(36px,4.6vw,70px)/1.1 Kalam,${DEV};margin:0 .25em}
    .mo-pay .w svg{position:absolute;left:-6%;top:0;width:112%;height:100%}
    .mo-pay p{margin:.25em 0 0;font:600 clamp(22px,2.6vw,38px)/1.3 ${DEV}} .mo-pay p small{display:block;font:500 clamp(12px,1.2vw,15px)/1.5 Inter,system-ui,sans-serif;letter-spacing:.14em;text-transform:uppercase;opacity:.85}
    .mo-card{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover;opacity:0;box-shadow:0 18px 50px rgba(0,0,0,.5)}
    .st.vert .mo-word{left:6vw;top:16vh}`;
  document.head.appendChild(css);
  const root = document.createElement('div'); root.className = 'mo';
  root.innerHTML = `<div class="mo-whip"></div><div class="mo-burn"></div><div class="mo-bal"><small>महीने की बचत · saved each month</small><b>₹0</b></div>
    <svg class="mo-line"><path fill="none" stroke="#ffe2b0" stroke-width="2.5" stroke-linecap="round" style="filter:drop-shadow(0 0 6px rgba(255,200,120,.9))"/></svg>
    <svg class="mo-ring"><path fill="none" stroke="#fff4e0" stroke-width="3" style="filter:drop-shadow(0 0 8px rgba(255,220,170,.95))"/></svg>
    <div class="mo-word"></div><div class="mo-pay"></div>`;
  st.insertBefore(root, st.querySelector('.st-fade'));
  const $ = s => root.querySelector(s), whipEl = $('.mo-whip'), burnEl = $('.mo-burn'), bal = $('.mo-bal'), balV = bal.querySelector('b');
  const linePath = $('.mo-line path'), ringPath = $('.mo-ring path'), wordEl = $('.mo-word'), payEl = $('.mo-pay');

  // ---------------------------------------------------------------- GSAP, loaded once, lazily
  let G = null, ST = null, MP = false, DS = false, CE = null;
  const ready = Promise.all([import('gsap'), import('gsap/SplitText.js'), import('gsap/DrawSVGPlugin.js'), import('gsap/MorphSVGPlugin.js'), import('gsap/CustomEase.js')])
    .then(([g, s, d, m, c]) => {
      G = g.gsap || g.default; ST = s.SplitText || s.default; CE = c.CustomEase || c.default;
      G.registerPlugin(ST, d.DrawSVGPlugin || d.default, m.MorphSVGPlugin || m.default, CE); MP = DS = true;
      CE.create('burnFlicker', 'M0,0 C0.05,0.6 0.1,0.3 0.16,0.85 0.22,0.55 0.3,1 0.4,0.92 0.55,0.8 0.7,0.95 1,1');
      if (window.__offlineAudio) G.ticker.lagSmoothing(0);   // the social cut: frame-stepped, no catching up
      return true;
    }).catch(e => { console.warn('motion: GSAP unavailable', e); return false; });
  const P = (tl) => new Promise(r => tl.eventCallback('onComplete', r));

  // ---------------------------------------------------------------- subtitles, lit word by word across the line's length
  // unsub() before the subtitle's text changes: a split reverted afterwards would put the old line back
  let subSplits = [];
  function unsub() { subSplits.forEach(s => { G?.killTweensOf(s.words); s.revert(); }); subSplits = []; }
  function sub(el, sec) {
    unsub(); if (!G || !el) return;
    for (const part of el.querySelectorAll('.hi, .en')) {
      const sp = ST.create(part, { type: 'words', wordsClass: 'mo-w' }); subSplits.push(sp);
      const words = sp.words, w = words.map(x => x.textContent.length + 2), tot = w.reduce((a, b) => a + b, 0); let acc = 0;
      G.set(words, { opacity: .28 });
      words.forEach((x, i) => { G.to(x, { opacity: 1, duration: .28, ease: 'power1.out', delay: acc / tot * sec * .88 }); acc += w[i]; });
    }
  }

  // ---------------------------------------------------------------- the family's monthly balance (from the illustrative ledger)
  let balObj = { v: 0 };
  function balance(to, { from, dur = 1.6 } = {}) {
    if (!G) return; if (from != null) balObj.v = from;
    G.to(bal, { opacity: 1, duration: .5 });
    G.to(balObj, { v: to, duration: dur, ease: 'power2.inOut', onUpdate: () => { balV.textContent = rs(balObj.v); } });
    G.to(balV, { color: to < 0 ? '#ff7a66' : '#a8e690', duration: dur * .6 });
  }
  const balanceOff = (sec = .5) => G && G.to(bal, { opacity: 0, duration: sec });

  // ---------------------------------------------------------------- whip-pan: a blur streak; the cut happens at its peak
  async function whip(dir = 1, onPeak) {
    if (!G) { await onPeak?.(); return; }
    const tl = G.timeline();
    tl.fromTo(whipEl, { opacity: 0, backgroundPosition: dir > 0 ? '-60% 0' : '160% 0' }, { opacity: 1, backgroundPosition: '50% 0', duration: .14, ease: 'power2.in' })
      .add(() => onPeak?.())
      .to(whipEl, { opacity: 0, backgroundPosition: dir > 0 ? '160% 0' : '-60% 0', duration: .22, ease: 'power2.out' });
    await P(tl);
  }
  // a film burn: warm light flaring across the frame (the years turning)
  function burn(sec = 1.1) {
    if (!G) return;
    G.fromTo(burnEl, { opacity: 0, xPercent: -28, scale: .8 }, { opacity: .9, xPercent: 6, scale: 1.15, duration: sec * .45, ease: 'burnFlicker' });
    G.to(burnEl, { opacity: 0, xPercent: 30, scale: 1.3, duration: sec * .55, ease: 'power2.in', delay: sec * .45 });
  }

  // ---------------------------------------------------------------- the bridge drawn as a line, ahead of the concrete
  // ends() gives the two ends on screen in CSS px each frame (the camera is craning)
  function bridgeLine(ends, sec = 1.4, hold = 1.2) {
    if (!G) return; const o = { k: 0, a: 1 };
    const upd = () => { const e = ends(); if (!e) return; const [x0, y0, x1, y1] = e, x = x0 + (x1 - x0) * o.k, y = y0 + (y1 - y0) * o.k;
      linePath.setAttribute('d', `M${x0},${y0} L${x},${y}`); linePath.style.opacity = o.a; };
    const tick = () => upd(); G.ticker.add(tick);
    G.timeline({ onComplete: () => { G.ticker.remove(tick); linePath.setAttribute('d', ''); } })
      .to(o, { k: 1, duration: sec, ease: 'power2.inOut' }).to(o, { a: 0, duration: .8 }, `+=${hold}`);
  }

  // ---------------------------------------------------------------- the chuck: a wobbly hand-drawn ring machines itself true
  function ring(cx, cy, r) {
    if (!G) return; const N = 72, pts = k => Array.from({ length: N }, (_, i) => { const a = i / N * Math.PI * 2, rr = r * (1 + k * (.045 * Math.sin(3 * a + 1) + .025 * Math.sin(5 * a + 2.3)));
      return `${(cx + Math.cos(a) * rr).toFixed(1)},${(cy + Math.sin(a) * rr).toFixed(1)}`; });
    const d = k => 'M' + pts(k).join(' L') + ' Z';
    ringPath.setAttribute('d', d(1));
    G.timeline().fromTo(ringPath, { opacity: 0, scale: 1.08, transformOrigin: `${cx}px ${cy}px` }, { opacity: 1, scale: 1, duration: .12 })
      .to(ringPath, MP ? { morphSVG: d(0), duration: .55, ease: 'expo.out' } : { attr: { d: d(0) }, duration: .55, ease: 'expo.out' })
      .to(ringPath, { opacity: 0, duration: .6, ease: 'power1.in' }, '+=.15');
  }

  // ---------------------------------------------------------------- the hook's word, written on the water
  function word(text, { at = 0, hold = 2.4 } = {}) {
    if (!G) return; wordEl.textContent = text; const chars = graphemes(wordEl);
    G.set(wordEl, { opacity: 1 }); G.set(chars, { opacity: 0 });
    G.timeline({ delay: at })
      .fromTo(chars, { opacity: 0, y: 14, filter: 'blur(6px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', stagger: .09, duration: .5, ease: 'power2.out' })
      .to(wordEl, { opacity: 0, duration: .8 }, `+=${hold}`);
  }

  // ---------------------------------------------------------------- the ending: earlier shots fly into the prints on the wall
  // targets: [[x, y, w, h], ...] in CSS px; srcs: image URLs
  async function assemble(srcs, targets) {
    if (!G || !targets) return;
    const cards = srcs.map(src => { const im = new Image(); im.src = src; im.className = 'mo-card'; root.appendChild(im); return im; });
    await Promise.all(cards.map(im => im.decode().catch(() => {})));
    const tl = G.timeline({ onComplete: () => cards.forEach(c => c.remove()) });
    cards.forEach((c, i) => { const [x, y, w, h] = targets[i], at = i * .5;
      tl.set(c, { opacity: 1, left: 0, top: 0, width: innerWidth, height: innerHeight }, at)
        .to(c, { left: x, top: y, width: w, height: h, duration: .9, ease: 'power3.inOut' }, at + .12)
        .to(c, { opacity: 0, duration: .35 }, at + .95); });
    await P(tl);
  }
  // the hook answered: अधूरा is struck through, पूरा written beside it, and the line
  async function payoff(hi, en) {
    if (!G) return;
    payEl.innerHTML = `<span class="w a">अधूरा<svg viewBox="0 0 100 40" preserveAspectRatio="none"><path d="M2,24 C30,20 60,27 98,19" fill="none" stroke="#ff8a5c" stroke-width="3.2" stroke-linecap="round"/></svg></span><span class="w b">पूरा</span><p>${hi}<small>${en}</small></p>`;
    const strike = payEl.querySelector('path'), b = payEl.querySelector('.b'), p = payEl.querySelector('p'), chars = graphemes(b);
    const tl = G.timeline();
    tl.set(payEl, { opacity: 1 }).from(payEl.querySelector('.a'), { opacity: 0, y: 10, duration: .5 })
      .from(strike, DS ? { drawSVG: '0%', duration: .45, ease: 'power2.inOut' } : { opacity: 0, duration: .3 }, '+=.25')
      .to(payEl.querySelector('.a'), { opacity: .55, duration: .3 }, '<.2')
      .from(chars, { opacity: 0, y: 12, filter: 'blur(5px)', stagger: .1, duration: .45, ease: 'power2.out' }, '-=.05')
      .from(p, { opacity: 0, y: 8, duration: .7 }, '+=.15')
      .to(payEl, { opacity: 0, duration: .7 }, '+=1.6');
    await P(tl);
  }

  function clear() {
    if (G) { G.killTweensOf([whipEl, burnEl, bal, balV, balObj, ringPath, linePath, wordEl, payEl]); }
    unsub();
    for (const e of [whipEl, burnEl, bal, wordEl, payEl]) e.style.opacity = 0;
    linePath.setAttribute('d', ''); ringPath.setAttribute('d', ''); root.querySelectorAll('.mo-card').forEach(c => c.remove()); balObj.v = 0;
  }
  return { ready, sub, unsub, balance, balanceOff, whip, burn, bridgeLine, ring, word, assemble, payoff, clear };
}
