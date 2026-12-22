// Telescope view: draws the Moon and planets as real spheres (WebGL), then hands the picture to the 2D sky canvas.
// Work happens in units of the body's equatorial radius. Frame: x right, y = projected north pole, z towards Earth.
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const MAPS = {Moon: 'luna', Mercury: 'mercurio', Venus: 'venus', Mars: 'marte', Jupiter: 'jupiter', Saturn: 'saturno', Uranus: 'urano', Neptune: 'neptuno'};
const LOOK = { // flattening, surface law (0 cloud tops, 1 dusty rock), map contrast, brightness
  Moon: [0, 1, 1.12, 1.25], Mercury: [0, 1, 1, 1.35], Venus: [0, 0, .28, 1.12], Mars: [.006, .5, .82, 1.18], Jupiter: [.065, 0, 1.05, 1.12], Saturn: [.098, 0, 1, 1.1], Uranus: [.023, 0, .6, 1.02], Neptune: [.017, 0, .8, 1.15]};
// Moon features to name: longitude east, latitude north, name, smallest disc radius (px) at which the name appears
const MOON_NAMES = [[-17, 34, 'Mar de las Lluvias', 90], [18, 28, 'Mar de la Serenidad', 90], [31, 8, 'Mar de la Tranquilidad', 90], [59, 17, 'Mar de las Crisis', 90], [-50, 14, 'Océano de las Tormentas', 90],
  [-11, -43, 'Tycho', 90], [-20, 10, 'Copérnico', 120], [-38, 8, 'Kepler', 200], [-47, 24, 'Aristarco', 200], [-9, 52, 'Platón', 170], [51, -8, 'Mar de la Fecundidad', 170], [35, -15, 'Mar del Néctar', 200], [-16, -21, 'Mar de las Nubes', 170],
  [-39, -24, 'Mar de la Humedad', 200], [-14, -58, 'Clavius', 200], [23.5, .7, 'Apolo 11 (1969)', 260], [-2, -9, 'Ptolomeo', 330], [26, -11, 'Teófilo', 330], [61, -9, 'Langrenus', 330], [-68, -5, 'Grimaldi', 260], [-4, 30, 'Arquímedes', 330], [3.6, 26.1, 'Apolo 15 (1971)', 420], [30.8, 20.2, 'Apolo 17 (1972)', 420]];

const BALL = `precision highp float;
uniform vec2 size,centre;uniform float R,turn,flat_,rock,contrast,gain,shine,day,rings;uniform vec3 sun,mean,tone;uniform mat3 body;uniform sampler2D map;
vec4 ring(float r){ // colour and opacity at r planet radii: C ring, B ring, Cassini division, A ring with Encke gap
 if(r<1.239||r>2.27)return vec4(0.);
 float n=.5+.5*sin(r*190.+3.*sin(r*47.)),a,l;
 if(r<1.527){a=.10+.16*(r-1.239)/.288+.04*n;l=.45;}else if(r<1.951){a=.80+.17*smoothstep(1.55,1.75,r)-.06*n;l=.86+.14*smoothstep(1.55,1.72,r)-.07*n;}
 else if(r<2.027){a=.10;l=.4;}else{a=.62-.05*n;l=.68;if(abs(r-2.214)<.004)a=.05;}
 return vec4(vec3(.93,.85,.72)*l,a);}
float hit(vec3 o,vec3 d,out float disc){vec3 k=vec3(1.,1.,1./(1.-flat_));o*=k;d*=k;float a=dot(d,d),b=dot(o,d),c=dot(o,o)-1.;disc=b*b-a*c;return disc<0.?-1e3:(-b+sqrt(disc))/a;}
void main(){
 vec2 q=(vec2(gl_FragCoord.x,size.y-gl_FragCoord.y)-centre)/R;
 float ct=cos(turn),st=sin(turn);vec2 p=vec2(q.x*ct+q.y*st,-(-q.x*st+q.y*ct));
 vec3 o=body*vec3(p,0.),d=body*vec3(0.,0.,1.),s=body*sun;float disc,t=hit(o,d,disc);
 vec4 col=vec4(0.);
 if(disc>0.){
  vec3 h=o+t*d,n=normalize(vec3(h.xy,h.z/((1.-flat_)*(1.-flat_))));
  vec2 uv=vec2(fract(.5+atan(h.y,h.x)/6.2831853),.5-asin(clamp(h.z/(1.-flat_),-1.,1.))/3.1415927);
  vec3 c=texture2D(map,uv).rgb;c=(tone+(c-mean)*contrast)*gain;
  float mu0=dot(n,s),mu=max(dot(n,d),.02),l0=max(mu0,0.);
  float cloud=pow(l0,.8)*mix(.55,1.,pow(mu,.5)),dust=min(1.,1.9*l0/(l0+mu))*smoothstep(0.,.12,l0);
  float l=mix(cloud,dust,rock);
  if(rings>.5&&s.z*h.z<0.){float u=-h.z/s.z;l*=1.-.8*ring(length(h.xy+u*s.xy)).a;}
  vec3 dark=c*shine*vec3(.75,.9,1.);
  float edge=clamp(disc*R*.5,0.,1.);
  col=vec4(c*l+dark,1.);col.a=edge*mix(1.,clamp(l*1.5,0.,1.),day);col.rgb*=col.a;
 }
 if(rings>.5&&abs(d.z)>1e-4){
  float u=-o.z/d.z;vec3 g=o+u*d;vec4 r=ring(length(g.xy));
  if(r.a>0.&&(disc<0.||u>t)){
   float sd,su=hit(g,s,sd);if(sd>0.&&su>0.)r.rgb*=.06;
   if(s.z*d.z<0.)r.rgb*=.3;
   col=vec4(r.rgb*r.a+col.rgb*(1.-r.a),r.a+col.a*(1.-r.a));
  }
 }
 gl_FragColor=col;}`;

class Telescope {
  constructor(onload) { this.onload = onload; this.maps = {}; this.start(); }
  start() {
    this.canvas = document.createElement('canvas'); const gl = this.gl = this.canvas.getContext('webgl', {premultipliedAlpha: true, preserveDrawingBuffer: true}); if (!gl) return;
    this.canvas.addEventListener('webglcontextlost', () => { this.gl = null; this.maps = {}; setTimeout(() => { this.start(); this.onload(); }, 500); }, {once: true});
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'], [gl.FRAGMENT_SHADER, BALL]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(s)); this.gl = null; return; } gl.attachShader(p, s); }
    gl.linkProgram(p); gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(p, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    this.u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; this.u[n] = gl.getUniformLocation(p, n); }
  }
  load(id) { // fetch a surface map the first time it is needed
    if (!this.gl || !MAPS[id] || this.maps[id]) return; const m = this.maps[id] = {};
    (async () => {
      const r = await fetch(`mapas/${MAPS[id]}.jpg`); if (!r.ok) throw Error(r.status); const url = URL.createObjectURL(await r.blob()), img = new Image(); img.src = url; await img.decode();
      const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d'); x.drawImage(img, 0, img.height * .2, img.width, img.height * .6, 0, 0, 1, 1); m.mean = [...x.getImageData(0, 0, 1, 1).data].slice(0, 3).map(v => v / 255);
      const gl = this.gl; if (!gl) return; gl.bindTexture(gl.TEXTURE_2D, m.tex = gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      URL.revokeObjectURL(url); m.ready = true; this.onload();
    })().catch(e => console.warn('mapa', id, e)); // the simple drawing stays in place
  }
  ready(id) { this.load(id); return !!(this.gl && this.maps[id]?.ready); }
  static frame(b) { const f = b.v, y = unit(add(b.north, f, -dot(b.north, f))); return [cross(f, y), y, [-f[0], -f[1], -f[2]]]; }
  // draw body b with its centre at p and radius r (CSS px); north = screen angle of its north pole
  draw(c, b, p, r, north, w, h, dpr, day, sunV, sunDist) {
    const gl = this.gl, u = this.u, m = this.maps[b.id], reach = r * (b.id === 'Saturn' ? 2.3 : 1.02) + 1, look = LOOK[b.id];
    const x0 = Math.max(0, Math.floor(p[0] - reach)), y0 = Math.max(0, Math.floor(p[1] - reach)), x1 = Math.min(w, Math.ceil(p[0] + reach)), y1 = Math.min(h, Math.ceil(p[1] + reach)); if (x1 <= x0 || y1 <= y0) return;
    const ss = Math.min(dpr * (r < 220 ? 2 : 1), 2600 / Math.max(x1 - x0, y1 - y0)), W = Math.ceil((x1 - x0) * ss), H = Math.ceil((y1 - y0) * ss);
    if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; } gl.viewport(0, 0, W, H);
    const F = Telescope.frame(b), toSun = unit(add(sunV.map(q => q * sunDist), b.v, -b.dist));
    gl.bindTexture(gl.TEXTURE_2D, m.tex); gl.uniform1i(u.map, 0); gl.uniform2f(u.size, W, H); gl.uniform2f(u.centre, (p[0] - x0) * ss, (p[1] - y0) * ss);
    gl.uniform1f(u.R, r * ss); gl.uniform1f(u.turn, north + Math.PI / 2); gl.uniform1f(u.flat_, look[0]); gl.uniform1f(u.rock, look[1]); gl.uniform1f(u.contrast, look[2]); gl.uniform1f(u.gain, look[3]);
    gl.uniform1f(u.shine, b.id === 'Moon' ? .012 + .07 * (1 - b.lit) : .012); gl.uniform1f(u.day, day); gl.uniform1f(u.rings, b.id === 'Saturn' ? 1 : 0); gl.uniform3fv(u.mean, m.mean); gl.uniform3fv(u.tone, b.id === 'Venus' ? [.93, .89, .77] : m.mean); // Venus: the map is false colour, the clouds are really cream-white
    gl.uniform3fv(u.sun, F.map(e => dot(e, toSun))); gl.uniformMatrix3fv(u.body, false, F.flatMap(e => b.axes.map(a => dot(a, e))));
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3);
    c.imageSmoothingQuality = 'high'; c.drawImage(this.canvas, x0, y0, W / ss, H / ss);
  }
  // named places on the Moon that face us and are in sunlight: [{name, p}]
  places(b, p, r, north, sunV, sunDist) {
    const F = Telescope.frame(b), toSun = unit(add(sunV.map(q => q * sunDist), b.v, -b.dist)), t = north + Math.PI / 2, out = [];
    for (const [lon, lat, name, least] of MOON_NAMES) {
      if (r < least) continue; const l = vec(lon, lat), n = [0, 1, 2].map(i => l[0] * b.axes[0][i] + l[1] * b.axes[1][i] + l[2] * b.axes[2][i]);
      if (dot(n, F[2]) < .2 || dot(n, toSun) < .03) continue; const x = dot(n, F[0]) * r, y = -dot(n, F[1]) * r;
      out.push({name, dot: !/^(Mar|Océano)/.test(name), p: [p[0] + x * Math.cos(t) - y * Math.sin(t), p[1] + x * Math.sin(t) + y * Math.cos(t)]});
    }
    return out;
  }
}
