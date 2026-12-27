#!/usr/bin/env bash
# Arma la APK con los tres proyectos. No usa Gradle ni el SDK de Google: basta con Ubuntu 24.04 y
#   apt install aapt apksigner zipalign dalvik-exchange openjdk-21-jdk-headless python3
# Uso: LLAVE=ruta/cosmopanda.jks CLAVE=ruta/clave.txt ./armar.sh salida.apk
# Espera los repositorios pandaorbital y pandainterplanetario junto a cosmopanda (o en ORBITAL y EXPLORADOR).
set -euo pipefail
aqui=$(cd "$(dirname "$0")" && pwd); cosmo=$(dirname "$aqui"); junto=$(dirname "$cosmo")
ORBITAL=${ORBITAL:-$junto/pandaorbital}; EXPLORADOR=${EXPLORADOR:-$junto/pandainterplanetario}
t=${TRABAJO:-$aqui/.trabajo}; salida=$(realpath -m "${1:-$t/CosmoPanda.apk}")
marco=${ANDROID_JAR:-$t/android.jar}; mkdir -p "$t"
if [ ! -f "$marco" ]; then
  v=14-robolectric-10818077 # clases de Android 14 publicadas en Maven Central; solo se usan para compilar
  curl -fsSo "$marco" "https://repo1.maven.org/maven2/org/robolectric/android-all/$v/android-all-$v.jar"
  echo "94b1490a891e9be559aa35c87cd8a0c163f32d83  $marco" | sha1sum -c --quiet
fi

a=$t/assets; rm -rf "$a" "$t/clases" "$t/dex"; mkdir -p "$a"/{app,CosmoPanda,PandaOrbital,PandaInterplanetario} "$t/clases" "$t/dex"
cp "$aqui"/inicio/* "$a/app/"; cp -r "$ORBITAL/fuentes" "$a/app/fuentes"
(cd "$cosmo" && cp -r ./*.html ./*.js ./*.css ./*.json LICENSES.txt img mapas "$a/CosmoPanda/")
(cd "$EXPLORADOR" && cp -r ./*.html ./*.js ./*.css ./*.json LICENSES.txt img mapas "$a/PandaInterplanetario/")
(cd "$ORBITAL" && cp -r index.html css js img fuentes data LICENSES.txt "$a/PandaOrbital/")
# Catálogos orbitales del día; si no hay red, van los del repositorio
python3 - "$a" <<'PY'
import sys, json, re, hashlib, pathlib, urllib.request
a = pathlib.Path(sys.argv[1]); d = a / 'PandaOrbital/data/orbital'; base = 'https://pandameteo-gt.github.io/PandaOrbital/data/orbital/'
def baja(f): return urllib.request.urlopen(base + f, timeout=60).read()
try:
    m = baja('manifiesto.json'); nuevos = {'manifiesto.json': m}
    for g in json.loads(m)['grupos'].values():
        b = baja(g['archivo'] + '?v=' + g['sha256'][:16]); assert hashlib.sha256(b).hexdigest() == g['sha256'], g['archivo']; nuevos[g['archivo']] = b
    for f, b in nuevos.items(): (d / f).write_bytes(b)
    print('Catálogos:', json.loads(m)['grupos']['stations']['descargado'])
except Exception as e: print('Se usan los catálogos del repositorio:', e)
# Letra local en vez de Google Fonts, y el puente antes de cualquier otro código
for p in ('CosmoPanda', 'PandaOrbital', 'PandaInterplanetario'):
    f = a / p / 'index.html'; h = f.read_text('utf8')
    h, n = re.subn(r'<link rel="stylesheet" href="https://fonts\.googleapis\.com[^>]*>', '<link rel="stylesheet" href="/app/letra.css">', h)
    assert n == (p != 'PandaOrbital'), p; assert 'fonts.googleapis' not in h
    h, n = re.subn('</title>', '</title><script src="/app/puente.js"></script>', h, count=1); assert n == 1, p
    f.write_text(h, 'utf8')
PY

aapt package -f -M "$aqui/AndroidManifest.xml" -S "$aqui/res" -A "$a" -I "$marco" -J "$t" -F "$t/base.apk" \
  --min-sdk-version 26 --target-sdk-version 34 --version-code "${VERSION:-1}" --version-name "${NOMBRE:-1.0}"
javac -nowarn -Xlint:-options -encoding UTF-8 --release 8 -cp "$marco" -d "$t/clases" "$aqui"/src/gt/meteopanda/cosmopanda/*.java
dalvik-exchange --dex --min-sdk-version=26 --output="$t/dex/classes.dex" "$t/clases"
(cd "$t/dex" && aapt add "$t/base.apk" classes.dex >/dev/null)
zipalign -f -p 4 "$t/base.apk" "$t/alineada.apk"
apksigner sign --ks "${LLAVE:?falta LLAVE}" --ks-pass "file:${CLAVE:?falta CLAVE}" --out "$salida" "$t/alineada.apk"
apksigner verify --min-sdk-version 26 "$salida" && ls -l "$salida"
