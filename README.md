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
- `app.js`: reloj, cámara, planificador del recorrido y controles
- `render.js`: dibujo del cielo (WebGL y canvas)
- `telescope.js`, `mapas/`: vista de telescopio de la Luna y los planetas
- `content.js`: ciudades, objetos de cielo profundo, lluvias de meteoros y textos del recorrido
- `stars.json`, `constellations.json`, `milkyway.js`: datos del cielo

## Créditos

Datos de estrellas, constelaciones y Vía Láctea: [d3-celestial](https://github.com/ofrohn/d3-celestial), de Olaf Frohn. Posiciones del Sol, la Luna y los planetas: [Astronomy Engine](https://github.com/cosinekitty/astronomy), de Don Cross. Mapas de la Luna y los planetas: [Solar System Scope](https://www.solarsystemscope.com/textures), CC BY 4.0. Sus licencias están en `LICENSES.txt`.
