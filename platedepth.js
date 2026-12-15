// 2.5D for the story plates: a still and its depth map (near = white) drawn through one shared WebGL canvas, the view shifted a
// little so near things slide against far ones, the way a camera on a slider sees a real room. A short layered search
// (parallax-occlusion, 10 steps + 2 refinements) lets the near edge cover the far one instead of tearing.
// Without WebGL (or after a lost context) it draws the plain still, exactly as plates.js would.
// draw(g, img, depthImg, r, cam, W, H): r is plates.js cover()'s rect (canvas px); cam = { x, y, focus }: x, y the shift as a
// fraction of the frame's width (±.01 is a lot), focus the depth (0 far … 1 near) that stays put.
const VS = `attribute vec2 aP; attribute vec2 aUV; varying vec2 vUV; void main(){ vUV = aUV; gl_Position = vec4(aP, 0., 1.); }`;
const FS = `precision highp float;
varying vec2 vUV; uniform sampler2D tC, tD; uniform vec2 uO; uniform float uF;
float dep(vec2 p){ return texture2D(tD, clamp(p, 0., 1.)).r; }
void main(){
  const int N = 10; float st = 1. / float(N), L = 1.; vec2 p = vUV - uO * (L - uF), pp = p; float dl = dep(p), pl = L;
  for (int i = 0; i < N; i++) { if (dl >= L) break; pp = p; pl = L; L -= st; p = vUV - uO * (L - uF); dl = dep(p); }   // walk in from the nearest layer
  for (int i = 0; i < 2; i++) { float m = (L + pl) * .5; vec2 q = vUV - uO * (m - uF); if (dep(q) >= m) { p = q; L = m; } else { pp = q; pl = m; } }   // refine
  gl_FragColor = vec4(texture2D(tC, clamp(p, 0., 1.)).rgb, 1.);
}`;

export function createDepth() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 2;
  const o = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false };
  let gl = cv.getContext('webgl2', o) || cv.getContext('webgl', o), gl2 = !!(gl && window.WebGL2RenderingContext && gl instanceof WebGL2RenderingContext);
  const api = { ok: !!gl, draw };
  let prog, buf, loc, tex = new WeakMap();
  function setup() {
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    loc = { aP: gl.getAttribLocation(prog, 'aP'), aUV: gl.getAttribLocation(prog, 'aUV'), tC: gl.getUniformLocation(prog, 'tC'), tD: gl.getUniformLocation(prog, 'tD'), uO: gl.getUniformLocation(prog, 'uO'), uF: gl.getUniformLocation(prog, 'uF') };
    buf = gl.createBuffer(); tex = new WeakMap();
  }
  if (gl) { try { setup(); } catch (e) { console.warn('platedepth', e); api.ok = false; } }
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); api.ok = false; });
  cv.addEventListener('webglcontextrestored', () => { try { setup(); api.ok = true; } catch (e) { api.ok = false; } });

  // each image becomes a texture once (straight sRGB, no premultiply, so it matches the 2D canvas's own drawImage)
  function texOf(img, mip) {
    let t = tex.get(img); if (t) return t;
    t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (mip && gl2) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }   // the still shrinks to the frame without shimmer
    else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    tex.set(img, t); return t;
  }

  function draw(g, img, depthImg, r, cam, W, H) {
    if (!api.ok || !depthImg || gl.isContextLost()) { g.drawImage(img, r.x, r.y, r.w, r.h); return; }
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.useProgram(prog);
    // the quad covers r (clip space, y up); uv (0,0) is the image's top-left
    const x0 = r.x / W * 2 - 1, x1 = (r.x + r.w) / W * 2 - 1, y0 = 1 - r.y / H * 2, y1 = 1 - (r.y + r.h) / H * 2;
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([x0, y0, 0, 0, x1, y0, 1, 0, x0, y1, 0, 1, x1, y1, 1, 1]), gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(loc.aP); gl.vertexAttribPointer(loc.aP, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(loc.aUV); gl.vertexAttribPointer(loc.aUV, 2, gl.FLOAT, false, 16, 8);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texOf(img, true)); gl.uniform1i(loc.tC, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texOf(depthImg, false)); gl.uniform1i(loc.tD, 1);
    // the shift, from a fraction of the frame's width to the image's own uv
    gl.uniform2f(loc.uO, (cam.x || 0) * W / r.w, (cam.y || 0) * W / r.h); gl.uniform1f(loc.uF, cam.focus ?? .5);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    g.drawImage(cv, 0, 0);
  }
  return api;
}
