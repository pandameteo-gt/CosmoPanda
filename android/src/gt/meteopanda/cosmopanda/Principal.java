package gt.meteopanda.cosmopanda;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import java.io.OutputStream;
import java.util.Locale;

public final class Principal extends Activity {
    private static final int UBICACION = 1, ELEGIR = 2, GUARDAR = 3;

    private Archivos archivos;
    private FrameLayout marco;
    private WebView web;
    private View completa;
    private WebChromeClient.CustomViewCallback alSalir;
    private GeolocationPermissions.Callback alUbicar;
    private String origenUbicar;
    private ValueCallback<Uri[]> alElegir;
    private String porGuardar, tipoGuardar;
    private TextToSpeech voz;
    private boolean vozLista;
    private int turnoVoz; // 0: nadie espera que se lea

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        archivos = new Archivos(this);
        marco = new FrameLayout(this);
        setContentView(marco);
        creaWeb();
        if (b == null || web.restoreState(b) == null) web.loadUrl(Archivos.INICIO);
    }

    private void creaWeb() {
        web = new WebView(this);
        web.setBackgroundColor(0xFF0B132B);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setGeolocationEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100); // las páginas ya usan letra grande y un diseño medido
        web.setWebViewClient(new Cliente());
        web.setWebChromeClient(new Ventana());
        web.addJavascriptInterface(new Puente(), "Puente"); // solo cargan páginas propias; lo demás abre en el navegador
        marco.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    }

    private void abreFuera(Uri u) {
        String e = u.getScheme();
        if (!"https".equals(e) && !"http".equals(e) && !"mailto".equals(e)) return;
        try { startActivity(new Intent(Intent.ACTION_VIEW, u)); }
        catch (ActivityNotFoundException x) { avisa("No hay una app para abrir ese enlace."); }
    }

    private void avisa(String t) { Toast.makeText(this, t, Toast.LENGTH_LONG).show(); }

    private final class Cliente extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            if (Archivos.esPropia(r.getUrl())) return false;
            abreFuera(r.getUrl());
            return true;
        }
        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            return Archivos.esPropia(r.getUrl()) ? archivos.responde(r.getUrl()) : null;
        }
        @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            marco.removeAllViews(); completa = null; alSalir = null; // el 3D agotó la memoria: se vuelve al inicio sin cerrar la app
            v.destroy(); creaWeb(); web.loadUrl(Archivos.INICIO);
            return true;
        }
    }

    private final class Ventana extends WebChromeClient {
        @Override public void onShowCustomView(View v, CustomViewCallback c) {
            if (completa != null) { c.onCustomViewHidden(); return; }
            completa = v; alSalir = c;
            marco.addView(v, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            web.setVisibility(View.INVISIBLE);
            barras(false);
        }
        @Override public void onHideCustomView() {
            if (completa == null) return;
            marco.removeView(completa); completa = null; alSalir = null;
            web.setVisibility(View.VISIBLE); web.requestFocus();
            barras(true);
        }
        @Override public void onGeolocationPermissionsShowPrompt(String origen, GeolocationPermissions.Callback c) {
            if (tieneUbicacion()) { c.invoke(origen, true, false); return; }
            alUbicar = c; origenUbicar = origen;
            requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, UBICACION);
        }
        @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> c, FileChooserParams p) {
            if (alElegir != null) alElegir.onReceiveValue(null);
            alElegir = c;
            // Android no conoce los tipos .tle ni .csv en todos los teléfonos: se ofrece cualquier archivo
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
            try { startActivityForResult(i, ELEGIR); }
            catch (ActivityNotFoundException e) { alElegir = null; avisa("No hay una app para elegir archivos."); return false; }
            return true;
        }
    }

    @SuppressWarnings("deprecation")
    private void barras(boolean ver) {
        getWindow().getDecorView().setSystemUiVisibility(ver ? 0 : View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }

    private boolean tieneUbicacion() {
        return checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    @Override public void onRequestPermissionsResult(int n, String[] p, int[] r) {
        if (n != UBICACION || alUbicar == null) return;
        alUbicar.invoke(origenUbicar, tieneUbicacion(), false);
        alUbicar = null;
    }

    @Override protected void onActivityResult(int n, int r, Intent d) {
        Uri u = r == RESULT_OK && d != null ? d.getData() : null;
        if (n == ELEGIR && alElegir != null) { alElegir.onReceiveValue(u == null ? null : new Uri[]{u}); alElegir = null; }
        if (n == GUARDAR && porGuardar != null) {
            String t = porGuardar; porGuardar = null;
            if (u == null) return;
            try {
                OutputStream o = getContentResolver().openOutputStream(u);
                try { o.write(t.getBytes("UTF-8")); } finally { o.close(); }
            } catch (Exception e) { Log.w("CosmoPanda", e); avisa("No se pudo guardar el archivo."); return; }
            avisa("Archivo guardado.");
            if (tipoGuardar.startsWith("text/calendar"))
                try { startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(u, "text/calendar").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)); }
                catch (ActivityNotFoundException e) { /* queda guardado; el calendario puede importarlo después */ }
        }
    }

    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() {
        if (completa != null) { alSalir.onCustomViewHidden(); return; }
        web.evaluateJavascript("(()=>{const d=[...document.querySelectorAll('dialog[open]')].pop();if(d)d.close();return !!d})()", new ValueCallback<String>() {
            @Override public void onReceiveValue(String r) {
                if ("true".equals(r)) return;
                if (Archivos.INICIO.equals(web.getUrl())) moveTaskToBack(true);
                else if (web.canGoBack()) web.goBack();
                else web.loadUrl(Archivos.INICIO);
            }
        });
    }

    @Override protected void onSaveInstanceState(Bundle b) { super.onSaveInstanceState(b); web.saveState(b); }
    @Override protected void onResume() { super.onResume(); web.onResume(); }
    @Override protected void onPause() { if (voz != null) voz.stop(); web.onPause(); super.onPause(); }
    @Override protected void onDestroy() {
        if (voz != null) voz.shutdown();
        marco.removeAllViews(); web.destroy();
        super.onDestroy();
    }

    private void avisaVoz(final String que, final String id) {
        runOnUiThread(new Runnable() { @Override public void run() {
            web.evaluateJavascript("window.puenteVoz&&puenteVoz('" + que + "'," + id + ")", null);
        } });
    }

    /** Lo que las páginas esperan de un navegador y el WebView no trae. Lo usa inicio/puente.js. */
    private final class Puente {
        @JavascriptInterface public String manifiesto() { return archivos.manifiestoLocal(); }

        @JavascriptInterface public void despierta(final boolean si) {
            runOnUiThread(new Runnable() { @Override public void run() {
                if (si) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            } });
        }

        @JavascriptInterface public void guarda(final String nombre, final String tipo, final String texto) {
            runOnUiThread(new Runnable() { @Override public void run() {
                porGuardar = texto; tipoGuardar = tipo;
                int c = tipo.indexOf(';');
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType(c < 0 ? tipo : tipo.substring(0, c)).putExtra(Intent.EXTRA_TITLE, nombre);
                try { startActivityForResult(i, GUARDAR); }
                catch (ActivityNotFoundException e) { porGuardar = null; avisa("No hay una app para guardar archivos."); }
            } });
        }

        @JavascriptInterface public void habla(final String texto, final int id, final float ritmo) {
            runOnUiThread(new Runnable() { @Override public void run() {
                turnoVoz = id;
                if (voz != null && vozLista) { di(texto, id, ritmo); return; }
                if (voz != null) voz.shutdown();
                voz = new TextToSpeech(Principal.this, new TextToSpeech.OnInitListener() {
                    @Override public void onInit(int estado) {
                        if (estado != TextToSpeech.SUCCESS) { avisaVoz("error", "" + id); return; }
                        int r = voz.setLanguage(new Locale("es", "MX"));
                        if (r < 0) r = voz.setLanguage(new Locale("es"));
                        if (r < 0) { avisaVoz("error", "" + id); return; }
                        voz.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                            @Override public void onStart(String i) { avisaVoz("start", i); }
                            @Override public void onDone(String i) { avisaVoz("end", i); }
                            @Override public void onError(String i) { avisaVoz("error", i); }
                        });
                        vozLista = true;
                        if (turnoVoz == id) di(texto, id, ritmo);
                    }
                });
            } });
        }

        @JavascriptInterface public void calla() {
            runOnUiThread(new Runnable() { @Override public void run() { turnoVoz = 0; if (voz != null && vozLista) voz.stop(); } });
        }

        private void di(String texto, int id, float ritmo) {
            voz.setSpeechRate(ritmo);
            if (voz.speak(texto, TextToSpeech.QUEUE_FLUSH, null, "" + id) != TextToSpeech.SUCCESS) avisaVoz("error", "" + id);
        }
    }
}
