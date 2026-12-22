// The planetarium itself: clock, camera, what is up, the tour planner and the controls.
(async () => {
const A = Astronomy, $ = id => document.getElementById(id), MIN = 6e4, HOUR = 36e5, DAY = 864e5;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('planetarium.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('planetarium.' + k, JSON.stringify(v)); } catch {} } };

let stars, figures;
try {
  const get = async f => { const ya = window.cosmoPandaDatos?.[f]; if (ya) return ya; const r = await fetch(f); if (!r.ok) throw Error(f + ' ' + r.status); return r.json(); };
  [stars, figures] = await Promise.all([get('stars.json'), get('constellations.json')]);
} catch (e) { $('load').textContent = 'No se pudo cargar el catálogo de estrellas. Revisa tu conexión y vuelve a cargar la página.'; throw e; }
$('load').remove();
stars = stars.map(([ra, dec, mag, bv, name, bayer, con, id]) => ({ra, dec, mag, bv, name: STAR_NAMES[name] || name, intl: name, bayer, con, id}));
figures = figures.map(f => ({kind: 'figure', ...f}));
const starBy = new Map(stars.map(s => [s.id, s])), figBy = new Map(figures.map(f => [f.id, f])), deepBy = new Map(DEEP.map(d => [d.id, d]));

/* ---------- place, time zone, night ---------- */
const fmt = (o, tz = S.place.tz) => new Intl.DateTimeFormat(LANG, {timeZone: tz, ...o});
const clock = t => fmt({hour: 'numeric', minute: '2-digit'}).format(t);
const parts = (t, tz) => Object.fromEntries(new Intl.DateTimeFormat('en-GB', {timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'}).formatToParts(t).map(p => [p.type, p.value]));
const dayOf = (t, tz) => { const p = parts(t, tz); return `${p.year}-${p.month}-${p.day}`; };
const zoned = (day, h, tz) => { const [y, m, d] = day.split('-').map(Number), want = Date.UTC(y, m - 1, d, h); let t = want; for (let i = 0; i < 2; i++) { const p = parts(t, tz); t += want - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute); } return t; };
const LANG = 'es-GT', HOME = CITIES[0]; // Ciudad de Guatemala
const SUN = A.Body.Sun;
const saved = store.get('place'), S = {place: saved && saved.tz ? saved : HOME, byDefault: !saved, t: Date.now(), run: false, live: false, view: {az: 180, alt: 25, fov: 80}, focus: null, track: null, off: [0, 0], tour: null, mode: 'home',
  dark: store.get('dark', 'rural'), opts: {lines: true, names: true, deep: true, path: false, grid: true, red: false, ...store.get('opts', {})}};
if (!store.get('rejilla')) { S.opts.grid = true; store.set('rejilla', 1); } // ahora viene encendida; quien la apague en Ajustes la conserva apagada
let obs = new A.Observer(S.place.lat, S.place.lon, 0);
const rotAt = t => { const m = A.Rotation_EQJ_HOR(A.MakeTime(new Date(t)), obs).rot; return [[-m[0][1], -m[1][1], -m[2][1]], [m[0][0], m[1][0], m[2][0]], [m[0][2], m[1][2], m[2][2]]]; };
const altOf = (v, rot) => Sky.altaz([dot(rot[0], v), dot(rot[1], v), dot(rot[2], v)]);
const bodyV = (id, t) => { const e = A.Equator(id, A.MakeTime(new Date(t)), obs, false, true); return {v: unit([e.vec.x, e.vec.y, e.vec.z]), dist: e.dist}; };
const sunAlt = t => altOf(bodyV(SUN, t).v, rotAt(t)).alt;
const ms = x => x ? x.date.getTime() : null;

function nightOf(day) {
  const noon = zoned(day, 12, S.place.tz), at = new Date(noon), n = {day, noon};
  n.sunset = ms(A.SearchRiseSet(SUN, obs, -1, at, 1)); n.sunrise = ms(A.SearchRiseSet(SUN, obs, 1, n.sunset ? new Date(n.sunset) : at, 1));
  if (!n.sunset || !n.sunrise) { n.sunset = n.sunrise = null; n.always = sunAlt(noon) > 0 ? 'day' : 'night'; }
  n.mid = ms(A.SearchHourAngle(SUN, obs, 12, at).time);
  const cross = (dir, alt, from) => ms(A.SearchAltitude(SUN, obs, dir, new Date(from), 1, alt));
  n.deepest = sunAlt(n.mid);
  if (n.always === 'night' || n.deepest < -9) { n.from = sunAlt(noon) < -9 ? noon + 4 * HOUR : cross(-1, -9, noon) || n.mid; n.to = sunAlt(noon) < -9 ? noon + 20 * HOUR : cross(1, -9, n.from) || n.mid + HOUR; }
  else { n.from = n.mid - HOUR / 2; n.to = n.mid + HOUR / 2; }
  n.dark = n.deepest < -18 ? cross(-1, -18, noon) : null;
  n.start = noon; n.end = zoned(dayOf(noon + DAY, S.place.tz), 12, S.place.tz); // la barra: 24 horas locales, de mediodía a mediodía, con la noche al centro
  return n;
}
function tonight() { // the night in progress, or the next one
  const now = Date.now(), tz = S.place.tz, today = dayOf(now, tz);
  if (+parts(now, tz).hour < 12) { const y = nightOf(dayOf(zoned(today, 12, tz) - DAY, tz)); if (now < y.to - 45 * MIN) return y; }
  return nightOf(today);
}

/* ---------- the sky at time t ---------- */
const KM = 149597870.7;
const PLANETS = [['Moon', 1737.4, '#f6f7ee', '#d3dad6'], ['Mercury', 2440, '#f0dcc8', '#b99f88'], ['Venus', 6052, '#fffbe9', '#ead9a8'], ['Mars', 3390, '#ffab7e', '#c96441'], ['Jupiter', 71492, '#fff0d6', '#c9a27c'], ['Saturn', 60268, '#ffe9b8', '#c9a869'], ['Uranus', 25362, '#c2f0f0', '#7fbfc6'], ['Neptune', 24622, '#a8c6ff', '#6285cf'], ['Sun', 695700, '#fffbe8', '#ffe9a8']];
const BODY_NAMES = {Moon: 'La Luna', Mercury: 'Mercurio', Venus: 'Venus', Mars: 'Marte', Jupiter: 'Júpiter', Saturn: 'Saturno', Uranus: 'Urano', Neptune: 'Neptuno', Sun: 'El Sol'};
const bodies = PLANETS.map(([id, km, css, edge]) => ({kind: 'body', id, name: BODY_NAMES[id], km, css: id === 'Moon' ? css : css.replace(/#(..)(..)(..)/, (_, a, b, c) => `rgb(${parseInt(a, 16)},${parseInt(b, 16)},${parseInt(c, 16)})`), edge}));
const bodyBy = new Map(bodies.map(b => [b.id, b]));
let slowAt = 0;
function compute() {
  const time = A.MakeTime(new Date(S.t)), slow = Math.abs(S.t - slowAt) > 5 * MIN; if (slow) slowAt = S.t;
  for (const b of bodies) {
    Object.assign(b, bodyV(b.id, S.t)); b.radius = b.km / KM / b.dist;
    if (slow || b.mag === undefined) {
      const i = A.Illumination(b.id, time); b.mag = i.mag; b.lit = i.phase_fraction; b.tilt = i.ring_tilt || 0;
    }
  }
  for (const b of bodies) if (b.id !== 'Sun' && (b.id === 'Moon' || !b.north || S.view.fov < 4)) { // how the globe is turned, as seen now (light left it a while ago)
    const x = A.RotationAxis(b.id, time.AddDays(-b.dist / 173.1446)), P = b.north = unit([x.north.x, x.north.y, x.north.z]), Q = unit([-P[1], P[0], 0]), E = cross(P, Q), w = x.spin * D2R;
    const X = unit(add(Q.map(q => q * Math.cos(w)), E, Math.sin(w))); b.axes = [X, cross(P, X), P];
  }
  const j = bodyBy.get('Jupiter');
  if (S.view.fov < 3) { const m = A.JupiterMoons(time.AddDays(-j.dist / 173.1446)), c = j.v.map(x => x * j.dist); j.moons = ['io', 'europa', 'ganymede', 'callisto'].map(k => ({name: {io: 'Ío', europa: 'Europa', ganymede: 'Ganímedes', callisto: 'Calisto'}[k], v: unit([c[0] + m[k].x, c[1] + m[k].y, c[2] + m[k].z])})); } else j.moons = null;
}

const sky = new Sky($('back'), $('over'), stars, figures);
let dirty = true; const touch = () => { dirty = true; }; sky.changed = touch;
new ResizeObserver(() => { sky.resize(); touch(); }).observe($('sky')); sky.resize();
document.fonts?.ready.then(touch);

const targetV = o => o.kind === 'body' ? bodyV(o.id, S.t).v : o.v;
let anim = null, last = performance.now(), liveTick = 0, clockText = '';
/* ---------- brújula: el cielo sigue hacia donde apunta el teléfono ---------- */
const brujula = (() => {
  const RUMBOS = ['Norte', 'Noreste', 'Este', 'Sureste', 'Sur', 'Suroeste', 'Oeste', 'Noroeste'];
  let activa = false, visto = false, ultimo = 0, ajuste = 0, plano = false, h = null, espera, borra, pedido = 0;
  const decir = (texto, seg = 7) => { clearTimeout(borra); $('rumboMsg').textContent = texto; $('rumbo').hidden = !texto && !activa; if (texto && seg) borra = setTimeout(() => decir(''), seg * 1000); };
  // Hacia dónde mira la parte de atrás del teléfono. Acostado, cuenta el borde de arriba de la pantalla, como en una brújula de mano.
  const apunta = (alfa, beta, gama, giro) => {
    const [a, b, g, q] = [alfa, beta, gama, giro].map(x => x * D2R), cA = Math.cos(a), sA = Math.sin(a), cB = Math.cos(b), sB = Math.sin(b), cG = Math.cos(g), sG = Math.sin(g), cQ = Math.cos(q), sQ = Math.sin(q);
    const z = [cA * sG + sA * sB * cG, sA * sG - cA * sB * cG, cB * cG], x = [cA * cG - sA * sB * sG, sA * cG + cA * sB * sG], y = [-sA * cB, cA * cB];
    const e = -z[0] + (x[0] * sQ + y[0] * cQ) * z[2], n = -z[1] + (x[1] * sQ + y[1] * cQ) * z[2];
    return {az: (Math.atan2(e, n) / D2R + 360) % 360, alt: Math.asin(clamp(-z[2], -1, 1)) / D2R};
  };
  const lee = e => {
    if (!activa || e.alpha === null || e.beta === null) return;
    const ios = typeof e.webkitCompassHeading === 'number';
    if (ios) { // en iPhone «alpha» empieza en cualquier lado: se corrige con el rumbo, que solo es fiable con el teléfono casi plano
      if (e.webkitCompassAccuracy < 0) return;
      const casiPlano = Math.abs(e.beta) < 50 && Math.abs(e.gamma) < 35;
      if (casiPlano || !plano) ajuste = 360 - e.webkitCompassHeading - e.alpha;
      if (casiPlano && !plano) { plano = true; if (visto) decir('Listo. Ahora apunta el teléfono al cielo.'); }
    } else if (!e.absolute && e.type !== 'deviceorientationabsolute') return;
    const p = apunta(e.alpha + ajuste, e.beta, e.gamma, screen.orientation?.angle ?? window.orientation ?? 0), k = h ? 1 - Math.exp(-clamp(e.timeStamp - ultimo, 0, 500) / 130) : 1; ultimo = e.timeStamp;
    if (!h) h = p; else h = {az: (h.az + (((p.az - h.az + 540) % 360) - 180) * k + 360) % 360, alt: mix(h.alt, p.alt, k)};
    if (!visto) { visto = true; clearTimeout(espera); decir(ios && !plano ? 'Pon el teléfono plano un momento para orientarlo.' : S.live ? 'Apunta el teléfono al cielo.' : `Apunta el teléfono al cielo. Ves el de ${aLas(S.t).replace(/^a /, '')}, no el de ahora.`, ios && !plano ? 0 : 9); }
    S.view.az = h.az; S.view.alt = clamp(h.alt, -10, 90); touch();
  };
  const TIPOS = ['deviceorientationabsolute', 'deviceorientation'];
  const apagar = (motivo = '') => { pedido++; if (!activa) return; activa = false; for (const t of TIPOS) removeEventListener(t, lee); clearTimeout(espera); $('brujula').setAttribute('aria-pressed', false); decir(motivo); touch(); };
  const encender = async () => {
    const yo = ++pedido;
    try { // iPhone pide permiso, y solo lo acepta dentro del toque
      if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission && await DeviceOrientationEvent.requestPermission() !== 'granted') { decir('Sin permiso no puedo leer la brújula. Cierra la página, ábrela de nuevo y toca «Permitir».'); return; }
    } catch { decir('El navegador no permitió leer la brújula.'); return; }
    if (yo !== pedido) return;
    if (S.mode !== 'tour' && altOf(bodyV('Sun', Date.now()).v, rotAt(Date.now())).alt < -6) $('now').click(); // de noche, el cielo real de este momento
    anim = null; setRun(false); S.track = null; S.off = [0, 0]; S.view.fov = clamp(S.view.fov, 40, 90);
    activa = true; visto = plano = false; ajuste = 0; h = null; $('brujula').setAttribute('aria-pressed', true); decir('Buscando la brújula del teléfono.', 0);
    for (const t of TIPOS) addEventListener(t, lee);
    espera = setTimeout(() => apagar('Este dispositivo o navegador no ofrece brújula. Arrastra el cielo con el dedo.'), 3000); touch();
  };
  $('brujula').onclick = () => activa ? apagar() : encender();
  return {get activa() { return activa; }, apagar, pintar() {
    document.documentElement.classList.toggle('apuntando', activa && visto && S.mode === 'home'); // más cielo mientras apuntas
    $('rosa').setAttribute('transform', `rotate(${-S.view.az.toFixed(1)})`);
    $('rumboTxt').textContent = activa && visto ? `${RUMBOS[Math.round(S.view.az / 45) % 8]}, ${Math.round(S.view.az) % 360}°` : '';
  }};
})();
function fly(to, dur = 2600, tTo = S.t) { // to: {v or az/alt, fov}
  const rot = rotAt(tTo), goal = to.v ? altOf(typeof to.v === 'function' ? to.v(tTo) : to.v, rot) : {az: to.az, alt: to.alt};
  if (calm) dur = 0;
  brujula.apagar(); // un viaje a un astro manda sobre la brújula
  let dAz = ((goal.az - S.view.az + 540) % 360) - 180;
  anim = {a: {...S.view}, b: {az: S.view.az + dAz, alt: clamp(goal.alt, -10, 90), fov: to.fov ?? S.view.fov}, t0: performance.now(), dur, tA: S.t, tB: tTo, track: to.track || null, off: to.off || [0, 0], bump: Math.min(1, Math.hypot(dAz, goal.alt - S.view.alt) / 90)};
  S.track = null; touch();
}
function frame(now) {
  const dt = Math.min(100, now - last); last = now;
  if (anim) {
    const k = anim.dur ? clamp((now - anim.t0) / anim.dur, 0, 1) : 1, e = k * k * k * (k * (k * 6 - 15) + 10), {a, b} = anim;
    S.view = {az: (mix(a.az, b.az, e) + 360) % 360, alt: mix(a.alt, b.alt, e), fov: Math.exp(mix(Math.log(a.fov), Math.log(b.fov), e)) * (1 + (a.fov < 100 && b.fov < 100 ? .45 * anim.bump * Math.sin(Math.PI * e) : 0))};
    S.t = mix(anim.tA, anim.tB, e); dirty = true; if (k === 1) { S.track = anim.track; S.off = anim.off; anim = null; }
  } else if (S.run) { S.t += dt * 600; dirty = true; if (S.t > S.night.end) { S.t = S.night.end; setRun(false); } }
  else if (S.live && now - liveTick > 1000) { liveTick = now; S.t = Date.now(); dirty = true; }
  if (S.meteors && !calm) { while (S.meteors.list.length < 5) S.meteors.list.push(meteor(now)); S.meteors.list = S.meteors.list.filter(m => now < m.t0 + m.dur * 1.5); S.meteors.now = now; dirty = true; }
  if (dirty && sky.w > 0 && sky.h > 0) { dirty = false; render(); }
  requestAnimationFrame(frame);
}
const botones = () => { const o = $('sky').getBoundingClientRect(); return ['place', 'find', 'dome', 'look', 'plena', 'firma', 'zoom', 'rumbo'].map(id => $(id).getBoundingClientRect()).filter(r => r.width).map(r => [r.left - o.left, r.top - o.top, r.right - o.left, r.bottom - o.top]); };
function render() {
  compute(); const rot = rotAt(S.t);
  if (S.track) { const g = altOf(targetV(S.track), rot); S.view.az = g.az + S.off[0]; S.view.alt = clamp(g.alt + S.off[1], -10, 90); }
  sky.setView(S.view, rot);
  const sun = bodyBy.get('Sun'), moon = bodyBy.get('Moon'), sh = sky.hor(sun.v), mh = sky.hor(moon.v);
  sky.draw({bodies, sunAlt: Sky.altaz(sh).alt, sunHor: sh, moonHor: mh, sunV: sun.v, moonUp: smooth(-.02, .3, mh[2]) * moon.lit ** 1.5, dark: S.dark, opts: S.opts, focus: S.focus, tour: S.lit, meteors: S.meteors, stops: botones()});
  const c = clock(S.t), z = parts(S.t, 'UTC'), utc = `(${z.hour}:${z.minute} UTC)`; if (c + utc !== clockText) { clockText = c + utc; $('clock').innerHTML = `<b>${esc(c)}</b> <small>${utc}</small>`; $('t').setAttribute('aria-valuetext', `${c} ${utc}`); if (S.mode === 'object' && !anim) whereLine(); }
  $('t').value = (S.t - S.night.start) / (S.night.end - S.night.start) * 1440;
  $('dome').setAttribute('aria-pressed', S.view.fov > 130);
  brujula.pintar();
}
const meteor = now => ({t0: now + Math.random() * 7000, dur: 500 + Math.random() * 500, x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, z: Math.random() * 2 - 1, start: 6 + Math.random() * 30, len: 8 + Math.random() * 14, w: 1.5 + Math.random() * 1.5});

/* ---------- words ---------- */
const DIRS = ['al norte', 'al noreste', 'al este', 'al sureste', 'al sur', 'al suroeste', 'al oeste', 'al noroeste'], dirName = az => DIRS[Math.round(az / 45) % 8];
const FISTS = ['', 'un puño', 'dos puños', 'tres puños', 'cuatro puños', 'cinco puños', 'seis puños', 'siete puños'];
const height = alt => alt > 60 ? 'muy arriba' : alt < 6 ? 'casi pegado al horizonte' : `a ${FISTS[clamp(Math.round(alt / 10), 1, 7)]} sobre el horizonte`;
const whereIs = g => g.alt > 78 ? 'mira casi directo hacia arriba' : `mira ${dirName(g.az)}, ${height(g.alt)}`;
const aLas = t => (/^1:/.test(clock(t)) ? 'a la ' : 'a las ') + clock(t); // «a la 1:05», «a las 9:40»
const cap = s => s[0].toUpperCase() + s.slice(1);
const light = au => { const m = au * 8.3167; return m < 1.5 ? (m * 60).toFixed(1) + ' segundos' : m < 90 ? Math.round(m) + ' minutos' : (m / 60).toFixed(1) + ' horas'; };
const phaseName = t => { const p = A.MoonPhase(new Date(t)); return p < 8 || p > 352 ? 'luna nueva' : p < 82 ? 'luna creciente' : p <= 98 ? 'cuarto creciente' : p < 172 ? 'gibosa creciente' : p <= 188 ? 'luna llena' : p < 262 ? 'gibosa menguante' : p <= 278 ? 'cuarto menguante' : 'luna menguante'; };
const conOf = v => { const s = A.EquatorFromVector(new A.Vector(...v, A.MakeTime(new Date(S.t)))); const c = A.Constellation(s.ra, s.dec); return figBy.get(c.symbol) || c; };
const GREEK = {α: 'Alfa', β: 'Beta', γ: 'Gamma', δ: 'Delta', ε: 'Épsilon', ζ: 'Dseta', η: 'Eta', θ: 'Zeta', ι: 'Iota', κ: 'Kappa', λ: 'Lambda', μ: 'Mi', ν: 'Ni', ξ: 'Xi', ο: 'Ómicron', π: 'Pi', ρ: 'Ro', σ: 'Sigma', τ: 'Tau', υ: 'Ípsilon', φ: 'Fi', χ: 'Ji', ψ: 'Psi', ω: 'Omega'};
const formal = s => { const g = figBy.get(s.con)?.gen; return g && s.bayer ? `${GREEK[s.bayer[0]] ? GREEK[s.bayer[0]] + s.bayer.slice(1).replace(/^(\d)/, '-$1') : s.bayer} ${g}` : ''; };
for (const s of stars) s.label = s.name || formal(s) || 'HIP ' + s.id;
const heat = bv => { const t = 4600 * (1 / (.92 * bv + 1.7) + 1 / (.92 * bv + .62)); return Math.round(t / 100) * 100; };
const hue = bv => bv < 0 ? 'blanca azulada' : bv < .3 ? 'blanca' : bv < .6 ? 'blanca amarillenta' : bv < 1 ? 'amarilla' : bv < 1.45 ? 'naranja' : 'naranja rojiza';
const eq = v => { const r = Math.atan2(v[1], v[0]) * R2D; return [(r + 360) % 360, Math.asin(v[2]) * R2D]; };
function riseSet(o, from) { // next rise and set within a day
  let body = o.id; if (o.kind !== 'body') { const [ra, dec] = eq(o.v); A.DefineStar('Star1', ra / 15, dec, 1000); body = 'Star1'; }
  const f = d => ms(A.SearchRiseSet(body, obs, d, new Date(from), 1)); return {rise: f(1), set: f(-1)};
}

/* ---------- tour planner ---------- */
const resolve = a => Array.isArray(a) ? {v: vec(...a)} : typeof a === 'number' ? starBy.get(a) : deepBy.get(a);
const planetText = {
  Moon: () => { const b = bodyBy.get('Moon'), lit = Math.round(b.lit * 100), ph = A.MoonPhase(new Date(S.t)), full = Math.round((ms(A.SearchMoonPhase(180, new Date(S.t), 30)) - S.t) / DAY), name = phaseName(S.t);
    const when = name === 'luna llena' ? 'Está llena, con un día de margen' : ph < 180 ? (full <= 1 ? 'Falta un día para la luna llena' : `Faltan ${full} días para la luna llena`) : 'Ya pasó la luna llena y va menguando';
    const tip = lit > 88 ? 'Como el Sol le da casi de frente, hay pocas sombras: busca los rayos claros que salen del cráter Tycho. Tanta luz también oculta las estrellas más tenues.' : lit > 15 ? 'Mira la línea entre la luz y la sombra: ahí el Sol está bajo y las paredes de los cráteres proyectan sombras largas que se ven con cualquier binocular.' : 'Busca el brillo tenue en su parte oscura. Es la luz cenicienta: luz del Sol que rebota en nuestras nubes y océanos.';
    return `Está en fase de ${name}, iluminada al ${lit}%. ${when}. ${tip}`; },
  Mercury: () => `Mercurio nunca se aleja mucho del Sol, así que solo se asoma un rato en el crepúsculo. Necesitas un horizonte plano y despejado. Muchos aficionados pasan años sin verlo. Su luz tarda ${light(bodyBy.get('Mercury').dist)} en llegar.`,
  Venus: () => `Es lo más brillante del cielo después del Sol y la Luna, gracias a unas nubes blancas que reflejan casi toda la luz que reciben. Con un telescopio pequeño muestra fases como las de la Luna: ahora vemos iluminado el ${Math.round(bodyBy.get('Venus').lit * 100)}% de la cara que nos da.`,
  Mars: () => { const o = new Date(ms(A.SearchRelativeLongitude('Mars', 0, new Date(S.t)))); return `Esa luz anaranjada y quieta es Marte, teñido por polvo rico en hierro. Su luz salió hace ${light(bodyBy.get('Mars').dist)}. La Tierra lo alcanza cada 26 meses, más o menos; la próxima vez será en ${fmt({month: 'long', year: 'numeric'}).format(o)}, cuando mejor se verá.`; },
  Jupiter: () => `Brillante, color crema y quieto, mientras las estrellas titilan. La luz que ves salió de Júpiter hace ${light(bodyBy.get('Jupiter').dist)}. Unos binoculares comunes, bien firmes, muestran hasta cuatro de sus lunas; usa la vista de telescopio para ver cómo están en este momento.`,
  Saturn: () => { const k = Math.abs(bodyBy.get('Saturn').tilt); return `Un punto dorado pálido que no titila. Su luz tardó ${light(bodyBy.get('Saturn').dist)} en llegar. Cualquier telescopio pequeño muestra los anillos, ${k < 1.5 ? 'que ahora vemos casi de canto, como una línea fina' : `inclinados ${Math.round(k)}° hacia nosotros${k < 10 ? ', todavía bastante angostos' : k > 20 ? ', muy abiertos' : ''}`}.`; }
};
function plan() {
  const n = S.night, now = Date.now(), from = now > n.from && now < n.to - 45 * MIN ? now : n.from, step = 10 * MIN, grid = [];
  for (let t = from; t <= n.to + 1; t += step) grid.push({t, rot: rotAt(t), sun: sunAlt(t)});
  const early = sunAlt(from) < -13 ? from : Math.min(from + 45 * MIN, mix(from, n.to, .3));
  const find = (v, min, ok) => { let best = null; for (const g of grid) { if (!ok(g)) continue; const a = altOf(typeof v === 'function' ? v(g.t) : v, g.rot).alt; if (a >= min) return {t: g.t, alt: a}; if (!best || a > best.alt) best = {t: g.t, alt: a}; } return best; };
  const out = [], notes = {up: []};
  for (const id of ['Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn']) {
    const vOf = t => bodyV(id, t).v, lit = id === 'Moon' ? A.Illumination('Moon', new Date(from)).phase_fraction : 1;
    let f = find(vOf, id === 'Moon' ? 12 : 16, () => true); if (!f || f.alt < 5 || lit < .02) continue;
    if (id === 'Mercury' && A.Illumination('Mercury', new Date(f.t)).mag > 1.2) continue;
    if (id !== 'Moon') notes.up.push(BODY_NAMES[id]);
    out.push({id, name: BODY_NAMES[id], short: BODY_NAMES[id].replace('La ', ''), body: bodyBy.get(id), t: f.t, alt: f.alt, vOf, fov: 48, scope: true, planet: true, text: planetText[id], group: id});
  }
  const [, mo, da] = n.day.split('-').map(Number), doy = (m, d) => Date.UTC(2001, m - 1, d) / DAY;
  for (const w of SHOWERS) {
    let off = doy(w.month, w.day) - doy(mo, da); if (off > 180) off -= 365; if (off < -180) off += 365; if (Math.abs(off) > w.span) continue;
    const v = vec(w.ra, w.dec), f = find(v, 30, g => g.t >= early && g.sun < -11); if (!f || f.alt < 12) continue;
    const moonBad = altOf(bodyV('Moon', f.t).v, rotAt(f.t)).alt > 0 && A.Illumination('Moon', new Date(f.t)).phase_fraction > .5;
    notes.shower = w; out.push({id: 'shower', name: 'Lluvia de las ' + w.name, short: w.name, v, t: f.t, alt: f.alt, vOf: () => v, fov: 88, shower: true, planet: true, group: 'shower',
      text: () => `${off === 0 ? 'El máximo se espera esta noche' : off > 0 ? `El máximo es ${off === 1 ? 'mañana' : `en ${off} días`}` : `El máximo fue ${off === -1 ? 'anoche' : `hace ${-off} días`}`}, con un día de margen. Los meteoros son granitos que soltó ${w.parent} y parecen salir de este punto. En un cielo perfecto serían unos ${w.rate} por hora; espera ${moonBad ? 'muchos menos, porque la Luna brilla mucho' : 'menos en la práctica'}. Recuéstate y abarca todo el cielo que puedas.`});
  }
  const pool = [];
  for (const s of STOPS) {
    const aim = resolve(s.aim), c = s.centre ? vec(...s.centre) : aim.v; if (s.north && S.place.lat < 12) continue;
    const f = find(aim.v, s.north ? Math.min(20, S.place.lat - 2) : 28, g => g.t >= early && g.sun < -9 && altOf(c, g.rot).alt > (s.north ? 10 : 18));
    if (!f || f.alt < (s.north ? 10 : 22)) continue;
    const hops = (s.hop || []).map(resolve), rot = rotAt(f.t), hopOk = hops.every(h => altOf(h.v, rot).alt > 4);
    pool.push({...s, aim, v: c, vOf: () => c, t: f.t, alt: f.alt, group: s.near || s.id, hop: hopOk && hops.length ? hops : null, score: s.weight + f.alt / 45 - (f.t - early) / HOUR * .7});
  }
  pool.sort((a, b) => b.score - a.score);
  let picked = pool.slice(0, clamp(11 - out.length, 5, 9)); picked = picked.filter(p => !p.near || p.group === p.id || p.id !== 'm42' || picked.some(q => q.id === p.near));
  const all = [...out, ...picked].sort((a, b) => a.t - b.t), stops = [];
  // gather stops into a few clock settings, then sweep around the horizon at each one
  while (all.length) {
    const t0 = all[0].t, fits = t => all.every(x => x.t > t || altOf(x.vOf(t), rotAt(t)).alt > 9);
    const t = Math.max(t0, ...all.map(x => x.t).filter(t => t <= t0 + 50 * MIN && fits(t))), r = rotAt(t), use = all.filter(x => x.t <= t);
    for (const x of use) { all.splice(all.indexOf(x), 1); x.t = t; x.where = altOf(x.vOf(t), r); }
    const lead = new Map(); for (const x of use) { const L = use.find(y => y.id === x.group) || x; lead.set(x, L.where.az); }
    const start = stops.length ? stops.at(-1).where.az : bodyV(SUN, t) && altOf(bodyV(SUN, t).v, r).az - 20;
    use.sort((a, b) => ((lead.get(a) - start + 720) % 360) - ((lead.get(b) - start + 720) % 360) || STOPS.findIndex(x => x.id === a.id) - STOPS.findIndex(x => x.id === b.id)); stops.push(...use);
  }
  stops.unshift({id: 'start', name: 'Ubícate en el cielo', short: 'Ubícate', dome: true, t: Math.max(from, (stops[0]?.t ?? from)), text: () =>
    `Este es el cielo completo, como si estuvieras boca arriba con los pies hacia el ${S.place.lat < 0 ? 'norte' : 'sur'}: el borde es el horizonte y el centro queda justo encima de ti. Un puño con el brazo estirado cubre unos 10° de cielo, así que el recorrido mide en puños. Deja que tus ojos pasen veinte minutos a oscuras y verán mucho más.`});
  S.stops = stops; S.notes = notes;
}

/* ---------- panel ---------- */
// En teléfonos y tabletas el texto se esconde solo para dejar ver el cielo; abajo queda la barra de la hora.
const texto = (() => {
  const ESPERA = 2500, movil = matchMedia('(pointer:coarse),(max-width:600px)'), raiz = document.documentElement, p = $('panel');
  let abierto = true, fijo = false, mudo = false, titulo = '', reloj = 0;
  const pintar = () => {
    const m = movil.matches, go = p.querySelector('.acts .go'), ver = p.querySelector('#scope:not(.go)'); raiz.classList.toggle('movil', m); raiz.classList.toggle('sinTexto', m && !abierto); $('ficha').hidden = !m;
    $('verTexto').textContent = abierto ? 'Ocultar texto' : 'Ver texto'; $('verTexto').setAttribute('aria-expanded', abierto); $('verTexto').setAttribute('aria-label', abierto ? 'Ocultar texto' : `Ver texto: ${titulo}`);
    for (const [id, b] of [['fichaIr', go], ['fichaVer', ver]]) { $(id).hidden = !b; if (b) $(id).textContent = b.textContent; }
  };
  const cuenta = () => { clearTimeout(reloj); if (movil.matches && abierto && !fijo) reloj = setTimeout(() => $('app').inert ? cuenta() : ocultar(), ESPERA); };
  const ocultar = () => { clearTimeout(reloj); fijo = false; if (movil.matches && abierto) { abierto = false; pintar(); touch(); } };
  new MutationObserver(() => { // contenido nuevo
    const t = p.querySelector('h1,h2')?.textContent || '';
    if (mudo) { abierto = fijo = false; } else if (t !== titulo) { abierto = true; if (S.mode !== 'tour') fijo = false; } // quien abre el texto durante el recorrido lo conserva en cada parada
    mudo = false; titulo = t; pintar(); cuenta();
  }).observe(p, {childList: true});
  p.addEventListener('click', () => setTimeout(pintar)); // «Vista de telescopio» cambia de nombre al usarse
  p.addEventListener('pointerdown', e => { if (e.target.closest('button,label')) cuenta(); else { fijo = true; clearTimeout(reloj); } }); // si lo estás leyendo, no se va
  $('verTexto').onclick = () => { if (abierto) ocultar(); else { abierto = fijo = true; clearTimeout(reloj); pintar(); touch(); } };
  $('fichaIr').onclick = () => { p.querySelector('.acts .go')?.click(); setTimeout(pintar); }; $('fichaVer').onclick = () => { p.querySelector('#scope')?.click(); setTimeout(pintar); };
  movil.addEventListener('change', () => { abierto = true; fijo = false; pintar(); cuenta(); });
  return {cuenta, ocultar, cerrar() { mudo = movil.matches; home(); }};
})();
const longDay = () => fmt({weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'}, 'UTC').format(Date.parse(S.night.day));
const isTonight = () => S.night.day === tonight().day;
const andList = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' y ' + a.at(-1);
function clearLit() { S.lit = null; S.meteors = null; }
function home() {
  S.mode = 'home'; $('brand').hidden = false; S.tour = null; S.focus = null; clearLit(); quiet(); const n = S.night, u = S.notes.up, moon = S.stops.find(s => s.id === 'Moon');
  const sun = n.always === 'day' ? 'El Sol no se oculta, así que este es el cielo en su punto más bajo.' : n.always === 'night' ? 'El Sol no sale en todo el día.' : `El Sol se oculta ${aLas(n.sunset)}${n.dark ? ` y ya está totalmente oscuro ${aLas(n.dark)}` : '; no llega a oscurecer del todo'}.`.replace('m..', 'm.');
  const lit = Math.round(A.Illumination('Moon', new Date(n.mid)).phase_fraction * 100);
  const pl = u.length ? `Durante la noche se ${u.length > 1 ? 'ven' : 've'} ${andList(u)}` : 'No hay planetas brillantes bien ubicados';
  $('panel').innerHTML = `<div><h1>${isTonight() ? 'Esta noche en ' : 'El cielo en '}${esc(S.place.name)}</h1><p class="where">${esc(cap(longDay()))}</p>
  <p>${esc(sun)} ${esc(pl)}. La Luna está en fase de ${phaseName(n.mid)} (${lit}% iluminada)${moon ? '' : ' y no llega a verse bien'}.${S.notes.shower ? ` La lluvia de las ${esc(S.notes.shower.name)} está cerca de su máximo.` : ''}</p>
  <p class="more">${S.stops.length < 5 ? 'En esta fecha el cielo queda demasiado claro para un recorrido completo. Elige otra fecha u otro lugar arriba a la izquierda.' : 'Arrastra el cielo para mirar alrededor, o toca cualquier cosa para saber qué es.'}</p></div>
  <div class="acts"><button class="go" id="startTour">Empezar el recorrido</button><button id="lookNow">Explorar</button></div>`;
  $('startTour').onclick = () => goStop(0); $('lookNow').onclick = () => { fly({az: S.place.lat < 0 ? 0 : 180, alt: 32, fov: 85}); $('over').focus(); }; touch();
}
let voiceOn = false, auto = false, autoTimer = 0;
const synth = window.speechSynthesis;
function quiet() { clearTimeout(autoTimer); try { synth?.cancel(); } catch {} }
function narrate(text) {
  quiet(); const i = S.tour, next = () => { if (auto && S.mode === 'tour' && S.tour === i) i < S.stops.length - 1 ? goStop(i + 1) : home(); };
  const read = 5000 + text.length * 62;
  if (voiceOn && synth) {
    const u = new SpeechSynthesisUtterance(text); u.lang = 'es-MX'; const v = synth.getVoices().find(v => /^es[-_](GT|MX|US|419)/i.test(v.lang)) || synth.getVoices().find(v => /^es/i.test(v.lang)); if (v) { u.voice = v; u.lang = v.lang; }; u.rate = .95; let began = false;
    u.onstart = () => { began = true; clearTimeout(autoTimer); }; u.onend = () => { if (began && auto) autoTimer = setTimeout(next, 1800); };
    try { synth.speak(u); } catch {}
  }
  if (auto) autoTimer = setTimeout(next, read);
}
function goStop(i) {
  const s = S.stops[i]; S.mode = 'tour'; $('brand').hidden = true; S.tour = i; S.live = false; setRun(false); clearLit(); closePops(); S.focus = null;
  const later = i && s.t - S.stops[i - 1].t > 5 * MIN, aim = s.body || s.aim;
  if (s.dome) fly({az: S.place.lat < 0 ? 0 : 180, alt: 90, fov: 200}, 2600, s.t);
  else {
    if (aim?.kind || aim?.id) S.focus = aim; else S.focus = null;
    S.lit = {figures: s.figures || [], hop: s.hop?.map(h => h.v), hopIds: s.hop?.map(h => h.id)};
    if (s.shower) S.meteors = {v: s.v, list: calm ? Array.from({length: 7}, () => meteor(0)) : [], now: calm ? null : performance.now()};
    // keep a strip of landscape in view for low targets, so you can see where to look
    const g = altOf(s.vOf(s.t), rotAt(s.t)), narrow = sky.w < 560, fov = s.fov * (narrow ? 1.15 : 1);
    fly({az: g.az, alt: g.alt < 45 && s.fov > 30 ? Math.max(g.alt - 6, 12) : g.alt, fov}, later ? 4200 : 3000, s.t);
  }
  const keep = S.t; S.t = s.t; compute(); const text = s.text({place: S.place}); S.t = keep;
  const where = s.dome ? `${cap(aLas(s.t))}, de cara al ${S.place.lat < 0 ? 'norte' : 'sur'}` : `${later ? 'Adelantamos el reloj: ' + aLas(s.t) : cap(aLas(s.t))}, ${whereIs(altOf(s.vOf(s.t), rotAt(s.t)))}`;
  $('panel').innerHTML = `<div><h2 tabindex="-1">${esc(s.name)}</h2><p class="where">${esc(where)}</p><p>${esc(text)}</p></div>
  <div class="acts"><button id="prev" ${i ? '' : 'disabled'}>Atrás</button><button class="go" id="next">${i < S.stops.length - 1 ? 'Siguiente' : 'Terminar'}</button>${s.scope ? '<button id="scope">Vista de telescopio</button>' : ''}<button class="bare" id="quit">Dejar el recorrido</button>
  <label><input type="checkbox" id="auto" ${auto ? 'checked' : ''}>Avance automático</label>${synth ? `<label><input type="checkbox" id="voice" ${voiceOn ? 'checked' : ''}>Leer en voz alta</label>` : ''}</div>
  <div id="steps" role="group" aria-label="Paradas del recorrido">${S.stops.map((x, k) => `<button ${k === i ? 'aria-current="step"' : k < i ? 'class="done"' : ''} data-k="${k}">${esc(x.short || x.name)}</button>`).join('')}</div>`;
  $('panel').scrollTop = 0;
  const say = `${s.name}. ${where}. ${text}`;
  $('prev').onclick = () => goStop(i - 1); $('next').onclick = () => i < S.stops.length - 1 ? goStop(i + 1) : home(); $('quit').onclick = home;
  $('auto').onchange = e => { auto = e.target.checked; narrate(say); }; if (synth) $('voice').onchange = e => { voiceOn = e.target.checked; narrate(say); };
  if (s.scope) scopeButton(aim, s.fov);
  $('steps').onclick = e => { const b = e.target.closest('button'); if (b) goStop(+b.dataset.k); };
  const cur = $('steps').querySelector('[aria-current]'); $('steps').scrollLeft = cur.offsetLeft - $('steps').offsetLeft - 40;
  if (voiceOn || auto) narrate(say); else quiet();
}
const scopeFov = (o, near) => o.kind === 'body' ? clamp(o.radius * 2 * R2D * (near ? {Saturn: 2.6, Moon: .5}[o.id] || 1.35 : {Jupiter: 17, Saturn: 5, Moon: 1.15}[o.id] || 3), .0005, 4) : clamp(o.size * 1.6, .1, 12);
function scopeButton(o, wide) { // naked eye -> telescope -> closer -> back
  const b = $('scope'), steps = o.kind === 'body' ? ['Vista de telescopio', 'Acercar más', 'A simple vista'] : ['Vista de telescopio', 'A simple vista']; let at = 0;
  if (o.kind === 'body') sky.scope.load(o.id);
  b.onclick = () => {
    at = (at + 1) % steps.length; b.textContent = steps[at]; compute();
    let off = [0, 0]; const v0 = targetV(o);
    if (o.id === 'Moon' && at === 2) { // aim just on the sunlit side of the line between light and dark, where relief shows best
      const s = bodyBy.get('Sun').v, side = unit(add(s, v0, -dot(s, v0))), g = altOf(v0, rotAt(S.t)), h = altOf(unit(add(v0, side, o.radius * clamp(1.3 - 2 * o.lit, -.5, .7))), rotAt(S.t)); off = [((h.az - g.az + 540) % 360) - 180, h.alt - g.alt];
    }
    const v1 = altOf(v0, rotAt(S.t)); fly({az: v1.az + off[0], alt: v1.alt + off[1], off, fov: at ? scopeFov(o, at === 2) : Math.max(wide, 40), track: at ? o : null}, 2200);
  };
}
function whereLine() {
  const o = S.focus, el = $('oWhere'); if (!o || !el) return; const g = altOf(targetV(o), rotAt(S.t));
  el.textContent = `${cap(aLas(S.t))}, ${g.alt < 0 ? 'está bajo el horizonte' : whereIs(g)}`;
}
function select(o, go) {
  quiet(); S.mode = 'object'; $('brand').hidden = true; S.tour = null; clearLit(); S.focus = o; compute();
  const v = targetV(o), g = altOf(v, rotAt(S.t)), rs = riseSet(o, S.t); let what = '', more = [];
  if (o.kind === 'body') {
    const c = conOf(o.v);
    what = o.id === 'Sun' ? 'Nuestra propia estrella. Nunca la mires directamente, y menos con binoculares o telescopio.' : o.id === 'Moon' ? planetText.Moon() : planetText[o.id]?.() || (o.id === 'Uranus' ? 'Un gigante helado que gira acostado. En un cielo perfecto está al límite de lo que ve el ojo; con binoculares es un punto tenue azul verdoso.' : 'El planeta más lejano. Nunca se ve a simple vista; necesitas binoculares o telescopio.');
    if (o.id !== 'Sun') more.push(`En ${c.name}`); more.push(o.id === 'Moon' ? `${Math.round(o.dist * KM).toLocaleString(LANG)} km de distancia` : `${Math.round(o.dist * KM / 1e6).toLocaleString(LANG)} millones de km de distancia`); if (o.id !== 'Sun' && o.id !== 'Moon') more.push(`magnitud ${o.mag.toFixed(1)}`);
  } else if (o.kind === 'deep') { what = o.about + '. ' + (o.mag < 4.5 ? 'Se ve a simple vista desde un lugar oscuro.' : o.mag < 7.5 ? 'Se alcanza con binoculares comunes.' : 'Para verla necesitas telescopio.'); more.push(o.id, `magnitud ${o.mag}`, `en ${conOf(o.v).name}`); }
  else if (o.kind === 'figure') { const b = stars.find(s => s.con === o.id); what = `Una de las 88 constelaciones${o.la === o.name ? '' : `; su nombre oficial, en latín, es ${o.la}`}. ${b ? `Su estrella más brillante es ${b.label}.` : ''}`; }
  else { const f = formal(o), T = heat(o.bv); what = `Una estrella ${hue(o.bv)}, con unos ${T.toLocaleString(LANG)} K en la superficie.`; if (o.name && f) more.push(f); more.push(`en ${figBy.get(o.con)?.name || conOf(o.v).name}`, `magnitud ${o.mag.toFixed(1)}`); }
  const times = rs.rise && rs.set ? (g.alt > 0 ? `se oculta ${aLas(rs.set)}` : `sale ${aLas(rs.rise)}`) : g.alt > 0 ? 'desde aquí nunca se oculta' : 'desde aquí nunca sale'; more.push(times);
  const canRise = g.alt < 8 && rs.rise, scope = o.kind === 'deep' || o.kind === 'body' && o.id !== 'Sun';
  $('panel').innerHTML = `<div><h2>${esc(o.name || o.label)}</h2><p class="where" id="oWhere"></p><p>${esc(what)}</p><p class="more">${esc(cap(more.join(', ')).replace(/\.$/, ''))}.</p></div>
  <div class="acts">${canRise ? '<button class="go" id="risen">Verlo cuando salga</button>' : scope && g.alt > 5 ? '<button class="go" id="scope">Vista de telescopio</button>' : ''}${g.alt > 0 ? '<button id="centre">Centrar</button>' : ''}${!o.kind && figBy.has(o.con) ? '<button id="fig">Ver constelación</button>' : ''}<button class="bare" id="shut">Cerrar</button></div>`;
  whereLine(); const aim = {v: t => o.kind === 'body' ? bodyV(o.id, t).v : o.v};
  if ($('scope')) scopeButton(o, 45);
  if ($('risen')) $('risen').onclick = () => {
    let t = rs.rise, v2 = x => altOf(aim.v(x), rotAt(x)).alt; for (let k = 0; k < 24 && v2(t) < 15; k++) { if (v2(t + 10 * MIN) < v2(t)) break; t += 10 * MIN; }
    S.live = false; if (t > S.night.end || t < S.night.start) { const d = dayOf(t - 12 * HOUR + (+parts(t, S.place.tz).hour >= 12 ? 12 * HOUR : 0), S.place.tz); S.night = nightOf(d); plan(); band(); }
    fly({...aim, fov: 60}, 3600, t); const wait = () => anim ? setTimeout(wait, 100) : S.focus === o && select(o); wait();
  };
  if ($('centre')) $('centre').onclick = () => fly({...aim, fov: Math.min(S.view.fov, o.kind === 'figure' ? 50 : 30), track: o});
  if ($('fig')) $('fig').onclick = () => { const f = figBy.get(o.con); select(f, true); };
  $('shut').onclick = texto.cerrar;
  if (go && g.alt > 0) fly({...aim, fov: o.kind === 'figure' ? 50 : Math.min(60, S.view.fov)}); touch();
}

/* ---------- time strip ---------- */
const ICON = {play: '<svg width="16" height="18" viewBox="0 0 16 18"><path d="M2 1l13 8-13 8z" fill="currentColor"/></svg>', stop: '<svg width="16" height="18" viewBox="0 0 16 18"><path d="M2 1h4v16H2zM10 1h4v16h-4z" fill="currentColor"/></svg>'};
function setRun(on) { S.run = on; if (on) S.live = false; $('play').innerHTML = on ? ICON.stop : ICON.play; $('play').setAttribute('aria-label', on ? 'Pausar' : 'Correr el tiempo'); $('play').title = on ? 'Pausar' : 'Correr el tiempo'; }
function band() {
  const n = S.night, span = n.end - n.start, stops = [];
  for (let i = 0; i <= 48; i++) { const a = sunAlt(n.start + span * i / 48), T = [[-18, 12, 42, 52], [-12, 22, 68, 80], [-7, 74, 104, 112], [-3, 196, 122, 104], [0, 255, 172, 134], [6, 96, 142, 156]]; let k = 0; while (k < T.length - 2 && a > T[k + 1][0]) k++; const f = clamp((a - T[k][0]) / (T[k + 1][0] - T[k][0]), 0, 1); stops.push(`rgb(${[1, 2, 3].map(j => Math.round(mix(T[k][j], T[k + 1][j], f)))}) ${(i / 48 * 100).toFixed(1)}%`); }
  $('band').style.background = `linear-gradient(90deg,${stops})`; if (S.opts.red) $('band').style.background = 'var(--line)';
  const w = $('night').clientWidth || 600, hrs = span / HOUR, every = [1, 2, 3, 4, 6].find(e => hrs / e * 72 < w) || 6, out = [];
  for (let t = Math.ceil(n.start / HOUR) * HOUR; t < n.end; t += HOUR) { const p = parts(t, S.place.tz), x = (t - n.start) / span * 100; if (+p.hour % every || x / 100 * w < 64 || (1 - x / 100) * w < 64) continue; out.push(`<span style="left:${x.toFixed(2)}%">${esc(fmt({hour: 'numeric'}).format(t - +p.minute * MIN))}</span>`); }
  const h = t => esc(fmt({hour: 'numeric'}).format(t)); out.unshift(`<span class="ini">${h(n.start)}</span>`); out.push(`<span class="fin">${h(n.end)}</span>`);
  $('hours').innerHTML = out.join('');
}
$('t').oninput = e => { anim = null; S.live = false; setRun(false); S.t = S.night.start + e.target.value / 1440 * (S.night.end - S.night.start); if (S.mode === 'tour') quiet(); touch(); };
$('play').onclick = () => { anim = null; if (!S.run && S.t >= S.night.end - MIN) S.t = S.night.start; setRun(!S.run); };
$('now').onclick = () => { anim = null; setRun(false); S.live = true; S.t = Date.now(); const n = tonight(); if (n.day !== S.night.day) { S.night = n; plan(); } if (S.t < n.start) { const s = S.t - parts(S.t, S.place.tz).minute * MIN; S.night = {...n, start: s, end: s + DAY}; } else S.night = n; /* por la mañana, las 24 horas empiezan en la hora actual y llegan hasta esta noche */ band(); placeLabel(); if (S.mode !== 'object') home(); touch(); };

/* ---------- place and date ---------- */
function placeLabel() { $('place').textContent = `${S.place.name.replace('Ciudad de ', '')}, ${fmt({day: 'numeric', month: 'short'}, 'UTC').format(Date.parse(S.night.day))}`; $('lat').value = S.place.lat; $('lon').value = S.place.lon; $('date').value = S.night.day; }
function setPlace(p, day) {
  S.place = p; obs = new A.Observer(p.lat, p.lon, 0); slowAt = 0; for (const b of bodies) b.mag = undefined;
  S.night = day ? nightOf(day) : tonight(); plan(); const now = Date.now(); anim = null; setRun(false);
  S.live = !day && now > S.night.from && now < S.night.to; S.t = S.live ? now : S.stops[0].t;
  S.view = opening(); band(); placeLabel(); home();
}
function opening() { // face the most interesting early stop
  const s = S.stops.find(x => x.id === 'orion' || x.id === 'triangle' || x.id === 'crux' || x.id === 'scorpius') || S.stops[1]; if (!s) return {az: 180, alt: 28, fov: 85};
  const g = altOf(s.vOf(S.t), rotAt(S.t)); return {az: g.alt > 0 ? g.az : S.place.lat < 0 ? 0 : 180, alt: clamp(g.alt * .7, 24, 38), fov: 88};
}
const choosePlace = p => { S.byDefault = false; store.set('place', p); setPlace(p, isTonight() ? null : S.night.day); };
function cityList() {
  const q = fold($('city').value), hit = CITIES.filter(c => fold(c.name).includes(q)).slice(0, q ? 30 : 100);
  $('cities').innerHTML = hit.map(c => `<button data-c="${CITIES.indexOf(c)}">${esc(c.name)}</button>`).join('') || '<p>No está en la lista. Escribe abajo su latitud y longitud.</p>';
}
const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ø/g, 'o').toLowerCase().trim();
$('city').oninput = cityList; $('cities').onclick = e => { const b = e.target.closest('button'); if (b) { choosePlace(CITIES[b.dataset.c]); closePops(); } };
$('city').onkeydown = e => { if (e.key === 'Enter') $('cities').querySelector('button')?.click(); };
const custom = () => { const lat = parseFloat($('lat').value), lon = parseFloat($('lon').value); if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) { $('pNote').textContent = 'La latitud va de −90 a 90 y la longitud de −180 a 180.'; return; }
  const h = Math.round(lon / 15), tz = h ? `Etc/GMT${h > 0 ? '-' : '+'}${Math.abs(h)}` : 'Etc/GMT'; $('pNote').textContent = 'Con coordenadas propias, la hora usa el huso entero más cercano y no toma en cuenta el horario de verano.';
  choosePlace({name: `${Math.abs(lat).toFixed(1)}° ${lat < 0 ? 'S' : 'N'}, ${Math.abs(lon).toFixed(1)}° ${lon < 0 ? 'O' : 'E'}`, lat: clamp(lat, -89.9, 89.9), lon, tz}); };
$('lat').onchange = $('lon').onchange = custom;
$('date').onchange = e => { if (/^\d{4}-\d\d-\d\d$/.test(e.target.value) && e.target.checkValidity()) { const d = e.target.value; setPlace(S.place, d === tonight().day ? null : d); } };

/* ---------- find ---------- */
const catalog = [...bodies.map(o => ({o, n: o.name.replace(/^(La|El) /, ''), alt: o.id, k: o.id === 'Sun' ? 'estrella' : o.id === 'Moon' ? 'satélite' : 'planeta'})), ...figures.map(o => ({o, n: o.name, k: 'constelación', alt: o.la})), ...DEEP.map(o => ({o, n: o.name, k: o.id, alt: o.id})), ...stars.filter(s => s.name).map(o => ({o, n: o.name, k: 'estrella', alt: `${o.intl} ${formal(o)}`}))].map(x => ({...x, f: fold(x.n), g: fold(x.alt || '')}));
function findList() {
  const q = fold($('q').value), rot = rotAt(S.t);
  const hit = q ? catalog.filter(x => x.f.includes(q) || x.g.replace(' ', '').includes(q.replace(' ', ''))).sort((a, b) => b.f.startsWith(q) - a.f.startsWith(q)).slice(0, 12) : catalog.slice(0, 8).concat(catalog.filter(x => ['Orión', 'Pléyades', 'Sirio', 'Galaxia de Andrómeda'].includes(x.n)));
  $('hits').innerHTML = hit.map(x => `<button data-i="${catalog.indexOf(x)}"><span>${esc(x.n)}</span><small>${esc(x.k)}${altOf(targetV(x.o), rot).alt > 0 ? '' : ', no visible'}</small></button>`).join('') || '<p>No hay nada con ese nombre. Prueba con un planeta, una constelación o una estrella conocida.</p>';
}
$('q').oninput = findList; $('hits').onclick = e => { const b = e.target.closest('button'); if (b) { closePops(); select(catalog[b.dataset.i].o, true); } };
$('q').onkeydown = e => { if (e.key === 'Enter') $('hits').querySelector('button')?.click(); };

/* ---------- popovers, display, camera controls ---------- */
const POPS = [['place', 'pPlace', () => { $('city').value = ''; cityList(); }], ['find', 'pFind', () => { $('q').value = ''; findList(); $('q').focus(); }], ['look', 'pLook', () => {}]];
function closePops(focus) { for (const [b, p] of POPS) { if (focus && !$(p).hidden) $(b).focus(); $(p).hidden = true; $(b).setAttribute('aria-expanded', false); } }
for (const [b, p, open] of POPS) $(b).onclick = () => { const show = $(p).hidden; closePops(); if (show) { $(p).hidden = false; $(b).setAttribute('aria-expanded', true); open(); } };
addEventListener('keydown', e => { if (e.key === 'Escape') closePops(true); });
const applyRed = () => document.documentElement.classList.toggle('red', S.opts.red);
for (const [id, k] of [['oLines', 'lines'], ['oNames', 'names'], ['oDeep', 'deep'], ['oPath', 'path'], ['oGrid', 'grid'], ['oRed', 'red']]) { $(id).checked = S.opts[k]; $(id).onchange = e => { S.opts[k] = e.target.checked; store.set('opts', S.opts); applyRed(); if (k === 'red') band(); touch(); }; }
$('dark').value = S.dark; $('dark').onchange = e => { S.dark = e.target.value; store.set('dark', S.dark); touch(); }; applyRed();
const zoomBy = (k, x, y) => { // keep the point under the pointer still
  const near = x !== undefined && S.view.fov < 130 && !S.track, a = near && Sky.altaz(sky.unproject(x, y)); anim = null; S.view.fov = clamp(S.view.fov * k, .0005, 220);
  if (near) { sky.setView(S.view, sky.rot); const b = Sky.altaz(sky.unproject(x, y)); if (Math.max(Math.abs(a.alt), Math.abs(b.alt)) < 80) { S.view.az = (S.view.az + ((a.az - b.az + 540) % 360) - 180 + 360) % 360; S.view.alt = clamp(S.view.alt + a.alt - b.alt, -10, 90); } } touch(); };
$('zin').onclick = () => brujula.activa ? zoomBy(1 / 1.8) : fly({...S.view, fov: clamp(S.view.fov / 1.8, .0005, 220), track: S.track, off: S.off}, 350); $('zout').onclick = () => brujula.activa ? zoomBy(1.8) : fly({...S.view, fov: clamp(S.view.fov * 1.8, .0005, 200), track: S.track, off: S.off}, 350);
$('dome').onclick = () => S.view.fov > 130 ? fly({az: S.view.az, alt: 32, fov: 85}, 1800) : fly({az: S.place.lat < 0 ? 0 : 180, alt: 90, fov: 200}, 1800);
const pan = (dx, dy) => { anim = null; texto.ocultar(); brujula.apagar(); const k = R2D / sky.scale; if (S.track && S.view.fov < 3) { S.off = [S.off[0] - dx * k / Math.max(.05, Math.cos(S.view.alt * D2R)), S.off[1] + dy * k]; touch(); return; } S.track = null; S.view.az = (S.view.az - dx * k / Math.max(.2, Math.cos(S.view.alt * D2R)) + 360) % 360; S.view.alt = clamp(S.view.alt + dy * k, -10, 90); touch(); };
const over = $('over'), ptr = new Map(); let moved = 0, pinch = 0;
over.onpointerdown = e => { closePops(); try { over.setPointerCapture(e.pointerId); } catch {} ptr.set(e.pointerId, [e.offsetX, e.offsetY]); if (ptr.size === 1) moved = 0; else { moved = 99; pinch = 0; } over.classList.add('drag'); };
over.onpointermove = e => {
  const p = ptr.get(e.pointerId); if (!p) return; const dx = e.offsetX - p[0], dy = e.offsetY - p[1];
  if (ptr.size === 1) { moved += Math.hypot(dx, dy); if (moved > 5) pan(dx, dy); }
  ptr.set(e.pointerId, [e.offsetX, e.offsetY]);
  if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch && d) zoomBy(pinch / d, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinch = d; }
};
const lift = e => { if (!ptr.delete(e.pointerId)) return; if (!ptr.size) over.classList.remove('drag'); if (e.type === 'pointerup' && moved <= 5) { const o = sky.pick(e.offsetX, e.offsetY); if (o) select(o); else if (S.mode === 'object') texto.cerrar(); else texto.ocultar(); } };
over.onpointerup = lift; over.onpointercancel = lift;
over.addEventListener('wheel', e => { e.preventDefault(); zoomBy(Math.exp(clamp(e.deltaY * (e.deltaMode ? 20 : 1), -120, 120) * .0022), e.offsetX, e.offsetY); }, {passive: false});
over.onkeydown = e => { const k = {ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60]}[e.key]; if (k) { pan(...k); e.preventDefault(); } else if (e.key === '+' || e.key === '=') zoomBy(.8); else if (e.key === '-') zoomBy(1.25); else if (e.key === 'Enter') { const near = sky.hot.map(h => [Math.hypot(h.p[0] - sky.w / 2, h.p[1] - sky.h / 2) + h.rank * 6, h.o]).sort((a, b) => a[0] - b[0])[0]; if (near) select(near[1]); } };
new ResizeObserver(() => S.night && band()).observe($('night'));

/* ---------- go ---------- */
const boot = d => {
  setPlace(d?.place?.tz ? d.place : S.place, d?.day || null);
  if (d?.stop && S.stops[d.stop]) goStop(d.stop); else if (d?.view) { S.view = d.view; S.t = d.t; }
  requestAnimationFrame(frame);
  requestAnimationFrame(() => dispatchEvent(new Event('cosmopanda:listo'))); // ya se dibujó el primer cielo
};
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({place: S.place, day: isTonight() ? null : S.night.day, stop: S.tour, view: S.view, t: S.t}));
hot?.ready ? hot.ready(boot) : boot(hot?.data);
{ // pantalla completa; donde el navegador no la ofrece (iPhone), el botón no aparece
  const raiz = document.documentElement, pide = raiz.requestFullscreen || raiz.webkitRequestFullscreen, sale = document.exitFullscreen || document.webkitExitFullscreen, en = () => !!(document.fullscreenElement || document.webkitFullscreenElement), b = $('plena');
  b.hidden = !pide || !(document.fullscreenEnabled || document.webkitFullscreenEnabled);
  const ver = () => { const n = en() ? 'Minimizar: salir de pantalla completa' : 'Maximizar a pantalla completa'; raiz.classList.toggle('plena', en()); b.setAttribute('aria-label', n); b.title = n; touch(); };
  b.onclick = async () => { try { await (en() ? sale.call(document) : pide.call(raiz, {navigationUI: 'hide'})); } catch (e) { console.warn('Pantalla completa:', e); } };
  for (const t of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(t, ver);
}
setTimeout(() => sky.scope.load('Moon'), 300);
const entrar = () => { texto.cuenta(); if (calm || S.mode !== 'home') return; const v = {...S.view}; S.view = {...v, alt: Math.min(80, v.alt + 22), fov: Math.min(120, v.fov * 1.3)}; fly(v, 2200); }; // el cielo baja hasta el horizonte
const pausar = () => { brujula.apagar(); quiet(); setRun(false); }; // al volver a la bienvenida: calla la voz, el avance automático y el reloj rápido
window.planetarium = {S, entrar, pausar, bodyBy, sky, goStop, setPlace, select, catalog, CITIES};
})().catch(e => dispatchEvent(new CustomEvent('cosmopanda:error', {detail: e})));
