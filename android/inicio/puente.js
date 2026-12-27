// Completa lo que el WebView de Android no trae y las páginas usan. Se carga antes que ellas; fuera de la app no existe.
(() => {
  const P = window.Puente, carpeta = location.pathname.split('/')[1];
  if (P) {
    // Copia de los catálogos orbitales para abrir sin conexión, incluso la primera vez
    if (carpeta === 'PandaOrbital') try { const m = P.manifiesto(); if (m) localStorage.setItem('pandaorbital.manifiesto', m); } catch { /* sin almacenamiento */ }

    // Guardar archivos (pasos para el calendario)
    const hechos = new Map(), crea = URL.createObjectURL.bind(URL), suelta = URL.revokeObjectURL.bind(URL), toca = HTMLAnchorElement.prototype.click;
    URL.createObjectURL = (b) => { const u = crea(b); if (b instanceof Blob && /^text\//.test(b.type)) hechos.set(u, b); return u; };
    URL.revokeObjectURL = (u) => { hechos.delete(u); suelta(u); };
    HTMLAnchorElement.prototype.click = function () { const b = this.download && hechos.get(this.href); if (b) b.text().then((t) => P.guarda(this.download, b.type, t)); else toca.call(this); };

    // Pantalla encendida durante el explorador automático
    if (!navigator.wakeLock) Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => { P.despierta(true); return { release: async () => P.despierta(false) }; } } });
    P.despierta(false);

    // Lectura en voz alta con la voz del teléfono
    if (!window.speechSynthesis) {
      let n = 0, actual = null;
      window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; this.rate = 1; } };
      window.puenteVoz = (que, id) => { if (!actual || actual.id !== id) return; const u = actual.u; if (que !== 'start') actual = null; u['on' + que]?.({ type: que, utterance: u }); };
      Object.defineProperty(window, 'speechSynthesis', { value: { getVoices: () => [], cancel() { actual = null; P.calla(); }, speak(u) { actual = { id: ++n, u }; P.habla(u.text, n, u.rate); } } });
      addEventListener('pagehide', () => P.calla());
    }
  }

  // Enlace para volver a la portada con los tres proyectos
  if (carpeta !== 'app') addEventListener('DOMContentLoaded', () => {
    const sitio = document.querySelector('#enlaces') ?? document.querySelector('#pie p:last-child'); if (!sitio) return;
    const a = document.createElement('a'); a.href = '/app/'; a.textContent = 'Menú'; a.setAttribute('aria-label', 'Menú: volver a los tres proyectos'); sitio.prepend(a);
  });
})();
