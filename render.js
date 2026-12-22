// Sky renderer. A WebGL layer paints air, Milky Way and landscape; a 2D layer above it draws stars, figures, planets and labels.
// Directions are unit vectors: J2000 equatorial [x,y,z] for things in the sky, [east,north,up] for the view.
const D2R = Math.PI / 180, R2D = 180 / Math.PI;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const vec = (ra, dec) => [Math.cos(dec * D2R) * Math.cos(ra * D2R), Math.cos(dec * D2R) * Math.sin(ra * D2R), Math.sin(dec * D2R)];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = v => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const add = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

// The landscape: skyline height in degrees for each of N compass steps, near hills with trees and an observatory, plus far hills.
const N = 4096, near = new Float32Array(N), far = new Float32Array(N), HILL = 9;
{
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < N; i++) {
    const a = i / N * 2 * Math.PI;
    near[i] = 1.6 + .8 * Math.sin(a * 2 + 1) + .45 * Math.sin(a * 5 + 2) + .15 * Math.sin(a * 13);
    far[i] = 2.6 + 1.1 * Math.sin(a * 3 + 4) + .7 * Math.sin(a * 7 + 1) + .3 * Math.sin(a * 17 + 2) + .1 * Math.sin(a * 41);
  }
  const base = near.slice();
  for (let g = 0; g < 34; g++) { // conifers in clumps
    const c = rnd() * N;
    for (let k = 0, n = 3 + rnd() * 9; k < n; k++) {
      const x = c + (rnd() - .5) * 90, h = .7 + rnd() * 1.7, w = h * 2.6;
      for (let j = -Math.ceil(w); j <= w; j++) {
        const i = ((Math.round(x) + j) % N + N) % N;
        near[i] = Math.max(near[i], base[i] + h * (1 - Math.abs(j) / w));
      }
    }
  }
  for (const az of [28, 152, 262]) for (let j = -30; j <= 30; j++) { // observatory domes
    const i = (Math.round(az / 360 * N) + j + N) % N, x = j / 26;
    if (Math.abs(j) < 30) near[i] = Math.max(near[i], base[Math.round(az / 360 * N)] + .9);
    if (Math.abs(x) < 1) near[i] = Math.max(near[i], base[Math.round(az / 360 * N)] + .9 + 2.1 * Math.sqrt(1 - x * x));
  }
}
const skyline = az => { const i = Math.floor(((az % 360 + 360) % 360) / 360 * N) % N; return Math.max(near[i], far[i]); };

const FRAG = `precision highp float;
uniform vec2 size;uniform float scale,sunAlt,moonUp,glow,mwGain,red;uniform vec3 R,U,F,sun,moon;uniform mat3 toEq;uniform sampler2D mw,land;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*n(p);p*=2.1;a*=.5;}return s;}
void main(){
 vec2 p=(gl_FragCoord.xy-size*.5)/scale;float r2=dot(p,p);
 vec3 d=(p.x*R+p.y*U+F*(1.-r2/4.))/(1.+r2/4.);
 float alt=degrees(asin(clamp(d.z,-1.,1.))),e=clamp(alt/90.,0.,1.);
 float day=smoothstep(-9.,4.,sunAlt),dusk=smoothstep(-18.,-3.,sunAlt)*(1.-smoothstep(2.,14.,sunAlt));
 float low=pow(1.-e,3.);
 vec3 c=mix(vec3(.012,.055,.082),vec3(.055,.205,.235),low);
 c=mix(c,mix(vec3(.10,.27,.40),vec3(.42,.66,.72),low),day);
 vec2 sa=normalize(sun.xy+1e-5),da=normalize(d.xy+1e-5);
 float toward=.5+.5*dot(sa,da);
 c+=dusk*(vec3(.95,.42,.28)*pow(toward,3.)*pow(1.-e,9.)*.75+vec3(.30,.25,.30)*pow(toward,2.)*pow(1.-e,3.5)*.4);
 float ms=max(dot(d,moon),0.);
 c+=moonUp*(1.-day)*(vec3(.018,.034,.042)+vec3(.20,.25,.26)*pow(ms,60.)*.5+vec3(.1,.13,.14)*pow(ms,6.)*.35);
 c+=glow*(1.-day)*vec3(.16,.13,.10)*(pow(1.-e,5.)+.18);
 c+=day*vec3(1.,.9,.7)*pow(max(dot(d,sun),0.),400.);
 vec3 q=toEq*d;vec2 uv=vec2(atan(q.y,q.x)/6.2831853,.5-asin(clamp(q.z,-1.,1.))/3.1415927);
 float m=max(texture2D(mw,uv).r-.02,0.);
 float tex=fbm(q.xy*9.+q.z*7.)*.75+fbm(q.yz*26.+q.x*19.)*.5;
 m=m*(.35+tex*1.15);
 c+=mwGain*mix(vec3(.30,.44,.50),vec3(.62,.56,.50),clamp(m*1.4,0.,1.))*m*smoothstep(-2.,22.,alt);
 float az=atan(d.x,d.y)/6.2831853;vec4 L=texture2D(land,vec2(az,.5));
 float px=degrees(1./scale);
 float fa=smoothstep(-px,px,L.g*${HILL}.-alt),ne=smoothstep(-px,px,L.r*${HILL}.-alt);
 vec3 ground=vec3(.0157,.0863,.1059);
 c=mix(c,mix(ground*1.35,c*.55,.5),fa);
 c=mix(c,mix(ground,ground*2.2,day*.5),ne);
 c=mix(c,ground,smoothstep(1.,-9.,alt)*.999);
 c+=(h(gl_FragCoord.xy)-.5)/200.;
 if(red>.5){float g=dot(c,vec3(.3,.5,.2));c=mix(vec3(g*1.0,g*.12,g*.1),vec3(.0706,.0078,.0078),ne);}
 gl_FragColor=vec4(c,1.);}`;

class Sky {
  constructor(back, over, stars, figures) {
    Object.assign(this, {back, over, stars, figures, ctx: over.getContext('2d'), labels: [], hot: []});
    for (const s of stars) { s.v = vec(s.ra, s.dec); s.css = Sky.tint(s.bv); }
    for (const f of figures) { f.v = vec(...f.at); f.path = f.lines.map(l => l.map(p => vec(...p))); }
    for (const d of DEEP) d.v = vec(d.ra, d.dec);
    this.ecliptic = Array.from({length: 121}, (_, i) => { const l = i * 3 * D2R, e = 23.4393 * D2R; return [Math.cos(l), Math.sin(l) * Math.cos(e), Math.sin(l) * Math.sin(e)]; });
    this.scope = new Telescope(() => this.changed?.()); this.initGL();
  }
  static tint(bv) { // star colour from its B-V index, a little richer than the eye sees
    const stops = [[-.3, 160, 190, 255], [0, 205, 220, 255], [.4, 248, 247, 255], [.7, 255, 243, 222], [1.1, 255, 214, 165], [1.6, 255, 178, 125], [2.2, 255, 150, 105]];
    let i = 0; while (i < stops.length - 2 && bv > stops[i + 1][0]) i++;
    const a = stops[i], b = stops[i + 1], t = clamp((bv - a[0]) / (b[0] - a[0]), 0, 1);
    return `rgb(${[1, 2, 3].map(k => Math.round(mix(a[k], b[k], t)))})`;
  }
  initGL() {
    const gl = this.gl = this.back.getContext('webgl', {antialias: false, preserveDrawingBuffer: true}); if (!gl) return;
    this.back.addEventListener('webglcontextlost', e => { e.preventDefault(); this.gl = null; });
    this.back.addEventListener('webglcontextrestored', () => { this.initGL(); this.changed?.(); });
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s)); return s; };
    const p = this.prog = gl.createProgram();
    try { gl.attachShader(p, sh(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}')); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG)); } catch (e) { console.warn(e); this.gl = null; return; }
    gl.linkProgram(p); gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(p, 0, 'a'); gl.vertexAttribPointer(gl.getAttribLocation(p, 'a'), 2, gl.FLOAT, false, 0, 0);
    const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
    this.u = u;
    const tex = (unitNo, w, h, data) => {
      gl.activeTexture(gl.TEXTURE0 + unitNo); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    };
    const land = new Uint8ClampedArray(N * 4); for (let i = 0; i < N; i++) land.set([near[i] / HILL * 255, far[i] / HILL * 255, 0, 255], i * 4);
    tex(1, N, 1, new Uint8Array(land.buffer)); tex(0, 1, 1, new Uint8Array([0, 0, 0, 255]));
    gl.uniform1i(u.mw, 0); gl.uniform1i(u.land, 1);
    const img = new Image(); img.onload = () => { if (!this.gl) return; gl.activeTexture(gl.TEXTURE0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); this.changed?.(); }; img.src = MILKY_WAY;
  }
  resize() {
    const b = this.over.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2), g = Math.min(d, 1.5);
    this.w = b.width; this.h = b.height; this.dpr = d; this.gd = g;
    this.over.width = Math.round(b.width * d); this.over.height = Math.round(b.height * d);
    this.back.width = Math.round(b.width * g); this.back.height = Math.round(b.height * g);
  }
  // rot: J2000 -> [east,north,up], rows
  setView(view, rot) {
    this.rot = rot; this.view = view;
    const a = view.az * D2R, h = view.alt * D2R, ca = Math.cos(a), sa = Math.sin(a), ch = Math.cos(h), sh = Math.sin(h);
    this.F = [ch * sa, ch * ca, sh]; this.R = [ca, -sa, 0]; this.U = [-sh * sa, -sh * ca, ch];
    this.scale = Math.min(this.w, this.h) / 2 / (2 * Math.tan(view.fov * D2R / 4));
  }
  hor(v) { const m = this.rot; return [dot(m[0], v), dot(m[1], v), dot(m[2], v)]; }
  put(d) { const c = dot(d, this.F); if (c < -.75) return null; const k = 2 / (1 + c) * this.scale; return [this.w / 2 + k * dot(d, this.R), this.h / 2 - k * dot(d, this.U)]; }
  at(v) { return this.put(this.hor(v)); }
  static altaz(d) { return {alt: Math.asin(clamp(d[2], -1, 1)) * R2D, az: (Math.atan2(d[0], d[1]) * R2D + 360) % 360}; }
  unproject(x, y) {
    const px = (x - this.w / 2) / this.scale, py = (this.h / 2 - y) / this.scale, r = (px * px + py * py) / 4;
    return [0, 1, 2].map(i => (px * this.R[i] + py * this.U[i] + this.F[i] * (1 - r)) / (1 + r));
  }
  up(d) { const {alt, az} = Sky.altaz(d); return alt > -1 && alt > skyline(az); }
  onScreen(p, m = 30) { return p && p[0] > -m && p[1] > -m && p[0] < this.w + m && p[1] < this.h + m; }

  draw(s) { // s: {bodies, sunAlt, moonUp, dark, opts, focus, tour, meteors}
    this.paintBack(s);
    const c = this.ctx; c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.clearRect(0, 0, this.w, this.h);
    this.hot = []; this.boxes = []; this.cardinal = null; c.lineCap = c.lineJoin = 'round';
    const fov = this.view.fov, night = 1 - smooth(-8, 0, s.sunAlt), figs = new Set(s.tour?.figures || (s.focus?.kind === 'figure' ? [s.focus.id] : []));
    const base = {city: 3.4, suburb: 4.9, rural: 6.5}[s.dark];
    const limit = Math.min(6.6, base - 9 * smooth(-14, 2, s.sunAlt) - (s.dark === 'city' ? .3 : 1.1) * s.moonUp + Math.max(0, Math.log2(60 / fov)) * .9);
    this.limit = limit;
    if (s.opts.grid) this.grid();
    if (s.opts.path) { this.poly(this.ecliptic.map(v => this.hor(v)), 'rgba(255,190,150,.5)', 1.2, [2, 6]); }
    for (const f of this.figures) {
      const lit = figs.has(f.id); if (!lit && (!s.opts.lines || night < .1 || fov < 3)) continue;
      for (const l of f.path) this.poly(l.map(v => this.hor(v)), lit ? 'rgba(255,149,128,.95)' : `rgba(150,200,210,${.34 * night})`, lit ? 1.8 : 1, null, 5);
    }
    if (s.opts.deep || s.focus?.kind === 'deep') for (const d of DEEP) {
      if (!s.opts.deep && d !== s.focus) continue;
      const h = this.hor(d.v), p = this.up(h) && this.put(h); if (!this.onScreen(p, 200)) continue;
      const r = Math.max(5, d.size / 2 * D2R * this.scale), a = clamp((limit + 2.5 - d.mag) / 5, 0, .75) * night; if (a > 0) this.deep(d, p, r, a);
      if (a > 0 || d === s.focus) this.hot.push({o: d, p, r: Math.max(r * .7, 16), rank: 3});
    }
    // stars, bright ones last
    const n = this.stars.findIndex(x => x.mag > limit), end = n < 0 ? this.stars.length : n, boost = 1 + Math.max(0, Math.log2(50 / fov)) * .16;
    for (let i = end - 1; i >= 0; i--) {
      const st = this.stars[i], h = this.hor(st.v); if (h[2] < 0) continue;
      const p = this.put(h); if (!this.onScreen(p, 10) || !this.up(h)) continue;
      const k = limit - st.mag, air = smooth(-.02, .22, h[2]), r = clamp(.42 + k * .27, .5, 2.6) * boost;
      c.globalAlpha = clamp(.3 + k * .28, .25, 1) * mix(.45, 1, air); c.fillStyle = st.css;
      if (st.mag < 1.7 && k > 1) this.halo(p, r * 5, st.css, .32 * air);
      c.beginPath(); c.arc(p[0], p[1], r, 0, 7); c.fill();
      this.hot.push({o: st, p, r: 12, rank: 4 + st.mag});
    }
    c.globalAlpha = 1;
    for (const b of [...s.bodies].sort((a, b) => b.dist - a.dist)) this.body(b, s, limit);
    if (s.tour?.hop) this.hop(s.tour.hop);
    if (s.meteors) this.meteors(s.meteors);
    this.compass(s.stops || []); // antes que los nombres, para que le dejen sitio
    // labels, most important first
    if (s.focus) this.ring(s.focus, s);
    if (s.opts.names) {
      for (const b of s.bodies) if (b.p && b.name !== s.focus?.name && b.r < 60) this.label(b.name, b.p, b.r + 6, b.id === 'Sun' || b.id === 'Moon' ? 15 : 15, '#fff', 500);
      const m = fov > 100 ? 1.3 : fov > 55 ? 2 : fov > 25 ? 3.2 : 6;
      const wanted = new Set(s.tour?.hopIds || []);
      for (const x of this.hot) if (!x.o.kind && x.o.name && (x.o.mag < Math.min(m, limit) || wanted.has(x.o.id)) && x.o !== s.focus && fov > .8) x.lab = 1;
      for (const x of this.hot.filter(x => x.lab).sort((a, b) => a.o.mag - b.o.mag)) this.label(x.o.name, x.p, 8, 14, '#d5e6e6');
      if (night > .3) for (const f of this.figures) {
        const lit = figs.has(f.id); if (!lit && (f.rank > (fov > 100 ? 1 : fov > 60 ? 2 : 3) || fov < 8 || !s.opts.lines)) continue;
        const h = this.hor(f.v), p = this.up(h) && this.put(h); if (!this.onScreen(p, 0) || f === s.focus) continue;
        const box = this.label(f.name, p, 0, lit ? 19 : 16, lit ? '#ff9580' : 'rgba(150,200,210,.8)', lit ? 500 : 400, true);
        if (box) this.hot.push({o: f, p, r: 24, rank: 9});
      }
      if (fov < 70 && s.opts.deep) for (const x of this.hot) if (x.o.kind === 'deep' && x.o !== s.focus && (x.o.mag < 4.2 || fov < 25)) this.label(x.o.name, x.p, 10, 14, '#b9d3d4');
    }
    if (s.opts.grid) this.gridLabels();
    if (s.opts.red) { c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(225,45,30,.88)'; c.fillRect(0, 0, this.w, this.h); c.globalCompositeOperation = 'source-over'; }
  }
  paintBack(s) {
    const gl = this.gl; if (!gl) { this.back.style.background = s.sunAlt > -4 ? 'linear-gradient(#1b4a66,#6ba0ad)' : 'linear-gradient(#030e15,#0e343c)'; return; }
    const u = this.u, m = this.rot; gl.viewport(0, 0, this.back.width, this.back.height);
    gl.uniform2f(u.size, this.back.width, this.back.height); gl.uniform1f(u.scale, this.scale * this.gd);
    gl.uniform1f(u.sunAlt, s.sunAlt); gl.uniform1f(u.moonUp, s.moonUp * smooth(.3, 8, this.view.fov)); gl.uniform1f(u.red, s.opts.red ? 1 : 0);
    gl.uniform1f(u.glow, {city: 1, suburb: .45, rural: 0}[s.dark]);
    gl.uniform1f(u.mwGain, {city: 0, suburb: .18, rural: .62}[s.dark] * (1 - smooth(-16, -7, s.sunAlt)) * (1 - .7 * s.moonUp) * smooth(.5, 6, this.view.fov));
    gl.uniform3fv(u.R, this.R); gl.uniform3fv(u.U, this.U); gl.uniform3fv(u.F, this.F);
    gl.uniform3fv(u.sun, s.sunHor); gl.uniform3fv(u.moon, s.moonHor);
    gl.uniformMatrix3fv(u.toEq, false, [...m[0], ...m[1], ...m[2]]); // columns = rows of rot, i.e. its transpose
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  halo(p, r, css, a) {
    const c = this.ctx, g = c.createRadialGradient(p[0], p[1], 0, p[0], p[1], r), o = c.globalAlpha;
    g.addColorStop(0, css); g.addColorStop(.25, css.replace('rgb(', 'rgba(').replace(')', ',.35)')); g.addColorStop(1, css.replace('rgb(', 'rgba(').replace(')', ',0)'));
    c.globalAlpha = a; c.fillStyle = g; c.beginPath(); c.arc(p[0], p[1], r, 0, 7); c.fill(); c.globalAlpha = o;
  }
  poly(ds, css, width, dash, gap = 0) { // polyline of horizontal directions; gap leaves room around the stars
    const c = this.ctx; c.strokeStyle = css; c.lineWidth = width; c.setLineDash(dash || []); c.beginPath();
    for (let i = 1; i < ds.length; i++) {
      if (!this.up(ds[i - 1]) || !this.up(ds[i])) continue;
      const a = this.put(ds[i - 1]), b = this.put(ds[i]); if (!a || !b || (!this.onScreen(a, 900) && !this.onScreen(b, 900))) continue;
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < gap * 2 + 1 || l > 6000) continue;
      const x = (b[0] - a[0]) / l * gap, y = (b[1] - a[1]) / l * gap;
      c.moveTo(a[0] + x, a[1] + y); c.lineTo(b[0] - x, b[1] - y);
    }
    c.stroke(); c.setLineDash([]);
  }
  grid() {
    const ring = (f, n) => this.poly(Array.from({length: n + 1}, (_, i) => f(i / n)), 'rgba(255,112,92,.2)', 1); // rojizo y tenue: orienta sin competir con las estrellas
    if (this.view.fov < 6) return;
    const dir = (az, alt) => [Math.cos(alt * D2R) * Math.sin(az * D2R), Math.cos(alt * D2R) * Math.cos(az * D2R), Math.sin(alt * D2R)];
    for (const alt of [15, 30, 45, 60, 75]) { ring(t => dir(t * 360, alt), 120); }
    for (let az = 0; az < 360; az += 30) ring(t => dir(az, t * 88), 40);
  }
  gridLabels() { // al final, para que nunca le quiten el sitio al nombre de una estrella
    if (this.view.fov < 6) return;
    for (const alt of [15, 30, 45, 60, 75]) { const a = (this.view.az + 3) * D2R, h = alt * D2R, p = this.put([Math.cos(h) * Math.sin(a), Math.cos(h) * Math.cos(a), Math.sin(h)]); if (this.onScreen(p, -10)) this.label(alt + '°', p, 4, 13, 'rgba(255,138,118,.7)'); }
  }
  hop(vs) {
    const c = this.ctx;
    for (let i = 1; i < vs.length; i++) {
      const seg = Array.from({length: 25}, (_, k) => this.hor(unit(add(vs[i - 1], add(vs[i], vs[i - 1], -1), .02 + k / 25))));
      this.poly(seg, '#fff', 2.2, [1, 7]);
      const a = this.put(seg[23]), b = this.put(seg[24]); if (!a || !b || !this.up(seg[24])) continue;
      const t = Math.atan2(b[1] - a[1], b[0] - a[0]); c.strokeStyle = '#fff'; c.lineWidth = 2.2; c.beginPath();
      c.moveTo(b[0] - 9 * Math.cos(t - .5), b[1] - 9 * Math.sin(t - .5)); c.lineTo(b[0], b[1]); c.lineTo(b[0] - 9 * Math.cos(t + .5), b[1] - 9 * Math.sin(t + .5)); c.stroke();
    }
  }
  deep(d, p, r, a) {
    const c = this.ctx; c.save(); c.translate(p[0], p[1]);
    if (/galaxia/.test(d.about) && d.id !== 'LMC' && d.id !== 'SMC') { const q = this.at(unit(add(d.v, [Math.cos(35 * D2R), Math.sin(35 * D2R), .9], .01))); if (q) c.rotate(Math.atan2(q[1] - p[1], q[0] - p[0])); c.scale(1, .36); }
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, d.tint); g.addColorStop(.18, d.tint + '99'); g.addColorStop(.5, d.tint + '33'); g.addColorStop(1, d.tint + '00');
    const cluster = /cúmulo/.test(d.about), soft = /abierto/.test(d.about); c.globalAlpha = soft ? a * .3 : a; c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill();
    if (/moribunda/.test(d.about) && r > 12) { c.strokeStyle = d.tint; c.lineWidth = r * .25; c.globalAlpha = a * .7; c.beginPath(); c.arc(0, 0, r * .6, 0, 7); c.stroke(); }
    if ((cluster || /nube/.test(d.about)) && r > 18) { // illustrative member stars, fixed per object
      let s = Math.round(d.ra * 1000); const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; c.fillStyle = '#fff';
      for (let i = 0, n = soft ? 60 : cluster ? 420 : 50; i < n; i++) { const t = rnd() * 7, q = Math.pow(rnd(), soft ? .8 : cluster ? 2 : 1) * r * .95; c.globalAlpha = a * (.25 + rnd() * .75); c.beginPath(); c.arc(q * Math.cos(t), q * Math.sin(t), .5 + rnd() * (soft ? 1.1 : .6), 0, 7); c.fill(); }
    }
    c.restore();
  }
  body(b, s, limit) {
    b.p = null; const h = this.hor(b.v), p = this.put(h); if (!p || !this.up(h) || !this.onScreen(p, 400)) return;
    const c = this.ctx, true_ = b.radius * this.scale;
    const least = b.id === 'Moon' ? 10 : b.id === 'Sun' ? 11 : clamp(3.6 - b.mag * .5, 1.4, 5.4);
    if (b.id !== 'Moon' && b.id !== 'Sun' && b.mag > limit + .5 && s.focus?.id !== b.id) return;
    const r = Math.max(true_, least); b.p = p; b.r = r; this.hot.push({o: b, p, r: Math.max(16, r), rank: 0});
    const ang = v => { const q = this.at(unit(add(b.v, v, .002))); return q ? Math.atan2(q[1] - p[1], q[0] - p[0]) : 0; };
    const disc = () => { c.beginPath(); c.arc(0, 0, r, 0, 7); };
    c.save(); c.translate(p[0], p[1]);
    if (b.id === 'Sun') { this.ctx.restore(); this.halo(p, r * 5, 'rgb(255,240,205)', .9); c.fillStyle = '#fffbe8'; c.beginPath(); c.arc(p[0], p[1], r, 0, 7); c.fill(); return; }
    if (b.id !== 'Moon' && true_ < 4) { c.restore(); this.halo(p, r * 4.5, b.css, .5); c.fillStyle = b.css; c.beginPath(); c.arc(p[0], p[1], r, 0, 7); c.fill(); return; }
    const north = ang(b.north);
    if (b.axes && this.scope.ready(b.id)) {
      c.restore(); const sun = s.bodies.find(x => x.id === 'Sun'), day = smooth(-6, 2, s.sunAlt);
      if (b.id === 'Moon' && r < 60 && day < .5) this.halo(p, r * 4, 'rgb(215,232,235)', .25 * b.lit);
      this.scope.draw(c, b, p, r, north, this.w, this.h, this.dpr, day, sun.v, sun.dist);
      if (b.id === 'Moon' && s.opts.names) for (const q of this.scope.places(b, p, r, north, sun.v, sun.dist)) { if (!this.onScreen(q.p, 0)) continue; if (q.dot) { c.fillStyle = '#ff9580'; c.beginPath(); c.arc(q.p[0], q.p[1], 2.5, 0, 7); c.fill(); } this.label(q.name, q.p, q.dot ? 7 : 0, q.dot ? 14 : 15, '#fff', q.dot ? 400 : 500, !q.dot); }
      this.moons(b, p, r); return;
    }
    if (b.id === 'Moon' || b.id === 'Venus' || b.id === 'Mercury' || b.id === 'Mars') {
      const lim = ang(s.sunV), day = s.sunAlt > -4;
      if (b.id === 'Moon' && !day) { c.restore(); this.halo(p, r * 4, 'rgb(215,232,235)', .25 * b.lit); c.save(); c.translate(p[0], p[1]); }
      c.fillStyle = day ? 'rgba(120,150,165,.25)' : '#142a30'; disc(); c.fill();
      c.save(); c.rotate(lim); const x = r * (1 - 2 * b.lit); c.beginPath(); c.arc(0, 0, r, -Math.PI / 2, Math.PI / 2); c.ellipse(0, 0, Math.abs(x), r, 0, Math.PI / 2, -Math.PI / 2, x > 0); c.closePath(); c.rotate(-lim); c.clip();
      const g = c.createRadialGradient(0, 0, r * .2, 0, 0, r); g.addColorStop(0, b.css); g.addColorStop(1, b.edge); c.fillStyle = g; disc(); c.fill();
      if (b.id === 'Moon') {
        c.rotate(north + Math.PI / 2);
        for (const [lo, la, z, dark] of [[-16, 33, 17, 1], [18, 28, 10, 1], [31, 9, 13, 1], [59, 17, 7, 1], [51, -8, 10, 1], [35, -15, 5, 1], [-17, -21, 11, 1], [-39, -24, 6, 1], [-52, 12, 19, 1], [-30, -4, 12, 1], [0, 56, 7, 1], [-30, 58, 7, 1], [-11, -43, 3, 0], [-20, 10, 2.5, 0], [-38, 8, 1.6, 0], [-47, 24, 1.4, 0]]) {
          const x = Math.cos(la * D2R) * Math.sin(lo * D2R) * r, y = -Math.sin(la * D2R) * r, q = z * D2R * r;
          const m = c.createRadialGradient(0, 0, 0, 0, 0, 1), col = dark ? '96,112,116' : '255,255,250'; m.addColorStop(0, `rgba(${col},.62)`); m.addColorStop(.7, `rgba(${col},.5)`); m.addColorStop(1, `rgba(${col},0)`);
          c.save(); c.translate(x, y); c.rotate(Math.atan2(y, x)); c.scale(q * 1.1 * Math.max(.25, Math.sqrt(1 - Math.min(.95, (x * x + y * y) / r / r))), q * 1.1); c.fillStyle = m; c.beginPath(); c.arc(0, 0, 1, 0, 7); c.fill(); c.restore();
        }
      }
      if (b.id === 'Mars') { c.rotate(north + Math.PI / 2); c.fillStyle = 'rgba(95,45,30,.5)'; c.beginPath(); c.ellipse(r * .1, r * .15, r * .6, r * .2, .2, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.ellipse(0, -r * .95, r * .32, r * .12, 0, 0, 7); c.fill(); }
      c.restore(); c.restore();
    } else {
      c.rotate(north + Math.PI / 2);
      const ringPart = front => { const k = Math.max(.02, Math.abs(Math.sin(b.tilt * D2R))), side = (b.tilt > 0) === front; for (const [q, w, a] of [[1.38, .22, .45], [1.74, .4, .85], [2.14, .24, .6]]) { c.strokeStyle = `rgba(232,214,176,${a})`; c.save(); c.beginPath(); c.rect(-r * 3, side ? 0 : -r * 3, r * 6, r * 3); c.clip(); c.scale(1, k); c.lineWidth = r * w; c.beginPath(); c.arc(0, 0, r * q, 0, 7); c.stroke(); c.restore(); } };
      if (b.id === 'Saturn') ringPart(false);
      const g = c.createRadialGradient(0, 0, r * .3, 0, 0, r); g.addColorStop(0, b.css); g.addColorStop(1, b.edge); c.fillStyle = g; disc(); c.fill();
      if (b.id === 'Jupiter' || b.id === 'Saturn') { c.save(); disc(); c.clip(); for (const [y, w, a] of [[-.62, .1, .25], [-.28, .16, .6], [.24, .18, .55], [.6, .1, .3]]) { c.fillStyle = `rgba(150,98,66,${a * (b.id === 'Saturn' ? .4 : 1)})`; c.fillRect(-r, (y - w / 2) * r, 2 * r, w * r); } if (b.id === 'Jupiter') { c.fillStyle = '#c4694a'; c.beginPath(); c.ellipse(r * .3, r * .36, r * .15, r * .09, 0, 0, 7); c.fill(); } c.restore(); }
      if (b.id === 'Saturn') ringPart(true);
      c.restore();
    }
    this.moons(b, p, r);
  }
  moons(b, p, r) {
    const c = this.ctx;
    for (const m of b.moons || []) { const q = this.at(m.v); if (!q || !this.onScreen(q, 20) || (Math.hypot(q[0] - p[0], q[1] - p[1]) < r)) continue; c.fillStyle = '#fff'; c.beginPath(); c.arc(q[0], q[1], Math.max(2.2, r * .025), 0, 7); c.fill(); this.label(m.name, q, 6, 13, '#d5e6e6'); }
  }
  ring(o, s) {
    const h = this.hor(o.v), p = this.up(h) && this.put(h); if (!this.onScreen(p, 0)) return;
    if (o.kind === 'body' && o.r > 8 && o.radius * this.scale > 8) return; // a disc this large needs no marker
    const c = this.ctx, big = o.kind === 'figure' ? 0 : Math.max(16, (o.r || (o.size ? o.size / 2 * D2R * this.scale : 0)) * (o.id === 'Saturn' && o.r > 6 ? 2.4 : 1) + 8);
    if (big && big < Math.min(this.w, this.h) * .45) { c.strokeStyle = '#ff9580'; c.lineWidth = 2; c.beginPath(); c.arc(p[0], p[1], big, 0, 7); c.stroke(); }
    const name = o.name || o.label; if (o.kind === 'figure') this.label(name, p, 0, 20, '#ff9580', 500, true); else if (big < this.h * .3) this.label(name, p, big + 6, 18, '#ff9580', 500);
  }
  label(text, p, off, size, css, weight = 400, centre) {
    const c = this.ctx; c.font = `${weight} ${size}px Jost,Futura,sans-serif`; const w = c.measureText(text).width, H = size + 2;
    const spots = centre ? [[p[0] - w / 2, p[1]]] : [[p[0] + off, p[1]], [p[0] - off - w, p[1]], [p[0] - w / 2, p[1] + off + size * .6], [p[0] - w / 2, p[1] - off - size * .6]];
    for (const [x, y] of spots) {
      if (x < 6 || x + w > this.w - 6 || y < 62 || y > this.h - 8) continue;
      const b = [x - 3, y - H / 2, x + w + 3, y + H / 2]; if (this.boxes.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) continue;
      this.boxes.push(b); c.textBaseline = 'middle'; c.lineWidth = 3; c.strokeStyle = 'rgba(3,18,24,.65)'; c.strokeText(text, x, y); c.fillStyle = css; c.fillText(text, x, y); return b;
    }
  }
  compass(stops) { // stops: rectángulos de los botones, para no quedar debajo de ellos
    const dome = this.view.fov > 130, c = this.ctx, near = Math.round(this.view.az / 90) % 4 * 2, taken = [...stops]; let seen = false;
    const free = (x, y, w, h) => !taken.some(q => x < q[2] && x + w > q[0] && y < q[3] && y + h > q[1]);
    ['Norte', 'Noreste', 'Este', 'Sureste', 'Sur', 'Suroeste', 'Oeste', 'Noroeste'].forEach((n, i) => {
      if (this.view.fov < 6) return;
      const a = i * 45 * D2R, e = (dome ? -3.5 : -2.2) * D2R, p = this.put([Math.cos(e) * Math.sin(a), Math.cos(e) * Math.cos(a), Math.sin(e)]); if (!p) return;
      c.font = `${i % 2 ? 400 : 500} ${i % 2 ? 14 : 17}px Jost,Futura,sans-serif`; const w = c.measureText(n).width; let x = p[0] - w / 2;
      if (dome) { if (p[0] < this.w / 2 - 20) x = p[0] - w; else if (p[0] > this.w / 2 + 20) x = p[0]; }
      if (p[1] > this.h - 4 || p[1] < 0 || x < 0 || x + w > this.w) return;
      c.textBaseline = 'middle'; c.fillStyle = i === near ? '#ff8a76' : i % 2 ? '#a3bfc1' : '#eaf4f3'; c.fillText(n, x, p[1]);
      if (i === near) seen = free(x, p[1] - 9, w, 18); taken.push([x - 4, p[1] - 11, x + w + 4, p[1] + 11]);
    });
    if (!seen && !dome) this.edge(['Norte', 'Este', 'Sur', 'Oeste'][near / 2], near * 45 * D2R, free);
  }
  edge(name, az, free) { // el punto cardinal más cercano, en la orilla y con una flecha hacia él
    const c = this.ctx, d = [Math.sin(az), Math.cos(az), 0], x0 = dot(d, this.R), y0 = -dot(d, this.U), l = Math.hypot(x0, y0) || 1, dx = x0 / l, dy = y0 / l;
    c.font = '600 15px Jost,Futura,sans-serif'; const w = c.measureText(name).width + 38, h = 28, X = this.w / 2 - w / 2 - 8, Y = this.h / 2 - h / 2 - 8;
    const side = X * Math.abs(dy) < Y * Math.abs(dx), k = side ? X / Math.abs(dx) : Y / Math.abs(dy), cx = this.w / 2 + dx * k, cy = this.h / 2 + dy * k; let x = cx, y = cy;
    // si un botón ocupa ese sitio, se corre por la misma orilla; si no cabe, prueba un poco más adentro
    busca: for (let fila = 0; fila < 8; fila++) for (let i = 0; i < 90; i++) {
      const s = Math.ceil(i / 2) * 8 * (i % 2 ? -1 : 1), q = fila * 18, tx = side ? cx - Math.sign(dx) * q : clamp(cx + s, this.w / 2 - X, this.w / 2 + X), ty = side ? clamp(cy + s, this.h / 2 - Y, this.h / 2 + Y) : cy - Math.sign(dy) * q;
      if (free(tx - w / 2 - 3, ty - h / 2 - 3, w + 6, h + 6)) { x = tx; y = ty; break busca; }
    }
    this.boxes.push([x - w / 2, y - h / 2, x + w / 2, y + h / 2]);
    c.fillStyle = 'rgba(3,18,24,.66)'; c.beginPath(); c.roundRect ? c.roundRect(x - w / 2, y - h / 2, w, h, 14) : c.rect(x - w / 2, y - h / 2, w, h); c.fill();
    const left = side && dx < 0, ax = x + (left ? -1 : 1) * (w / 2 - 15), t = Math.atan2(dy, dx); c.fillStyle = '#ff8a76';
    c.beginPath(); c.moveTo(ax + 6 * Math.cos(t), y + 6 * Math.sin(t)); c.lineTo(ax + 6 * Math.cos(t + 2.4), y + 6 * Math.sin(t + 2.4)); c.lineTo(ax + 6 * Math.cos(t - 2.4), y + 6 * Math.sin(t - 2.4)); c.fill();
    c.textBaseline = 'middle'; c.fillText(name, x - w / 2 + (left ? 27 : 11), y + .5); this.cardinal = {name, x, y, w, h};
  }
  meteors({v, list, now}) {
    const c = this.ctx, d0 = this.hor(v);
    for (const m of list) {
      const t = now === null ? .7 : (now - m.t0) / m.dur; if (t < 0 || t > 1.4) continue;
      const tan = unit([m.x - d0[0] * m.x * d0[0], m.y, m.z]), go = q => unit(add(d0, tan, Math.tan(clamp(m.start + q * m.len, 1, 80) * D2R)));
      const a = go(clamp(t - .45, 0, 1)), b = go(Math.min(t, 1)); if (!this.up(a) || !this.up(b)) continue;
      const p = this.put(a), q = this.put(b); if (!p || !q) continue;
      const g = c.createLinearGradient(...p, ...q); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, `rgba(255,255,255,${clamp(1.4 - t, 0, 1)})`);
      c.strokeStyle = g; c.lineWidth = m.w; c.beginPath(); c.moveTo(...p); c.lineTo(...q); c.stroke();
    }
  }
  pick(x, y) { let best, score = 1e9; for (const h of this.hot) { const d = Math.hypot(h.p[0] - x, h.p[1] - y); if (d > h.r + 8) continue; const s = d + h.rank * 4; if (s < score) { score = s; best = h.o; } } return best; }
}
