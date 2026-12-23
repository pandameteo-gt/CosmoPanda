# CosmoPanda

**[Abrir CosmoPanda](https://pandameteo-gt.github.io/CosmoPanda/)**

Planetario interactivo en español con el cielo real de cualquier lugar y fecha. Abre en Ciudad de Guatemala e incluye un recorrido guiado por lo que se ve esa noche.

## Cómo abrirlo

La página lee archivos JSON, así que necesita un servidor web. No requiere instalación ni compilación:

```bash
python3 -m http.server 8000
```

Luego abre <http://localhost:8000>. También funciona en GitHub Pages u otro alojamiento estático.

## Archivos

- `index.html`: estructura y estilos
- `bienvenida.js`, `bienvenida.css`, `img/`: pantalla de bienvenida, carga y panel de créditos
- `app.js`: reloj, cámara, planificador del recorrido y controles
- `render.js`: dibujo del cielo (WebGL y canvas)
- Brújula (en `app.js`): en teléfonos, el cielo sigue hacia donde apunta la cámara, con los sensores de orientación
- `telescope.js`, `mapas/`: vista de telescopio de la Luna y los planetas
- `content.js`: ciudades, objetos de cielo profundo, lluvias de meteoros y textos del recorrido
- `stars.json`, `constellations.json`, `milkyway.js`: datos del cielo

## Créditos

Creado por Joel Ixcamparij · MeteoPanda · Guatemala, 2026.

- Estrellas, constelaciones y Vía Láctea: [D3-Celestial](https://github.com/ofrohn/d3-celestial), de Olaf Frohn (BSD de 3 cláusulas), con datos del [catálogo Hipparcos](https://www.esa.int/articles/about-us/who-we-are/history/michael-perryman-mapping-the-stars-with-maths) de la Agencia Espacial Europea.
- Sol, Luna y planetas: [Astronomy Engine](https://github.com/cosinekitty/astronomy), de Don Cross (MIT).
- Mapas de la Luna y los planetas: [Solar System Scope](https://play.solarsystemscope.com/textures/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), modificados.

La imagen de bienvenida es una ilustración artística, no un cielo calculado. El detalle de fuentes y cambios está en el panel «Fuentes astronómicas y créditos» de la página y en `LICENSES.txt`.

## También de MeteoPanda

[Cosmo Explorer](https://pandameteo-gt.github.io/PandaInterplanetario/): viaja con Pandita por el sistema solar en 3D.
