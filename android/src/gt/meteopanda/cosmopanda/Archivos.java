package gt.meteopanda.cosmopanda;

import android.content.Context;
import android.content.res.AssetManager;
import android.net.Uri;
import android.util.Log;
import android.webkit.WebResourceResponse;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Map;
import java.util.Set;

/**
 * Sirve las tres páginas desde los archivos de la app, con las mismas direcciones que tienen en internet.
 * Así los enlaces entre ellas funcionan y todo abre sin conexión. Lo único que se pide a la red son los
 * catálogos orbitales, que el sitio actualiza cada 4 horas; se comprueban con su SHA-256 y se guardan.
 */
final class Archivos {
    static final String SITIO = "pandameteo-gt.github.io";
    static final String INICIO = "https://" + SITIO + "/app/";
    private static final String[] CARPETAS = {"app", "CosmoPanda", "PandaOrbital", "PandaInterplanetario"};
    private static final String ORBITAL = "PandaOrbital/data/orbital/", MANIFIESTO = "manifiesto.json";

    private final AssetManager assets;
    private final File guardados;
    private boolean actualizando;

    Archivos(Context c) {
        assets = c.getAssets();
        guardados = new File(c.getFilesDir(), "orbital");
        guardados.mkdirs();
    }

    static boolean esPropia(Uri u) {
        if (!"https".equals(u.getScheme()) || !SITIO.equals(u.getHost()) || u.getPathSegments().isEmpty()) return false;
        String primera = u.getPathSegments().get(0);
        for (String c : CARPETAS) if (c.equals(primera)) return true;
        return false;
    }

    /** Se llama en un hilo de fondo del WebView, así que puede esperar a la red. */
    WebResourceResponse responde(Uri u) {
        String ruta = u.getPath().substring(1);
        if (ruta.indexOf('/') < 0) ruta += "/";
        if (ruta.endsWith("/")) ruta += "index.html";
        try {
            if (ruta.equals(ORBITAL + MANIFIESTO)) return manifiestoNuevo();
            if (ruta.startsWith(ORBITAL) && ruta.endsWith(".csv")) {
                String v = u.getQueryParameter("v");
                if (v != null) return ok("text/csv", new ByteArrayInputStream(catalogo(ruta.substring(ORBITAL.length()), v)));
            }
            return ok(tipo(ruta), assets.open(ruta));
        } catch (Exception e) {
            Log.w("CosmoPanda", "Sin respuesta para " + ruta, e);
            return error(ruta.startsWith(ORBITAL) ? 503 : 404);
        }
    }

    /** El manifiesto más reciente cuyos catálogos están completos en el teléfono. */
    synchronized String manifiestoLocal() {
        String deFabrica = null, bajado = null;
        try { deFabrica = texto(assets.open(ORBITAL + MANIFIESTO)); } catch (IOException e) { Log.w("CosmoPanda", e); }
        File f = new File(guardados, MANIFIESTO);
        if (f.exists()) try { bajado = texto(new FileInputStream(f)); } catch (IOException e) { Log.w("CosmoPanda", e); }
        return bajado != null && fecha(bajado).compareTo(fecha(deFabrica)) > 0 ? bajado : deFabrica;
    }

    private static String fecha(String manifiesto) {
        try { return new JSONObject(manifiesto).getJSONObject("grupos").getJSONObject("stations").getString("descargado"); }
        catch (Exception e) { return ""; }
    }

    private WebResourceResponse manifiestoNuevo() throws Exception {
        final byte[] b = baja(ORBITAL + MANIFIESTO, 5000);
        final JSONObject m = new JSONObject(new String(b, "UTF-8"));
        m.getJSONObject("grupos").getJSONObject("stations").getString("sha256");
        synchronized (this) {
            if (!actualizando) {
                actualizando = true;
                new Thread(new Runnable() { @Override public void run() { completa(b, m); } }, "catalogos").start();
            }
        }
        return ok("application/json", new ByteArrayInputStream(b));
    }

    /** Baja lo que falte y solo entonces guarda el manifiesto, para que sin conexión todo coincida. */
    private void completa(byte[] manifiesto, JSONObject m) {
        try {
            JSONObject grupos = m.getJSONObject("grupos");
            Set<String> vigentes = new HashSet<>();
            vigentes.add(MANIFIESTO);
            for (Iterator<String> i = grupos.keys(); i.hasNext(); ) {
                JSONObject g = grupos.getJSONObject(i.next());
                String v = g.getString("sha256").substring(0, 16);
                catalogo(g.getString("archivo"), v);
                vigentes.add(v + ".csv");
            }
            synchronized (this) {
                guarda(MANIFIESTO, manifiesto);
                File[] l = guardados.listFiles();
                if (l != null) for (File f : l) if (!vigentes.contains(f.getName())) f.delete();
            }
        } catch (Exception e) {
            Log.w("CosmoPanda", "Catálogos incompletos; se conserva la copia anterior", e);
        } finally {
            synchronized (this) { actualizando = false; }
        }
    }

    /** Un catálogo se identifica por los primeros 16 caracteres de su SHA-256: copia guardada, copia de fábrica o red. */
    private byte[] catalogo(String archivo, String v) throws Exception {
        if (!v.matches("[0-9a-f]{16}") || !archivo.matches("[a-z0-9_-]+\\.csv")) throw new IOException("Nombre no válido");
        File f = new File(guardados, v + ".csv");
        if (f.exists()) { byte[] b = lee(new FileInputStream(f)); if (huella(b).startsWith(v)) return b; }
        try { byte[] b = lee(assets.open(ORBITAL + archivo)); if (huella(b).startsWith(v)) return b; } catch (IOException e) { /* no viene de fábrica */ }
        byte[] b = baja(ORBITAL + archivo + "?v=" + v, 15000);
        if (!huella(b).startsWith(v)) throw new IOException(archivo + " no coincide con el manifiesto");
        guarda(v + ".csv", b);
        return b;
    }

    private void guarda(String nombre, byte[] b) throws IOException {
        File t = File.createTempFile("baja", ".tmp", guardados);
        FileOutputStream o = new FileOutputStream(t);
        try { o.write(b); } finally { o.close(); }
        if (!t.renameTo(new File(guardados, nombre))) { t.delete(); throw new IOException("No se pudo guardar " + nombre); }
    }

    private static byte[] baja(String ruta, int espera) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL("https://" + SITIO + "/" + ruta).openConnection();
        c.setConnectTimeout(espera); c.setReadTimeout(espera);
        try {
            if (c.getResponseCode() != 200) throw new IOException("HTTP " + c.getResponseCode());
            return lee(c.getInputStream());
        } finally { c.disconnect(); }
    }

    private static byte[] lee(InputStream i) throws IOException {
        try {
            ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[65536]; int n;
            while ((n = i.read(b)) > 0) o.write(b, 0, n);
            return o.toByteArray();
        } finally { i.close(); }
    }

    private static String texto(InputStream i) throws IOException { return new String(lee(i), "UTF-8"); }

    private static String huella(byte[] b) throws Exception {
        StringBuilder s = new StringBuilder();
        for (byte x : MessageDigest.getInstance("SHA-256").digest(b)) s.append(String.format("%02x", x & 255));
        return s.toString();
    }

    private static String tipo(String r) {
        String e = r.substring(r.lastIndexOf('.') + 1);
        switch (e) {
            case "html": return "text/html";
            case "js": return "text/javascript";
            case "css": return "text/css";
            case "json": return "application/json";
            case "csv": return "text/csv";
            case "txt": return "text/plain";
            case "webp": return "image/webp";
            case "jpg": return "image/jpeg";
            case "png": return "image/png";
            case "woff2": return "font/woff2";
            default: return "application/octet-stream";
        }
    }

    private static WebResourceResponse ok(String tipo, InputStream i) {
        boolean esTexto = tipo.startsWith("text/") || tipo.endsWith("json");
        Map<String, String> h = new HashMap<>();
        h.put("Cache-Control", "no-cache"); // al actualizar la app no debe quedar nada viejo
        return new WebResourceResponse(tipo, esTexto ? "utf-8" : null, 200, "OK", h, i);
    }

    private static WebResourceResponse error(int c) {
        return new WebResourceResponse("text/plain", "utf-8", c, c == 404 ? "Not Found" : "Service Unavailable",
                new HashMap<String, String>(), new ByteArrayInputStream(new byte[0]));
    }
}
