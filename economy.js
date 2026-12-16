// PM-SETU · what a trade does for a household: Ravi's home and the family ledger, today and one, three and five years
// after he joins the ITI. The house grows the way village houses do – gas instead of a smoky chulha, then a proper roof
// and a motorbike, then rebar on the roof for the next floor – and the bahi-khata shows why: income against the month's
// spending, and what that income buys once prices have risen.
// Figures are ILLUSTRATIVE for one household (stated on screen), with prices rising 5% a year. Change them in YEARS.
const BASE = new URL('./', import.meta.url).href;
const INFLATION = 0.05;

// income and spending per month, in rupees. Each year's two pages must add up: spending + savings = income.
export const YEARS = {
  0: { label: 'आज', en: 'Today', stage: 0,
       inc: [['पिताजी की दिहाड़ी', "Father's daily wages", 9000]],
       exp: [['राशन', 'Food', 5600], ['लकड़ी-उपले (चूल्हा)', 'Firewood for the chulha', 700], ['बहन की पढ़ाई', "Sister's school", 400],
             ['दवा', 'Medicine', 900], ['मोबाइल', 'Phone', 200], ['बाक़ी सब', 'Everything else', 1700]],
       noteHi: 'महीने के आख़िर में दुकान का उधार बढ़ता जाता है।', noteEn: 'At the end of every month the shop credit grows.',
       newHi: [], newEn: [] },
  1: { label: '1 साल बाद', en: 'Year 1', stage: 1,
       inc: [['पिताजी की दिहाड़ी', "Father's daily wages", 9500], ['रवि: अप्रेंटिसशिप स्टाइपेंड', "Ravi: apprenticeship stipend", 8000]],
       exp: [['राशन', 'Food', 6200], ['गैस सिलेंडर', 'Cooking gas', 950], ['बहन की पढ़ाई', "Sister's school", 700],
             ['दवा', 'Medicine', 700], ['मोबाइल', 'Phone', 300], ['आना-जाना', 'Travel to work', 900], ['बाक़ी सब', 'Everything else', 2000], ['पुराना उधार चुकाया', 'Old shop credit repaid', 1500]],
       newHi: ['गैस कनेक्शन', 'बहन का नया बस्ता', 'बरामदे में बल्ब'], newEn: ['A gas connection', "Sister's new school bag", 'A bulb on the verandah'] },
  3: { label: '3 साल बाद', en: 'Year 3', stage: 3,
       inc: [['पिताजी की दिहाड़ी', "Father's daily wages", 10500], ['रवि: सीएनसी ऑपरेटर', 'Ravi: CNC operator', 18000]],
       exp: [['राशन', 'Food', 7400], ['गैस सिलेंडर', 'Cooking gas', 1050], ['बहन की पढ़ाई, कोचिंग', "Sister's school and tuition", 1500],
             ['दवा', 'Medicine', 800], ['बिजली', 'Electricity', 500], ['मोबाइल, इंटरनेट', 'Phone, internet', 400], ['मोटरसाइकिल की किस्त', 'Motorbike instalment', 2800], ['बाक़ी सब', 'Everything else', 2600]],
       newHi: ['पक्की छत', 'मोटरसाइकिल (किस्त पर)', 'सोलर पैनल', 'बिजली का मीटर'], newEn: ['A concrete roof', 'A motorbike (on instalments)', 'A solar panel', 'An electricity meter'] },
  5: { label: '5 साल बाद', en: 'Year 5', stage: 5,
       inc: [['पिताजी की दिहाड़ी', "Father's daily wages", 11000], ['रवि: सीनियर ऑपरेटर', 'Ravi: senior operator', 25000]],
       exp: [['राशन', 'Food', 8400], ['गैस सिलेंडर', 'Cooking gas', 1100], ['बहन की कॉलेज फ़ीस', "Sister's college fees", 2500],
             ['दवा', 'Medicine', 900], ['बिजली', 'Electricity', 700], ['मोबाइल, इंटरनेट', 'Phone, internet', 500], ['पेट्रोल', 'Petrol', 1200], ['बाक़ी सब', 'Everything else', 3200]],
       newHi: ['ऊपर का कमरा (बन रहा है)', 'कूलर', 'बहन का कॉलेज दाख़िला'], newEn: ['A room upstairs (being built)', 'An air cooler', "Sister's college admission"] },
};
export const YEAR_KEYS = [0, 1, 3, 5];
const sum = l => l.reduce((a, r) => a + r[2], 0);
export function ledgerOf(y) {
  const Y = YEARS[y], income = sum(Y.inc), spend = sum(Y.exp), saved = income - spend;
  const prices = Math.pow(1 + INFLATION, y), real = income / prices / sum(YEARS[0].inc);   // purchasing power vs today
  return { ...Y, year: y, income, spend, saved, prices, real };
}
const rs = n => (n < 0 ? '−' : '') + '₹' + Math.abs(Math.round(n)).toLocaleString('en-IN');

export async function installEconomy(v) {
  const { THREE, scene, camera, toThree, renderer } = v;

  // ---------------------------------------------------------------- Ravi's home (modelled in place, one node per stage)
  const { loadGLB } = await import('./life.js');
  const gltf = await loadGLB(BASE + 'life/ravi_house.bin').catch(e => { console.warn("Ravi's house unavailable", e.message); return null; });
  const home = new THREE.Group(); home.name = "Ravi's home"; scene.add(home);
  const stages = {};
  const env = v.effects.environment;
  if (gltf) {
    // merged per material with the village-life kit's rules (a few draws per stage instead of dozens), if it's there
    for (const o0 of [...gltf.scene.children]) { const o = v.village?.mergeNode && !new URLSearchParams(location.search).has('noMerge') ? v.village.mergeNode(o0) : o0; home.add(o); const m = /^stage_(\d)/.exec(o.name); if (m) stages[+m[1]] = o; }
    home.traverse(o => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true;
      const m = o.material; if (m && !m.userData.settled && !m.name.startsWith('life:') && !(m.defines && 'LIFE_AO' in m.defines)) { m.userData.settled = true; if (env) { m.envMap = env; m.envMapIntensity = .55; }
        m.customProgramCacheKey = () => 'life';
        m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          { vec3 nW = inverseTransformDirection(normal, viewMatrix);
            #ifdef USE_COLOR
              float ao = clamp(vColor.r * 1.15, 0., 1.);
            #else
              float ao = 1.;
            #endif
            totalEmissiveRadiance += diffuseColor.rgb * vec3(.29, .33, .40) * (.83 + .48 * nW.y) * (.35 + .65 * ao); }`); }; } });
  }
  // the house's footprint and the kitchen lean-to on its east side (Blender metres)
  const HOUSE = { x0: -36, x1: -29, y0: -24, y1: -18.5, g: v.groundAt(-32.5, -21) };
  const door = [-32.6, -18.3], gate = [-32.6, -14.0];
  const chulha = v.addSmoke(-28.1, -21.6, HOUSE.g + 2.3, 'hearth');   // Ma's chulha: lit only before the gas connection
  let stage = 0;
  function setStage(n) {
    stage = n; for (const [k, o] of Object.entries(stages)) o.visible = +k === n;
    chulha.on = n === 0; renderer.shadowMap.needsUpdate = true; v.aaa?.invalidate?.();
  }
  setStage(0);

  // camera poses for the home (Blender metres, eye height above the lane)
  const g = HOUSE.g;
  const SHOTS = {
    lane:  { p: [-25.4, -9.2, g + 1.55], t: [-32.4, -20.4, g + 2.1], fov: 38 },    // from the lane, at eye height: yard, verandah, kitchen smoke
    wide:  { p: [-21.5, -4.0, g + 3.2], t: [-32.6, -20.6, g + 2.8], fov: 44 },     // the whole house and the roof
    roof:  { p: [-24.0, -12.5, g + 6.5], t: [-33.0, -21.0, g + 4.2], fov: 46 },    // up at roof level: the tin, then the slab, then the rebar
  };

  // ---------------------------------------------------------------- the bahi-khata: two handwritten pages
  const fl = document.createElement('link'); fl.rel = 'stylesheet';
  fl.href = 'https://fonts.googleapis.com/css2?family=Kalam:wght@400;700&family=Tiro+Devanagari+Hindi&display=swap'; document.head.appendChild(fl);
  // (the side ledger is the full-size page scaled down, not a narrower box: its type is sized for the full page, and in a
  // 600 px box the last rows ran over the footnote and off the bottom of the book)
  const css = document.createElement('style');
  css.textContent = `
    .khata{position:fixed;left:50%;top:50%;z-index:58;width:min(1040px,94vw);aspect-ratio:4/2.55;transform:translate(-50%,-46%) rotate(-.6deg) scale(.96);opacity:0;pointer-events:none;
      transition:opacity .6s ease,transform .8s cubic-bezier(.2,.7,.2,1);filter:drop-shadow(0 22px 40px rgba(0,0,0,.55));color:#23304f}
    .khata.on{opacity:1;transform:translate(-50%,-50%) rotate(-.6deg) scale(1)}
    .khata.side{left:auto;right:2.2vw;top:50%;transform-origin:100% 50%;transform:translate(0,-46%) rotate(.5deg) scale(.63)}
    .khata.side.on{transform:translate(0,-50%) rotate(.5deg) scale(.66)}
    .khata .pg{position:absolute;inset:0;background:#efe3c4 url(${BASE}assets/life/tex/ledger_page.webp) center/100% 100% no-repeat;border-radius:6px}
    .khata .cols{position:absolute;inset:6.5% 5% 7% 5%;display:grid;grid-template-columns:1fr 1fr;gap:9%}
    .khata h3{margin:0 0 2%;font:700 clamp(15px,2.1vw,26px)/1.1 Kalam,cursive;color:#9b1c14;display:flex;justify-content:space-between;align-items:baseline}
    .khata h3 small{font:400 clamp(10px,1vw,13px)/1 Kalam,cursive;color:#5b5446}
    .khata .row{display:grid;grid-template-columns:1fr auto;gap:8px;font:400 clamp(12px,1.45vw,18px)/1.42 Kalam,cursive;align-items:baseline;opacity:0;transform:translateY(3px);transition:opacity .35s,transform .35s}
    .khata.on .row{opacity:1;transform:none}
    .khata .row i{font-style:normal;font-size:.72em;color:#6a6252;display:block;line-height:1.1}
    .khata .row b{font-weight:700;white-space:nowrap}
    .khata .tot{margin-top:2.5%;padding-top:1.5%;border-top:2px solid rgba(155,28,20,.55)}
    .khata .tot b{color:#9b1c14}
    .khata .bal{margin-top:3%;font:700 clamp(14px,1.8vw,22px)/1.3 Kalam,cursive}
    .khata .bal.neg{color:#a3150d} .khata .bal.pos{color:#1d6b3a}
    .khata .bal i{display:block;font:400 .62em/1.3 Kalam,cursive;color:#5b5446}
    .khata .pp{margin-top:3%;padding:2.2% 3%;border:1.5px dashed rgba(35,48,79,.45);border-radius:6px;font:400 clamp(11px,1.25vw,15px)/1.35 Kalam,cursive}
    .khata .pp b{font:700 1.5em/1 Kalam,cursive;color:#1d6b3a}
    .khata .new{margin-top:2.5%;font:400 clamp(11px,1.25vw,15px)/1.4 Kalam,cursive}
    .khata .new span{display:inline-block;margin:2px 6px 2px 0;padding:1px 8px;border-radius:999px;background:rgba(29,107,58,.12);color:#1d4f30}
    .khata .fine{position:absolute;left:5%;right:5%;bottom:2.4%;font:400 clamp(9px,.85vw,11px)/1.2 Inter,system-ui,sans-serif;color:#6a6252;text-align:center}
    .yrs{position:fixed;left:50%;bottom:78px;transform:translateX(-50%);z-index:57;display:none;align-items:center;gap:6px;padding:8px 10px;border-radius:999px;
      background:rgba(18,17,15,.62);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);border:1px solid rgba(255,255,255,.14);font:500 13px Inter,system-ui,sans-serif;color:#f2efe9}
    .yrs.on{display:flex} .yrs span{opacity:.7;margin:0 6px 0 4px}
    .yrs button{background:transparent;border:1px solid transparent;color:#f2efe9;padding:7px 12px;border-radius:999px;cursor:pointer;font:500 13px Inter,system-ui,sans-serif}
    .yrs button.on{background:rgba(255,121,0,.22);border-color:#ff9a3d} .yrs button.x{opacity:.75}
    body.story .yrs{display:none}
    @media(max-width:820px){.khata.side{left:50%;right:auto;top:auto;bottom:120px;width:94vw;transform:translate(-50%,0) scale(.96)}.khata.side.on{transform:translate(-50%,0) scale(1)}.yrs{bottom:96px}}`;
  document.head.appendChild(css);
  const kh = document.createElement('div'); kh.className = 'khata'; kh.setAttribute('aria-live', 'polite');
  kh.innerHTML = '<div class="pg"></div><div class="cols"><div class="l"></div><div class="r"></div></div><div class="fine"></div>';
  document.body.appendChild(kh);
  const L = kh.querySelector('.l'), R = kh.querySelector('.r'), fine = kh.querySelector('.fine');
  let countTimer = 0;
  function renderLedger(y) {
    const d = ledgerOf(y), stagger = (i, el) => { el.style.transitionDelay = (0.08 * i + .15) + 's'; return el; };
    const row = (hi, en, n) => `<div class="row"><span>${hi}<i>${en}</i></span><b data-n="${n}">${rs(0)}</b></div>`;
    L.innerHTML = `<h3>आमदनी <small>Income · ${d.label} · ${d.en}</small></h3>` + d.inc.map(r => row(...r)).join('') +
      `<div class="row tot"><span>कुल आमदनी<i>Total income</i></span><b data-n="${d.income}">${rs(0)}</b></div>` +
      `<div class="pp">क्रय-शक्ति, महँगाई के बाद <i style="font-style:normal;opacity:.7">· purchasing power after rising prices</i><br><b data-x="${d.real}">1.0×</b> &nbsp;आज के मुक़ाबले <span style="opacity:.7">vs today</span></div>` +
      (d.newHi.length ? `<div class="new">इस बार नया · <span style="opacity:.7">new:</span><br>${d.newHi.map((t, i) => `<span title="${d.newEn[i]}">${t}</span>`).join('')}</div>` : '');
    R.innerHTML = `<h3>ख़र्च <small>Spending each month</small></h3>` + d.exp.map(r => row(...r)).join('') +
      `<div class="row tot"><span>कुल ख़र्च<i>Total spending</i></span><b data-n="${d.spend}">${rs(0)}</b></div>` +
      `<div class="bal ${d.saved < 0 ? 'neg' : 'pos'}">${d.saved < 0 ? 'घाटा' : 'बचत'}: <span data-n="${d.saved}">${rs(0)}</span>` +
      `<i>${d.saved < 0 ? (d.noteHi || '') + ' · ' + (d.noteEn || 'A shortfall every month') : 'Saved each month, after everything'}</i></div>`;
    [...kh.querySelectorAll('.row')].forEach((el, i) => stagger(i, el));
    fine.textContent = 'Illustrative figures for one household, not official data · prices assumed to rise 5% a year · हिसाब उदाहरण के लिए';
    // the numbers write themselves in
    cancelAnimationFrame(countTimer); const t0 = performance.now(), dur = 1300;
    const els = [...kh.querySelectorAll('[data-n]')], xs = [...kh.querySelectorAll('[data-x]')];
    const step = now => { const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      els.forEach(el => { el.textContent = rs(+el.dataset.n * e); }); xs.forEach(el => { el.textContent = (1 + (+el.dataset.x - 1) * e).toFixed(1) + '×'; });
      if (k < 1) countTimer = requestAnimationFrame(step); };
    countTimer = requestAnimationFrame(step);
    return d;
  }
  function showLedger(y, { side = false } = {}) {
    if (y == null) { kh.classList.remove('on'); return null; }
    kh.classList.toggle('side', side); const d = renderLedger(y); void kh.offsetWidth; kh.classList.add('on'); return d;
  }

  // ---------------------------------------------------------------- explore: "Ravi's home" and a years-since-ITI switch
  const bar = document.createElement('div'); bar.className = 'yrs';
  bar.innerHTML = '<span>Years since ITI</span>' + YEAR_KEYS.map(y => `<button type="button" data-y="${y}">${y === 0 ? 'Today' : 'Year ' + y}</button>`).join('') + '<button type="button" class="x" data-x="1" aria-label="Close">✕</button>';
  document.body.appendChild(bar);
  const dip = document.createElement('div'); dip.style.cssText = 'position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;z-index:56;transition:opacity .28s ease'; document.body.appendChild(dip);
  // a short dip to black hides the swap, the way a film cuts across time
  async function jump(y, { ledger = true, side = true, dipMs = 280 } = {}) {
    const d = YEARS[y]; if (!d) return;
    if (dipMs) { dip.style.transition = `opacity ${dipMs}ms ease`; dip.style.opacity = 1; await new Promise(r => setTimeout(r, dipMs)); }
    setStage(d.stage); if (ledger) showLedger(y, { side }); [...bar.querySelectorAll('[data-y]')].forEach(b => b.classList.toggle('on', +b.dataset.y === y));
    if (dipMs) { await new Promise(r => setTimeout(r, 60)); dip.style.opacity = 0; }
  }
  function lookFrom(shot, instant) {
    const s = SHOTS[shot]; if (!s) return;
    v.stops.home = { label: "Ravi's home", p: s.p, t: s.t, fov: s.fov, ext: 70, ev: 1.05, g: { wb: [1.03, 1, .96] } };
    v.goStop('home', instant);
  }
  function openHome(y = 0) { lookFrom('lane'); bar.classList.add('on'); jump(y, { dipMs: 0 }); }
  function closeHome() { bar.classList.remove('on'); showLedger(null); }
  bar.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.x) closeHome(); else jump(+b.dataset.y); });
  const ui = document.getElementById('ui');
  if (ui && gltf) { const hb = document.createElement('button'); hb.type = 'button'; hb.textContent = "Ravi's home"; hb.dataset.k = 'home'; hb.onclick = () => openHome(stage); ui.insertBefore(hb, ui.querySelector('[data-k="iti"]')); }
  // leaving for another stop puts the ledger away
  ui?.addEventListener('click', e => { const b = e.target.closest('button'); if (b && b.dataset.k !== 'home') closeHome(); }, true);

  renderer.shadowMap.needsUpdate = true;
  return { home, stages, setStage, get stage() { return stage; }, jump, showLedger, ledgerOf, YEARS, YEAR_KEYS, SHOTS, HOUSE, door, gate, chulha, lookFrom, openHome, closeHome, available: !!gltf };
}
