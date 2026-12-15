// Static industrial estate. Author in Three coordinates (Y up), batch by shed.
// The original chimney and all other site geometry stay in the source mesh.
export function installWorks(T,scene,blocks,tex,uniform=t=>({value:t})){
 const old=blocks.getObjectByName('block'), g=old.geometry, pos=g.attributes.position;
 const lots=[[138,180,-46,17.718],[150,205,14,12.986],[140,196,74,16.016]];
 const keep=[];
 for(let i=0;i<g.index.count;i+=3){
   const tri=Array.from(g.index.array.subarray(i,i+3));
   if(!lots.some(([a,b,z])=>tri.every(k=>pos.getX(k)>=a-.01&&pos.getX(k)<=b+.01&&Math.abs(pos.getZ(k)-z)<16.01)))keep.push(...tri);
 }
 const sheet=uniform(tex('tin'));   // a registered uniform, so the full-size texture replaces the first-view copy
 const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
 material.onBeforeCompile=sh=>{
   sh.uniforms.sheet=sheet;
   sh.vertexShader='attribute float finish; varying float finishID; varying vec3 yard;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n finishID=finish; yard=position;');
   sh.fragmentShader='varying float finishID; varying vec3 yard; uniform sampler2D sheet;\n'+sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
     vec3 sideN=normalize(cross(dFdx(yard),dFdy(yard)));
     vec2 face=abs(sideN.y)>.7 ? yard.xz : vec2(abs(sideN.x)>.7?yard.z:yard.x,yard.y);
     float weather=texture2D(sheet,face*vec2(.12,.041)).g;
     if(finishID>.5){
       float u=finishID>1.5 ? face.y*5. : face.x*2.7;
       float rib=cos(6.283185*u)*(1.-smoothstep(.14,.55,fwidth(u)));
       float damp=(1.-smoothstep(3.8,6.3,yard.y+weather));
       diffuseColor.rgb*=(.78+.38*weather+.15*rib)*mix(vec3(1.),vec3(.64,.49,.4),damp);
     }else diffuseColor.rgb*=.94+.12*weather;
     // Match the baked diffuse sky bounce of the surrounding buildings.
     totalEmissiveRadiance+=diffuseColor.rgb*vec3(.29,.33,.40)*(.83+.48*sideN.y);
   `);
 };
 const estate=new T.Group();estate.name='East bank works';
 const cube=new T.BoxGeometry(), m=new T.Matrix4(), p=new T.Vector3(), n=new T.Vector3();
 const iron=0x36424a, bone=0xe2dccc, glass=0x293c49, zinc=0x94a2a5, black=0x14191b, rust=0xad4f2d;
 let P=[],N=[],C=[],F=[],I=[];
 function box(x,y,z,w,h,d,col,id=0,rx=0){
   const base=P.length/3, color=new T.Color(col);
   m.makeRotationX(rx);m.setPosition(x,y,z);
   for(let j=0;j<24;j++){
     p.fromBufferAttribute(cube.attributes.position,j);p.set(p.x*w,p.y*h,p.z*d).applyMatrix4(m);
     n.fromBufferAttribute(cube.attributes.normal,j).transformDirection(m);
     P.push(p.x,p.y,p.z);N.push(n.x,n.y,n.z);C.push(color.r,color.g,color.b);F.push(id);
   }
   for(const j of cube.index.array) I.push(base+j);
 }
 function batch(label){
   const geo=new T.BufferGeometry();
   for(const [key,buf,stride] of [['position',P,3],['normal',N,3],['color',C,3],['finish',F,1]]) geo.setAttribute(key,new T.Float32BufferAttribute(buf,stride));
   geo.setIndex(I);const mesh=new T.Mesh(geo,material);mesh.name=label;
   mesh.castShadow=mesh.receiveShadow=true;estate.add(mesh);P=[];N=[];C=[];F=[];I=[];
 }
 const slab=3.92;
 lots.forEach(([a,b,z,top],lot)=>{
   const length=b-a,c=(a+b)/2,rise=lot===1?2.05:3.35,e=top-rise,H=e-slab, angle=Math.atan(rise/16);
   const siding=[0xc3c8c2,0xb3bcb9,0xdfd5bd][lot],trim=[0x335b72,0x47675e,0x834633][lot];
   box(c,(e+2.2)/2,z,length,e-2.2,32,siding,1);
   box(c,4.5,z,length+.08,1.3,32.08,0x827f72);
   for(const s of [-1,1]){
     const x=s<0?a:b,edge=z+s*16,off=P.length/3,faceColor=new T.Color(siding);
     P.push(x,e,z-16,x,e,z+16,x,top-.09,z);
     for(let j=0;j<3;j++){N.push(s,0,0);C.push(faceColor.r,faceColor.g,faceColor.b);F.push(1)}
     I.push(off,off+(s<0?1:2),off+(s<0?2:1));
     const roof=(u,t,w,d,h,col,id=0)=>box(c+u,top-t*rise/16+h,z+s*t,w,.10,d/Math.cos(angle),col,id,s*angle);
     roof(0,8,length+.45,16,-.09,lot===1?0x8a999c:0xaab3b2,1);
     for(let j=-1;j<=1;j++){
       const u=j*length*.30;
       roof(u,3.8,length*.21,1.65,.005,iron);
       roof(u,3.8,length*.21-.26,1.38,.09,0xc3d9db);
       for(let k=-2;k<=2;k++)roof(u+k*length*.036,3.8,.08,1.46,.15,zinc);
     }
     if(s===1||lot===0)for(let j=0;j<3;j++)for(let k=0;k<9;k++){
       const q=length*.092;
       roof((k-4)*q,7.15+j*2.18,q-.13,2.03,.15,0x233747);
       roof((k-4)*q,7.15+j*2.18,.045,2.04,.21,0x97a7af);
     }
     for(const end of [a,b])box(end+(end===a?-.08:.08),top-rise*.5-.26,z+s*8,.22,.42,16.4/Math.cos(angle),trim,0,s*angle);
     box(c,e-.18,edge+s*.09,length+.48,.44,.26,trim);
     const bays=Math.round(length/5.5), pitch=length/bays;
     for(let k=0;k<bays;k++){
       const X=a+(k+.5)*pitch;
       box(X,e-1.68,edge+s*.06,pitch-.42,1.62,.09,glass);
       box(X,e-1.65,edge+s*.13,pitch-.4,.08,.08,zinc);
       for(let j=-1;j<=1;j++)box(X+j*pitch*.22,e-1.68,edge+s*.14,.077,1.62,.08,zinc);
       box(X-pitch*.5+.1,slab+H*.5,edge+s*.15,.22,H,.28,trim);
     }
     for(let k=-2;k<=2;k++){
       box(x+s*.10,slab+H*.5,z+7.91*k,.24,H,.23,trim);
       box(x+s*.11,e-1.21,z+k*5.95,.16,1.32,5.36,glass);
       for(let j=-1;j<=1;j++)box(x+s*.22,e-1.21,z+k*5.95+j*1.35,.1,1.33,.088,zinc);
     }
     box(x+s*.14,e-2.10,z,.32,.22,32.12,trim);
     box(x+s*.08,e+.64,z,.19,.93,4.4,iron,2);
   }
   box(c,top-.07,z,length+.32,.14,.52,bone);
   const doorH=Math.min(4.9,H-2.7);
   for(let k=-1;k<=1;k++){
     let Z=z+k*8,mid=slab+doorH/2;
     box(a-.06,mid,Z,.23,doorH,6.25,black);
     let raised=(k+lot)%3===0?.77:.04;
     box(a-.21,mid+doorH*raised/2,Z,.13,doorH*(1-raised),5.68,k===0?trim:0x839091,2);
     box(a-.3,slab+doorH+.06,Z,.52,.34,6.29,trim);
     for(const j of [-1,1]){
       box(a-.45,slab+.55,Z+j*3.08,.3,1.1,.28,0xe4ab31);
       box(a-.45,slab+.72,Z+j*3.08,.32,.21,.30,black);
     }
   }
   box(a-1.55,slab+doorH+.48,z,3.2,.19,25.9,trim);
   for(let j of [-12,12])box(a-2.8,slab+doorH*.5+.25,z+j,.16,doorH+.52,.15,iron);
   batch('Shed '+(lot+1));
 });
 // Retaining plinth, plastered panel wall and recessed sliding gate.
 box(171,2.91,-2,86,2.02,200,0x928778);
 for(const s of [-1,1]){
   box(171,4.85,-2+s*99.6,86,1.9,.35,0xb6a990);
   box(171,5.86,-2+s*99.6,86,.14,.5,iron);
 }
 for(const [x,lo,hi] of [[128.4,-102,-21],[128.4,-10,98],[213.6,-102,98]]){
   box(x,4.75,(lo+hi)/2,.32,1.75,hi-lo,0xb7aa94);
   box(x,5.68,(lo+hi)/2,.44,.16,hi-lo,iron);
   for(let z=lo;z<=hi;z+=5)box(x,4.89,z,.48,2.02,.45,0xe1d3bb);
 }
 for(const z of [-21,-10])box(128.5,5.35,z,.86,2.87,.85,0x465858);

 for(let j=0;j<18;j++)box(129,5,-21+j*.25,.11,2.2,.1,iron);
 for(let h of [4.18,5.92])box(129,h,-18.85,.16,.14,4.5,iron);
 // containers in side-by-side pairs (they were 3 m apart along their own 11.8 m length, so each pair shared one volume and z-fought)
 for(const [x,z,col] of [[134,-29.5,rust],[131.4,-29.5,0x305977],[140,-17,0x9c4129],[134,31.5,0xc18d47],[131.4,31.5,0x3e6666],[134,57.5,0x385b6b],[131.4,57.5,rust]]){
   box(x,5.22,z,2.43,2.6,11.8,col,1);
   for(const s of [-1,1]){
     box(x+s*1.22,4.04,z,.09,.22,11.86,iron);
     box(x+s*1.22,6.45,z,.09,.13,11.86,zinc);
     for(let j=-1;j<=1;j++)box(x+j*.82,5.2,z+s*5.93,.07,2.42,.09,bone);
   }
 }
 // Red oxide and lime bands follow the surveyed stack taper and smoke nozzle.
 for(let k=0;k<6;k++){
   const h=20+k*2.8, radius=y=>2.24-.7*(y-2.36)/34.5+.015;   // 1.5 cm proud of the stack block they paint, so they win the depth test
   const ring=new T.CylinderGeometry(radius(h+2.8),radius(h),2.8,20,1,true),off=P.length/3;
   const col=new T.Color(k%2?rust:bone);
   for(let i=0;i<ring.attributes.position.count;i++){
     p.fromBufferAttribute(ring.attributes.position,i);n.fromBufferAttribute(ring.attributes.normal,i);
     P.push(200+p.x,h+1.4+p.y,-45+p.z);N.push(n.x,n.y,n.z);C.push(col.r,col.g,col.b);F.push(0);
   }
   for(const j of ring.index.array)I.push(off+j);
   ring.dispose();
 }
 batch('Yard and stack finish');cube.dispose();g.setIndex(keep);scene.add(estate);
}
