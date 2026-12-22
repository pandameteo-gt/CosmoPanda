// Bienvenida: carga el planetario en segundo plano, muestra el avance real y da paso al visor.
{
const V = new URL(document.currentScript.src).search; // la versión de index.html: evita mezclar archivos nuevos con otros guardados por el navegador
const $ = id => document.getElementById(id), raiz = document.documentElement;
const CLAVE = 'cosmopanda.dentro', calma = matchMedia('(prefers-reduced-motion: reduce)').matches;
const recordar = () => { try { sessionStorage.setItem(CLAVE, '1'); } catch {} };

// Lo que el visor necesita antes de arrancar. «peso» son KB sin comprimir: solo reparte el ancho de la barra.
const PIEZAS = [
  {url: 'stars.json', parte: 'estrellas', peso: 236, datos: true},
  {url: 'constellations.json', parte: 'constelaciones', peso: 26, datos: true},
  ...[['milkyway.js', 18], ['astronomy.browser.min.js', 116], ['content.js', 21], ['telescope.js', 12], ['render.js', 30]].map(([url, peso]) => ({url, peso, parte: 'astronomia'}))
];
const VISOR = {url: 'app.js', parte: 'visor', peso: 60}; // arranca al final, cuando todo lo demás ya está
const PARTES = {estrellas: 'Estrellas', constelaciones: 'Constelaciones', astronomia: 'Componentes astronómicos', visor: 'Visor'};
const todas = [...PIEZAS, VISOR]; for (const p of todas) p.hecho = 0;
const datos = window.cosmoPandaDatos = {}; // app.js toma de aquí los catálogos ya descargados
let listo = false, visorCorrio = false;

function pintar() {
  const total = todas.reduce((s, p) => s + p.peso, 0), pct = Math.floor(todas.reduce((s, p) => s + p.peso * p.hecho, 0) / total * 100);
  $('avance').firstElementChild.style.width = pct + '%'; $('avance').setAttribute('aria-valuenow', pct);
  for (const [k, nombre] of Object.entries(PARTES)) {
    const ps = todas.filter(p => p.parte === k), n = Math.floor(ps.reduce((s, p) => s + p.peso * p.hecho, 0) / ps.reduce((s, p) => s + p.peso, 0) * 100), li = $('parte-' + k), falla = ps.some(p => p.falla);
    li.textContent = `${nombre}: ${falla ? 'no cargó' : n === 100 ? 'listo' : n + '%'}`; li.toggleAttribute('data-listo', n === 100); li.toggleAttribute('data-falla', falla);
  }
}
async function bajarDatos(p) { // cuenta los bytes que van llegando
  const r = await fetch(p.url, p.falla ? {cache: 'reload'} : {}); if (!r.ok) throw Error(`${p.url}: ${r.status}`);
  const lector = r.body?.getReader(); let texto;
  if (lector) {
    const deco = new TextDecoder(); let bytes = 0; texto = '';
    for (;;) { const {done, value} = await lector.read(); if (done) break; bytes += value.length; texto += deco.decode(value, {stream: true}); p.hecho = Math.min(.98, bytes / 1024 / p.peso); pintar(); }
    texto += deco.decode();
  } else texto = await r.text();
  datos[p.url] = JSON.parse(texto);
}
const bajarScript = p => new Promise((ok, mal) => {
  const s = document.createElement('script'); s.src = p.falla ? `${p.url}?r=${Date.now()}` : p.url + V; s.async = false;
  s.onload = ok; s.onerror = () => { s.remove(); mal(Error(p.url)); }; document.body.append(s);
});
async function traer(p) {
  if (p.hecho === 1) return;
  try { await (p.datos ? bajarDatos(p) : bajarScript(p)); p.falla = false; p.hecho = 1; } catch (e) { p.falla = true; p.hecho = 0; throw e; } finally { pintar(); }
}
async function cargar() {
  $('reintentar').hidden = true; $('continuar').hidden = false; $('estado').textContent = 'Preparando el cielo de esta noche.';
  try {
    const r = await Promise.allSettled(PIEZAS.map(traer)), mal = r.find(x => x.status === 'rejected'); if (mal) throw mal.reason;
    $('estado').textContent = 'Calculando el cielo y encendiendo el visor.';
    const dibujado = new Promise((ok, no) => { addEventListener('cosmopanda:listo', ok, {once: true}); addEventListener('cosmopanda:error', e => no(e.detail), {once: true}); });
    dibujado.catch(() => {});
    VISOR.hecho = 0; await bajarScript(VISOR).catch(e => { VISOR.falla = true; throw e; }); visorCorrio = true; VISOR.falla = false; VISOR.hecho = .5; pintar();
    await dibujado; VISOR.hecho = 1; listo = true; pintar(); $('estado').textContent = 'Todo listo. El planetario te espera.'; $('continuar').disabled = false;
    if (raiz.classList.contains('dentro')) abrirVisor();
  } catch (e) {
    console.error('CosmoPanda:', e); if (visorCorrio) VISOR.falla = true; pintar();
    $('bienvenida').classList.add('error'); ponerImagen(); $('app').inert = true; // también si se había saltado la bienvenida
    $('estado').textContent = navigator.onLine === false ? 'No hay conexión a internet. Revísala y vuelve a intentarlo.' : 'Una parte del planetario no cargó. Revisa tu conexión y vuelve a intentarlo.';
    $('continuar').hidden = true; $('reintentar').hidden = false;
  }
}
function abrirVisor() { $('app').inert = false; $('bienvenida').hidden = true; }
$('reintentar').onclick = () => visorCorrio ? location.reload() : cargar(); // un visor a medio arrancar necesita empezar de cero
$('continuar').onclick = () => {
  if (!listo) return; recordar(); $('app').inert = false; const b = $('bienvenida');
  window.planetarium?.entrar?.(); $('over').focus({preventScroll: true});
  if (calma) { abrirVisor(); return; }
  b.classList.add('sale'); const fin = () => { if (b.classList.contains('sale')) b.hidden = true; }; b.addEventListener('transitionend', e => e.target === b && fin()); setTimeout(fin, 1200);
};

$('volverInicio').onclick = $('brand').onclick = () => { // el visor queda como estaba, detrás de la bienvenida
  try { sessionStorage.removeItem(CLAVE); } catch {}
  window.planetarium?.pausar?.(); ponerImagen(); raiz.classList.remove('dentro'); const b = $('bienvenida'); b.hidden = false; b.classList.remove('sale'); $('app').inert = true; $('continuar').focus({preventScroll: true});
};

/* ilustración y estrellas que titilan (posición en % de la imagen, sobre estrellas ya dibujadas) */
function ponerImagen() { const i = $('ilustracion'); if (!i.src) i.src = i.dataset.src; }
if (!raiz.classList.contains('dentro')) ponerImagen();
$('escena').insertAdjacentHTML('beforeend', [[62, 57], [492, 58], [743, 80], [808, 93], [979, 184], [898, 147], [636, 139], [812, 213], [1162, 27], [1514, 146], [1279, 271], [1579, 58], [854, 133], [1358, 195]]
  .map(([x, y], i) => `<i style="left:${(x / 16.72).toFixed(2)}%;top:${(y / 9.41).toFixed(2)}%;animation-delay:-${(i * 1.37 % 4).toFixed(2)}s;animation-duration:${3 + i * 7 % 5 * .6}s"></i>`).join(''));

/* créditos */
const cred = $('creditos'); let origen = null;
for (const id of ['verCreditos', 'credVisor', 'credAjustes']) $(id).onclick = e => { origen = e.currentTarget; cred.showModal(); cred.scrollTop = 0; };
$('cerrarCreditos').onclick = () => cred.close();
cred.onclick = e => { if (e.target === cred) cred.close(); };
cred.onclose = () => origen?.focus();

$('app').inert = !raiz.classList.contains('dentro'); pintar(); cargar();
}
