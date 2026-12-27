# App de Android

Una sola APK con CosmoPanda, PandaOrbital y Cosmo Explorer, y un menú para elegir. Las páginas van dentro de la app y abren sin conexión; con internet, los catálogos de PandaOrbital se actualizan desde su sitio.

- `armar.sh`: reúne los tres repositorios, compila y firma (las instrucciones están al inicio del archivo)
- `inicio/`: el menú y `puente.js`, que conecta las páginas con el teléfono (voz, archivos, pantalla encendida)
- `src/`: la app. `Archivos.java` sirve las páginas y los catálogos; `Principal.java` es la pantalla

Para publicar una versión nueva, sube el número: `VERSION=2 NOMBRE=1.1`. Hay que firmar siempre con la misma llave o Android no aceptará la actualización. La llave no está en el repositorio y no debe subirse.
