// Installed against the village's existing renderer. All visual switches share
// one public interface: __v.aaa.set('dust', false) or ?off=dust,bloom.
export function install(v = window.__v) {
  const { THREE, renderer, composer, camera, scene, effects: e } = v;
  const query = new URLSearchParams(location.search);
  const phone = matchMedia('(pointer:coarse) and (max-width:1000px)').matches;
  const disabled = new Set((query.get('off') || '').split(','));
  const flags = Object.fromEntries(['grade','edges','bloom','dust','ambience','reflectionCache','shadowCache']
    .map(name => [name, !disabled.has(name)]));
  let tier = query.has('tier') ? +query.get('tier') : phone ? 2 : 0;
  const top = Math.min(devicePixelRatio || 1, 2);
  // render scale per tier. Never below 1 on a desktop: under that a Retina screen looks softer than a plain one.
  const scales = phone ? [Math.min(top, 1.25), 1, .85, .7] : [Math.min(top, 2), Math.min(top, 1.6), Math.min(top, 1.3), 1];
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
  river.onBeforeRender=function(...args){
    const now=performance.now(), moved=eye.distanceToSquared(camera.position)>.0004 || rotation.angleTo(camera.quaternion)>.001;
    if(!flags.reflectionCache || moved || now-lastWater>2500){
      // far crop cards never show in the river: skip them in the reflection render
      const skip=scene.children.filter(o=>o.userData.noReflect&&o.visible);skip.forEach(o=>o.visible=false);
      reflect.apply(this,args);skip.forEach(o=>o.visible=true);eye.copy(camera.position);rotation.copy(camera.quaternion);lastWater=now;
    }
  };
  const sound=ambience(v);
  function configure(){
    const scale=query.has('render')?1:scales[tier];renderer.setPixelRatio(scale);composer.setPixelRatio(scale);composer.setSize(innerWidth,innerHeight);
    gd.uniforms.uPixel.value.set(1/(innerWidth*scale),1/(innerHeight*scale));
    gd.uniforms.uGrade.value=Number(flags.grade);
    gd.uniforms.uEdges.value=Number(flags.edges);
    if(!linear)gd.enabled=flags.grade||flags.edges;
    dust.visible=flags.dust && tier<2;dustMaterial.uniforms.uScale.value=scale;
    e.bloom.enabled=flags.bloom && tier===0 && !phone;
    if(!linear){e.bloom.threshold=2.25;e.bloom.strength=.11;e.bloom.radius=.35;}
    // Use one beauty render at all tiers. Baked occlusion persists on phones.
    e.ao.enabled=!phone && tier<=2 && !query.has('noao');
    // MSAA only where the scene itself is drawn: N8AO's beauty target, or the composer's buffers when AO is off
    const msaa=query.has('msaa')?+query.get('msaa'):[4,4,4,0][tier], setS=(t,n)=>{if(t&&t.samples!==n){t.samples=n;t.dispose();}};
    setS(e.ao.beautyRenderTarget,msaa);
    setS(composer.readBuffer,e.ao.enabled?0:msaa); setS(composer.writeBuffer,e.ao.enabled?0:msaa);
    e.beauty.enabled=!e.ao.enabled;
    sound.enable(flags.ambience);
  }
  // Adaptive quality, judged against what the screen can actually show. The refresh cap (30 Hz in Low Power Mode, 60, 120 on
  // ProMotion) is the fastest rate ever sustained, snapped up to a standard rate: running at the cap is not "slow", so a
  // 30 fps-capped Mac keeps full resolution. Too slow for 2 windows: one tier down. Comfortably at the cap for a while: one
  // tier back up (5 s, then longer after each time that tier proved too heavy; twice too heavy and it stays down).
  const RATES=[30,60,75,90,120,144,165,240];
  let elapsed=0,frames=0,slow=0,good=0,settle=1600,best=0;
  const failed=new Array(scales.length).fill(0);
  const refresh=()=>{const r=RATES.find(x=>x>=best*.94);return r||best;};
  function tick(dt,focus,extent){
    const ms=performance.now();
    dustMaterial.uniforms.uTime.value+=dt;
    // while you play, the student's own shadow moves and animates: redraw every frame then (the cache is for the still village)
    const dirty=!flags.shadowCache || v.play?.active || cachedFocus.distanceToSquared(focus)>.36 || extent!==cachedExtent;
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
    if(fps<cap*.86){good=0;if(++slow>=2&&tier<scales.length-1){failed[tier]++;tier++;slow=0;configure();settle=ms+900;}}
    else{slow=0;
      if(fps>=cap*.97&&tier>0&&failed[tier-1]<2&&++good>=Math.round(4*(1+failed[tier-1]*2))){tier--;good=0;configure();settle=ms+900;}}
  }
  function set(name,on){if(!(name in flags))throw new RangeError('Unknown village effect '+name);
    flags[name]=!!on;configure();cachedExtent=0;}
  configure();addEventListener('resize',configure);
  // the village frees its shadow map while the lab is open: redraw it on the next tick
  function invalidate(){cachedExtent=0;cachedFocus.set(Infinity,0,0);}
  return {flags,set,tick,invalidate,refresh:configure,get tier(){return tier},get cap(){return refresh()}};
}

function ambience(v){
  let context, master, water, enabled=true, muted=false, timer=0, phrases=0;
  try{muted=localStorage.getItem('pm-setu-muted')==='1'}catch{}
  const button=document.createElement('button');button.type='button';
  v.effects.ui.append(button);
  function update(){
    button.hidden=!enabled;button.textContent=muted?'Sound off':'Sound on';
    button.setAttribute('aria-label',muted?'Unmute village ambience':'Mute village ambience');
    button.setAttribute('aria-pressed',String(!muted));
    if(master)master.gain.setTargetAtTime(enabled && !muted && !document.hidden ? .18 : 0,context.currentTime,.25);
  }
  function tone(freq,end,when,duration,level){
    const osc=context.createOscillator(),env=context.createGain();
    osc.frequency.setValueAtTime(freq,when);osc.frequency.exponentialRampToValueAtTime(end,when+duration);
    env.gain.setValueAtTime(.0001,when);env.gain.exponentialRampToValueAtTime(level,when+.025);
    env.gain.exponentialRampToValueAtTime(.0001,when+duration);
    osc.connect(env).connect(master);osc.start(when);osc.stop(when+duration+.02);
    osc.onended=()=>{osc.disconnect();env.disconnect()};
  }
  function phrase(){
    if(context?.state==='running' && enabled && !muted && !document.hidden){
      const t=context.currentTime;
      water.gain.setTargetAtTime(.22+.66*Math.exp(-Math.abs(v.camera.position.x-65)/32),t,.9);
      tone(1980,2710,t+.02,.15,.072);tone(2480,1850,t+.24,.18,.049);
      if(++phrases%6===0)for(const [f,g,d] of [[328,.064,3.4],[797,.024,2.2],[1315,.015,1.4]])tone(f,f*.998,t+1,d,g);
    }
    timer=setTimeout(phrase,3700+Math.random()*4100);
  }
  async function start(){
    if(!enabled||muted)return;
    if(!context){
      context=new AudioContext();master=context.createGain();master.gain.value=0;master.connect(context.destination);
      const len=context.sampleRate*4,buffer=context.createBuffer(1,len,context.sampleRate),data=buffer.getChannelData(0);
      let last=0;for(let i=0;i<len;i++){last=(last+.029*(Math.random()*2-1))/1.024;data[i]=last*3.1}
      const src=context.createBufferSource();src.buffer=buffer;src.loop=true;
      const low=context.createBiquadFilter();low.type='lowpass';low.frequency.value=720;
      water=context.createGain();water.gain.value=.4;src.connect(low).connect(water).connect(master);src.start();
      const wind=context.createBiquadFilter();wind.type='bandpass';wind.frequency.value=920;wind.Q.value=.45;
      const air=context.createGain();air.gain.value=.28;src.connect(wind).connect(air).connect(master);
      update();phrase();
    }
    if(context.state==='suspended')await context.resume();
  }
  document.addEventListener('click',()=>{start().catch(()=>{})});
  button.onclick=()=>{muted=!muted;try{localStorage.setItem('pm-setu-muted',muted?'1':'0')}catch{}update()};
  document.addEventListener('visibilitychange',update);update();
  return {enable(value){enabled=value;update()}};
}
