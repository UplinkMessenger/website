package com.uplinkmessenger.book;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;

/**
 * Uplink: Under the Hood as an Android app (Matt, 2026-12-15: "can you just make an APK i can download"): the book's
 * page from uplinkmessenger.com in a window of its own, the phone's bars in the page's colour (the page says which, as
 * its theme changes), full screen hiding them, and links out of the book opened in the browser. The page's own worker
 * keeps it for reading offline. The edition the app was built with is inside it too, for a first start with no
 * connection: it is shown at the same address, so the place kept is one and the same.
 */
public class Book extends Activity {
  static final String HOME = "https://uplinkmessenger.com/docs/under_the_hood/";
  WebView web;
  Update update;

  @Override protected void onCreate(Bundle saved) {
    super.onCreate(saved);
    web = new WebView(this);
    web.setBackgroundColor(Color.parseColor("#040406"));
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(true);
    s.setUserAgentString(s.getUserAgentString() + " UplinkBook/" + version());
    web.addJavascriptInterface(new Bridge(), "UplinkBook");
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        Uri u = r.getUrl();
        if ("uplinkmessenger.com".equals(u.getHost()) && u.getPath() != null && u.getPath().startsWith("/docs/under_the_hood")) return false;
        try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) { }
        return true;
      }
      @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) { if (r.isForMainFrame()) inside(); }
      @Override public void onReceivedHttpError(WebView v, WebResourceRequest r, WebResourceResponse a) { if (r.isForMainFrame()) inside(); }
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
        String u = r.getUrl().toString();
        if (!inside || !u.startsWith(HOME)) return null;
        String f = u.substring(HOME.length());
        try { return f.equals("cover.jpg") || f.equals("icon-192.png") ? new WebResourceResponse(f.endsWith("jpg") ? "image/jpeg" : "image/png", null, getAssets().open(f)) : null; }
        catch (IOException e) { return null; }
      }
    });
    setContentView(web);
    if (saved != null) web.restoreState(saved); else web.loadUrl(HOME);
    update = new Update(this);
  }

  private int version() { try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionCode; } catch (Exception e) { return 1; } }

  @Override protected void onStart() { super.onStart(); update.look(); }

  @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); update.answer(i); }

  /** Whether the page shown is the one that came with the app, the site's own being out of reach. */
  volatile boolean inside;

  void inside() {
    if (inside) return;
    inside = true;
    try (InputStream in = getAssets().open("index.html")) {
      ByteArrayOutputStream all = new ByteArrayOutputStream();
      byte[] some = new byte[65536];
      for (int n; (n = in.read(some)) > 0; ) all.write(some, 0, n);
      web.loadDataWithBaseURL(HOME, all.toString("UTF-8"), "text/html", "UTF-8", HOME);
    } catch (IOException e) { inside = false; }
  }

  @Override protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); web.saveState(out); }

  @Override public void onBackPressed() { if (web.canGoBack()) web.goBack(); else super.onBackPressed(); }

  class Bridge {
    /** The page's own Update was pressed (reader.js). */
    @JavascriptInterface public void update() { runOnUiThread(() -> update.look(true)); }
    @JavascriptInterface public void bar(final String colour) {
      runOnUiThread(() -> {
        try {
          int c = Color.parseColor(colour.trim());
          Window w = getWindow();
          w.setStatusBarColor(c); w.setNavigationBarColor(c);
          boolean light = (Color.red(c) * 299 + Color.green(c) * 587 + Color.blue(c) * 114) / 1000 > 150;
          int f = w.getDecorView().getSystemUiVisibility();
          f = light ? (f | View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR)
                    : (f & ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR & ~View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
          w.getDecorView().setSystemUiVisibility(f);
        } catch (Exception e) { }
      });
    }
    @JavascriptInterface public void full(final boolean on) {
      runOnUiThread(() -> {
        View d = getWindow().getDecorView();
        int keep = d.getSystemUiVisibility() & (View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        d.setSystemUiVisibility(on ? keep | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE : keep);
      });
    }
  }
}
