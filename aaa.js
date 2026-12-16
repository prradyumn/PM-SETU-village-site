// Installed against the village's existing renderer. All visual switches share
// one public interface: __v.aaa.set('dust', false) or ?off=dust,bloom.
export function install(v = window.__v) {
  const { THREE, renderer, composer, camera, scene, effects: e } = v;
  const query = new URLSearchParams(location.search);
  const phone = matchMedia('(pointer:coarse) and (max-width:1000px)').matches;
  const disabled = new Set((query.get('off') || '').split(','));
  const flags = Object.fromEntries(['grade','edges','bloom','dust','ambience','reflectionCache','shadowCache']
    .map(name => [name, !disabled.has(name)]));
  const top = Math.min(devicePixelRatio || 1, 2);
  // the quality ladder, heaviest first: render scale, MSAA samples, N8AO, bloom, dust. Never below scale 1 on a desktop: under
  // that a Retina screen looks softer than a plain one. Measured at the street stop on an Air-sized Retina view (M5, fps):
  // 29 · 50 · 75 · ~110 · 144 · 177. The two middle steps keep a base-chip Air (about half that GPU) anti-aliased at 60 fps
  // instead of falling straight from 1.3x with AO to 1x with neither AO nor MSAA.
  const ladder = phone
    ? [{ s: Math.min(top, 1.25), msaa: 4, dust: 1 }, { s: 1, msaa: 4, dust: 1 }, { s: .85, msaa: 4 }, { s: .7, msaa: 0 }]
    : [{ s: Math.min(top, 2), msaa: 4, ao: 1, bloom: 1, dust: 1 }, { s: Math.min(top, 1.6), msaa: 4, ao: 1, dust: 1 },
       { s: Math.min(top, 1.3), msaa: 2, ao: 1 }, { s: Math.min(top, 1.15), msaa: 2 }, { s: 1, msaa: 2 }, { s: 1, msaa: 0 }];
  const scales = ladder.map(t => t.s);
  // start where this GPU is likely to hold its refresh rate, so the first seconds don't stutter while the ladder settles
  // (it still climbs back up after ~5 s when there is headroom): a base Apple M chip (Air, base MacBook Pro) or integrated
  // Intel graphics starts two steps down
  const gpuName = (() => { try { const gl = renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); return x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''; } catch { return ''; } })();
  const modest = /Apple M\d+(?!\s*(Pro|Max|Ultra))\b|Intel/i.test(gpuName);
  let tier = query.has('tier') ? Math.min(+query.get('tier'), ladder.length - 1) : phone ? 2 : modest ? 2 : 0;
  const shadowModels = scene.children.filter(o => o.isInstancedMesh && Array.isArray(o.material) && o.material.every(m => !m.colorWrite));
  // the invisible tree canopies only ever cast shadows: put them on a layer only the sun's shadow camera renders
  const sunL = scene.children.find(o => o.isDirectionalLight && o.castShadow);
  if (sunL) { sunL.shadow.camera.layers.enable(2); for (const mesh of shadowModels) mesh.layers.set(2); }
  const cachedFocus = new THREE.Vector3(Infinity,0,0);
  let cachedExtent = 0;

  const gd = e.grade;
  // the village's own grade pass is the whole colour pipeline (AgX, sRGB, Premiere LUT): leave it alone and don't re-tune bloom for it
  const linear = !!gd.uniforms.uLutK;
  gd.uniforms.uGrade = { value: 1 }; gd.uniforms.uEdges = { value: 1 };
  gd.uniforms.uPixel = { value: new THREE.Vector2() };
  Object.assign(gd.material.uniforms, gd.uniforms);
  if (!linear) gd.material.fragmentShader = `
    uniform sampler2D tDiffuse; uniform vec2 uPixel; uniform float uGrade, uEdges;
    varying vec2 vUv;
    float luma(vec3 c){return dot(c, vec3(.2126,.7152,.0722));}
    void main(){
      vec3 c=texture2D(tDiffuse,vUv).rgb;
      if(uEdges>.5){
        vec3 a=texture2D(tDiffuse,vUv+vec2(uPixel.x,0.)).rgb;
        vec3 b=texture2D(tDiffuse,vUv-vec2(uPixel.x,0.)).rgb;
        vec3 d=texture2D(tDiffuse,vUv+vec2(0.,uPixel.y)).rgb;
        vec3 f=texture2D(tDiffuse,vUv-vec2(0.,uPixel.y)).rgb;
        float dx=abs(luma(a)-luma(b)), dy=abs(luma(d)-luma(f));
        vec3 along=dx>dy?(d+f)*.5:(a+b)*.5;
        c=mix(c,along,.19*smoothstep(.05,.22,max(dx,dy)));
      }
      if(uGrade>.5){
        float l=luma(c);
        // AgX has already compressed the scene. Apply the print curve to
        // luminance in display space to avoid pushing shadow hues apart.
        float printL=mix(l,l*l*(3.-2.*l),.32);
        printL+=.008*(1.-smoothstep(.06,.30,l));
        c=vec3(printL)+(c-l)*mix(.88,1.06,smoothstep(.11,.44,l));
        float shoulder=smoothstep(.43,.91,l);
        c+=vec3(.020,.015,-.019)*shoulder;
        c.g+=.42*max(0.,min(c.r,c.b)-c.g)*shoulder;
        c.g-=max(c.g-max(c.r,c.b),0.)*.08;
        vec2 q=vUv-.5;c*=1.-dot(q,q)*.17;
      }
      gl_FragColor=vec4(c,1.);
    }`;
  gd.material.needsUpdate = true;
  // One draw call for a sparse layer of airborne seed husks in the morning light.
  const p = new Float32Array(66 * 3);
  let seed=735;const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  for(let i=0;i<p.length;i++)p[i]=random();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(p,3));
  const dustMaterial = new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{uTime:{value:0},uScale:{value:1}},
    vertexShader:`uniform float uTime,uScale; varying float a;
      void main(){vec3 eye=cameraPosition;vec3 w=position*22.;
        w.x+=uTime*.30; w.z+=sin(uTime*.40+position.y*13.)*.28;
        w=eye+mod(w-eye+11.,22.)-11.;vec4 mv=viewMatrix*vec4(w,1.);
        a=.32*(1.-smoothstep(6.,10.7,length(w-eye)))*smoothstep(.8,3.,-mv.z);
        gl_Position=projectionMatrix*mv;gl_PointSize=max(2.,uScale*(1.6+1.4*position.y));
      }`,
    fragmentShader:`varying float a;void main(){float r=length(gl_PointCoord-.5);
      gl_FragColor=vec4(.98,.85,.63,a*(1.-smoothstep(.1,.5,r)));}`
  });
  const dust=new THREE.Points(geo,dustMaterial);dust.frustumCulled=false;scene.add(dust);
  const river=e.water, reflect=river.onBeforeRender;
  const eye=new THREE.Vector3(Infinity,0,0), rotation=new THREE.Quaternion();
  let lastWater=-1000;
  // Drawn from inside the main render (three's Water does it from onBeforeRender) the reflection gets a render state of its
  // own, and its light set carries a different version number from the main one's, though the lights are the same: every
  // material drawn in both was then re-resolved to its program twice a frame (getParameters + the cache key, about 1 ms of
  // JS a frame). mirror() draws it just before the main render instead, in the same render state. Only on frames where the
  // shadow map is clean: when it is about to be redrawn the reflection has to come after that, so it stays where it was.
  let mirrored=-1,tickNo=0;
  function mirror(){
    if(!river.visible||renderer.shadowMap.needsUpdate||renderer.shadowMap.autoUpdate)return;
    camera.updateMatrixWorld();drawMirror.call(river,renderer,scene,camera);mirrored=tickNo;
  }
  river.onBeforeRender=function(...args){if(mirrored!==tickNo)drawMirror.apply(this,args);};
  function drawMirror(...args){
    const now=performance.now(), moved=eye.distanceToSquared(camera.position)>.0004 || rotation.angleTo(camera.quaternion)>.001;
    // while you play the camera is close and always moving: half-rate reflections, hidden by the ripples
    if((!flags.reflectionCache || moved || now-lastWater>2500) && !(v.play?.active && (++waterFrame&1))){
      // far crop cards never show in the river: skip them in the reflection render
      const skip=scene.children.filter(o=>o.userData.noReflect&&o.visible);skip.forEach(o=>o.visible=false);
      reflect.apply(this,args);skip.forEach(o=>o.visible=true);eye.copy(camera.position);rotation.copy(camera.quaternion);lastWater=now;
    }
  };
  let waterFrame=0;
  const sound=ambience(v);
  function configure(){
    const scale=query.has('render')?1:scales[tier];renderer.setPixelRatio(scale);composer.setPixelRatio(scale);composer.setSize(innerWidth,innerHeight);
    gd.uniforms.uPixel.value.set(1/(innerWidth*scale),1/(innerHeight*scale));
    gd.uniforms.uGrade.value=Number(flags.grade);
    gd.uniforms.uEdges.value=Number(flags.edges);
    if(!linear)gd.enabled=flags.grade||flags.edges;
    dust.visible=flags.dust && !!ladder[tier].dust;dustMaterial.uniforms.uScale.value=scale;
    e.bloom.enabled=flags.bloom && !!ladder[tier].bloom;
    if(!linear){e.bloom.threshold=2.25;e.bloom.strength=.11;e.bloom.radius=.35;}
    // Use one beauty render at all tiers. Baked occlusion persists on phones.
    e.ao.enabled=!!ladder[tier].ao && !query.has('noao');
    // MSAA only where the scene itself is drawn: N8AO's beauty target, or the composer's buffers when AO is off
    const msaa=query.has('msaa')?+query.get('msaa'):ladder[tier].msaa, setS=(t,n)=>{if(t&&t.samples!==n){t.samples=n;t.dispose();}};
    setS(e.ao.beautyRenderTarget,msaa);
    setS(composer.readBuffer,e.ao.enabled?0:msaa); setS(composer.writeBuffer,e.ao.enabled?0:msaa);
    e.beauty.enabled=!e.ao.enabled;
    sound.enable(flags.ambience);
  }
  // Adaptive quality, judged against what the screen can actually show. The refresh cap (30 Hz in Low Power Mode, 60, 120 on
  // ProMotion) is the fastest rate ever sustained, snapped up to a standard rate: running at the cap is not "slow", so a
  // 30 fps-capped Mac keeps full resolution. Too slow for 2 windows: one tier down. Comfortably at the cap for a while: one
  // tier back up (5 s, then longer after each time that tier proved too heavy; twice too heavy and it stays down).
  const lastCam=new THREE.Matrix4();let shadowFrame=0;
  const RATES=[30,60,75,90,120,144,165,240];
  let elapsed=0,frames=0,slow=0,good=0,settle=1600,best=0;
  const failed=new Array(scales.length).fill(0);
  const refresh=()=>{const r=RATES.find(x=>x>=best*.94);return r||best;};
  const TL=query.has('trace')?(window.__tierLog=[]):null, log=(from,fps)=>TL?.push({t:performance.now(),from,to:tier,fps,shot:window.__shotN||0});
  function tick(dt,focus,extent){
    const ms=performance.now();tickNo++;
    dustMaterial.uniforms.uTime.value+=dt;
    sound.tick(dt);
    // while you play, the student's own shadow moves and animates: redraw every frame then (the cache is for the still village)
    // while you play the student's shadow moves: redraw every frame when they or the camera move, 15 times a second when
    // they stand still (the idle animation), and not at all for a still village
    const P=v.play,camMoved=!lastCam.equals(camera.matrixWorld);lastCam.copy(camera.matrixWorld);
    const playDirty=P?.active && (P.speed>.02 || camMoved || (++shadowFrame&3)===0);
    const dirty=!flags.shadowCache || playDirty || cachedFocus.distanceToSquared(focus)>.36 || extent!==cachedExtent;
    renderer.shadowMap.autoUpdate=false;
    if(dirty)renderer.shadowMap.needsUpdate=true;          // never clear a redraw someone else asked for
    if(!sunL)for(const mesh of shadowModels)mesh.visible=dirty;
    if(dirty){cachedFocus.copy(focus);cachedExtent=extent;v.effects.placeShadow(focus);}
    if(query.has('record')||query.has('tier'))return;
    if(document.hidden || dt>.25){elapsed=0;frames=0;return}
    if(ms<settle)return;
    elapsed+=dt;frames++;
    if(elapsed<1.2)return;
    const fps=frames/elapsed;elapsed=0;frames=0;
    best=Math.max(best,fps);
    const cap=refresh();
    if(fps<cap*.86){good=0;if(++slow>=2&&tier<scales.length-1){slow=0;
      if(filming)queued=1;      // the film: never mid-shot (AO, MSAA and the render scale would all pop on screen); atCut() applies it
      else{failed[tier]++;tier++;log(tier-1,fps);configure();settle=ms+900;}}}
    else{slow=0;
      // no steps back up while the film runs: its shots differ too much in cost for one light shot to speak for the next
      if(!filming&&fps>=cap*.97&&tier>0&&failed[tier-1]<2&&++good>=Math.round(4*(1+failed[tier-1]*2))){tier--;good=0;log(tier+1,fps);configure();settle=ms+900;}}
  }
  // known heavy work (texture uploads, a module arriving, shader compiles, a cut to a new place) is not the GPU being slow:
  // don't judge the frame rate until it is over
  function hold(dur=600){settle=Math.max(settle,performance.now()+dur);elapsed=0;frames=0;slow=0;}
  // The film. Its tier only ever changes on a cut (story.js calls atCut() from shot()), where nothing on screen carries over.
  // On a base M chip or integrated graphics it runs one notch above the bottom, 1x with MSAA: measured on a base M5 at the
  // Air's size, the drone shots over the whole village reach 78 fps there uncapped, 54 a step up and 44 at the free-roam
  // start tier, so anything higher drops frames in the opening and then steps down in the middle of it.
  let filming=false,queued=0,filmTier=-1;
  function film(on){
    if(on===filming)return;filming=on;queued=0;hold(on?2500:1500);
    if(on)filmTier=modest&&!phone&&!query.has('tier')&&!query.has('record')?Math.max(tier,ladder.length-2):-1;
  }
  function atCut(){
    if(!filming)return;
    let to=tier;
    if(filmTier>=0){to=Math.max(to,filmTier);filmTier=-1;}
    if(queued){queued=0;if(to===tier&&tier<scales.length-1){failed[tier]++;to=tier+1;}}
    if(to!==tier){const from=tier;tier=to;log(from,0);configure();}
    hold(900);
  }
  function set(name,on){if(!(name in flags))throw new RangeError('Unknown village effect '+name);
    flags[name]=!!on;configure();cachedExtent=0;}
  configure();addEventListener('resize',configure);
  // the village frees its shadow map while the lab is open: redraw it on the next tick
  function invalidate(){cachedExtent=0;cachedFocus.set(Infinity,0,0);}
  return {flags,set,tick,invalidate,hold,film,atCut,mirror,refresh:configure,sound,get tier(){return tier},get cap(){return refresh()}};
}

function ambience(v){
  // Procedural sound: one looped noise bed shaped into river, wind, a market murmur on the main street and the lab's mains
  // hum, mixed by where you are; birdsong phrases outdoors; footsteps under the student (dirt outside, concrete in the lab).
  let context, master, noise, water, air, market, hum, motor, enabled=true, muted=false, timer=0, phrases=0, zone='village', labMode='old';
  const ear=new v.THREE.Vector3();
  // the film's own CC0 / public-domain recordings (assets/story/audio, see sources.json), mixed by where you are like the
  // synthesised layers they replace; those stay as the fallback, and for the market murmur, which has no recording
  const AUD=new URL('./assets/story/audio/',import.meta.url).href, rec={}, shots={};
  const fetchBuf=n=>fetch(AUD+n+'.m4a').then(r=>r.ok?r.arrayBuffer():null).then(b=>b&&context.decodeAudioData(b)).catch(()=>null);
  function shot(n,gain,pan){const b=shots[n];if(!b||!context)return;const src=context.createBufferSource(),g=context.createGain();
    src.buffer=b;g.gain.value=gain;let node=src.connect(g);if(context.createStereoPanner){const pn=context.createStereoPanner();pn.pan.value=pan;node=g.connect(pn);}
    node.connect(master);src.start();src.onended=()=>{src.disconnect();g.disconnect();};}
  try{muted=localStorage.getItem('pm-setu-muted')==='1'}catch{}
  const button=document.createElement('button');button.type='button';
  v.effects.ui.append(button);
  const audible=()=>enabled && !muted && !document.hidden;
  function update(){
    button.hidden=!enabled;button.textContent=muted?'Sound off':'Sound on';
    button.setAttribute('aria-label',muted?'Unmute village ambience':'Mute village ambience');
    button.setAttribute('aria-pressed',String(!muted));
    if(master)master.gain.setTargetAtTime(audible() ? .18 : 0,context.currentTime,.25);
  }
  function tone(freq,end,when,duration,level){
    const osc=context.createOscillator(),env=context.createGain();
    osc.frequency.setValueAtTime(freq,when);osc.frequency.exponentialRampToValueAtTime(end,when+duration);
    env.gain.setValueAtTime(.0001,when);env.gain.exponentialRampToValueAtTime(level,when+.025);
    env.gain.exponentialRampToValueAtTime(.0001,when+duration);
    osc.connect(env).connect(master);osc.start(when);osc.stop(when+duration+.02);
    osc.onended=()=>{osc.disconnect();env.disconnect()};
  }
  // where the ear is: the student while you play, otherwise the camera (Blender x = three x, Blender y = -three z)
  const listener=()=>v.play?.active&&v.play.pos?ear.copy(v.play.pos):ear.copy(v.camera.position);
  const toStreet=(x,y)=>{const t=Math.min(1,Math.max(0,(y+62)/72));return Math.hypot(x+10.5,y-(-62+72*t));};   // main street: x -10.5, y -62..10
  function mix(){
    if(!context)return;
    const t=context.currentTime,inLab=zone==='lab',p=listener(),bx=p.x,by=-p.z;
    const near=Math.exp(-Math.abs(bx-65)/32), R=rec;   // R: the recorded beds that have loaded (river, birds, wind, workshop)
    water.gain.setTargetAtTime(inLab?0:(.22+.66*near)*(R.amb_river?.3:1),t,.9);
    air.gain.setTargetAtTime(inLab?.02:.28*(R.amb_wind?.35:1),t,.6);
    if(R.amb_river)R.amb_river.gain.setTargetAtTime(inLab?0:.5+1.9*near,t,.9);
    if(R.amb_wind)R.amb_wind.gain.setTargetAtTime(inLab?0:.75,t,.6);
    if(R.amb_birds)R.amb_birds.gain.setTargetAtTime(inLab?0:1.7*(1-.45*near),t,.8);
    if(R.amb_workshop)R.amb_workshop.gain.setTargetAtTime(inLab?(labMode==='new'?.5:1.6):0,t,.5);
    market.gain.setTargetAtTime(inLab?0:.55*Math.exp(-toStreet(bx,by)/22)*Math.min(1,Math.max(0,(40-p.y)/30)),t,.8);
    hum.gain.setTargetAtTime(inLab?(labMode==='new'?.05:.09):0,t,.5);
    motor.gain.setTargetAtTime(inLab?(labMode==='new'?.07:.16):0,t,.5);
  }
  function phrase(){
    if(context?.state==='running' && audible() && zone==='village'){
      const t=context.currentTime;++phrases;
      if(!rec.amb_birds){tone(1980,2710,t+.02,.15,.072);tone(2480,1850,t+.24,.18,.049);
        if(phrases%6===0)for(const [f,g,d] of [[328,.064,3.4],[797,.024,2.2],[1315,.015,1.4]])tone(f,f*.998,t+1,d,g);}
      // a cycle bell now and then on the main street; far off, a rooster or the temple bell
      const p=listener(),onStreet=Math.exp(-toStreet(p.x,-p.z)/22);
      if(onStreet>.3&&Math.random()<.5){if(shots.sfx_bicycle_bell)shot('sfx_bicycle_bell',1.1*onStreet,Math.random()*1.2-.6);else{const b=t+.4+Math.random()*1.5;tone(2093,2080,b,.9,.03);tone(2093,2080,b+.16,.9,.022);}}
      else if(phrases%9===4&&shots.sfx_rooster)shot('sfx_rooster',.35,Math.random()<.5?-.7:.7);
      else if(phrases%13===8&&shots.sfx_temple_bell)shot('sfx_temple_bell',.3,Math.random()*.8-.4);
    }
    timer=setTimeout(phrase,3700+Math.random()*4100);
  }
  function footstep(surface,level=1){
    if(!context||context.state!=='running'||!audible())return;
    const t=context.currentTime,src=context.createBufferSource(),f=context.createBiquadFilter(),g=context.createGain();
    src.buffer=noise;src.playbackRate.value=.9+Math.random()*.25;
    const hard=surface==='lab';f.type='bandpass';f.frequency.value=hard?2400:900+Math.random()*300;f.Q.value=hard?1.4:.7;
    const L=(hard?.55:.75)*level*(.8+Math.random()*.4);
    g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(L,t+.008);g.gain.exponentialRampToValueAtTime(.0001,t+(hard?.07:.13));
    src.connect(f).connect(g).connect(master);src.start(t,Math.random()*3,.2);src.onended=()=>{src.disconnect();f.disconnect();g.disconnect()};
  }
  async function start(){
    if(!enabled||muted)return;
    if(!context){
      context=new AudioContext();master=context.createGain();master.gain.value=0;master.connect(context.destination);
      const len=context.sampleRate*4;noise=context.createBuffer(1,len,context.sampleRate);const data=noise.getChannelData(0);
      let last=0;for(let i=0;i<len;i++){last=(last+.029*(Math.random()*2-1))/1.024;data[i]=last*3.1}
      const src=context.createBufferSource();src.buffer=noise;src.loop=true;src.start();
      const low=context.createBiquadFilter();low.type='lowpass';low.frequency.value=720;
      water=context.createGain();water.gain.value=.4;src.connect(low).connect(water).connect(master);
      const wind=context.createBiquadFilter();wind.type='bandpass';wind.frequency.value=920;wind.Q.value=.45;
      air=context.createGain();air.gain.value=.28;src.connect(wind).connect(air).connect(master);
      // market: voice-band noise through two formant filters, its level wandering like a crowd's
      market=context.createGain();market.gain.value=0;
      for(const [f,q,r] of [[520,2.2,.37],[1450,3,.23]]){
        const bp=context.createBiquadFilter();bp.type='bandpass';bp.frequency.value=f;bp.Q.value=q;
        const g=context.createGain();g.gain.value=.5;const lfo=context.createOscillator(),d=context.createGain();
        lfo.frequency.value=r;d.gain.value=.35;lfo.connect(d).connect(g.gain);lfo.start();
        src.connect(bp).connect(g).connect(market);
      }
      market.connect(master);
      // the lab: 50 Hz mains hum with its harmonics, and a low motor rumble (belt-driven lathes in the old room)
      hum=context.createGain();hum.gain.value=0;hum.connect(master);
      for(const [f,a] of [[50,1],[100,.55],[150,.3]]){const o=context.createOscillator(),g=context.createGain();o.frequency.value=f;g.gain.value=a;o.connect(g).connect(hum);o.start();}
      const rum=context.createBiquadFilter();rum.type='lowpass';rum.frequency.value=160;
      motor=context.createGain();motor.gain.value=0;src.connect(rum).connect(motor).connect(master);
      update();mix();phrase();
      for(const n of ['amb_river','amb_birds','amb_wind','amb_workshop'])fetchBuf(n).then(b=>{if(!b)return;
        const src=context.createBufferSource(),g=context.createGain();src.buffer=b;src.loop=true;g.gain.value=0;
        src.connect(g).connect(master);src.start(0,Math.random()*b.duration);rec[n]=g;mix();});
      for(const n of ['sfx_bicycle_bell','sfx_rooster','sfx_temple_bell'])fetchBuf(n).then(b=>{if(b)shots[n]=b;});
    }
    if(context.state==='suspended')await context.resume();
  }
  document.addEventListener('click',()=>{start().catch(()=>{})});
  document.addEventListener('keydown',()=>{start().catch(()=>{})});
  button.onclick=()=>{muted=!muted;try{localStorage.setItem('pm-setu-muted',muted?'1':'0')}catch{}update()};
  document.addEventListener('visibilitychange',update);update();
  // village footsteps: the student's stride, read from the player each frame
  let stride=.6,mixT=0;
  function tick(dt){
    if(!context)return;
    if((mixT+=dt)>.25){mixT=0;mix();}
    const P=v.play;
    if(zone==='village'&&P?.active&&P.grounded&&P.speed>.25){stride+=dt*(1.25+.36*P.speed);if(stride>=1){stride-=1;footstep('dirt',Math.min(1,P.speed/3));}}
    else stride=.6;
  }
  return {enable(value){enabled=value;update()},tick,footstep,zone(z,m){zone=z;if(m)labMode=m;mix();}};
}
