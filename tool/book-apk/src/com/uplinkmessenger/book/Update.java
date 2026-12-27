package com.uplinkmessenger.book;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInstaller;
import android.os.Build;
import android.widget.Toast;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import org.json.JSONObject;

/**
 * The app keeps itself up to date (Matt, 2026-12-27: "a version of the APK with auto update available"). As it is
 * opened it asks the site for the newest version (uplink-under-the-hood.json, which build.sh writes beside the APK);
 * where there is a newer one it offers it, fetches it, and hands it to Android once it is byte for byte the one the
 * file names. Android itself refuses an APK another key signed. Its first update asks for leave to install; from
 * Android 12 the later ones need no more than the press on Update.
 */
final class Update {
  static final String FROM = "https://uplinkmessenger.com/downloads/uplink-under-the-hood";
  static final String DONE = "com.uplinkmessenger.book.UPDATE";
  static final int MOST = 50 << 20;
  private final Activity app;
  private final SharedPreferences kept;
  private boolean busy;

  Update(Activity app) { this.app = app; kept = app.getSharedPreferences("update", 0); }

  void look() { look(false); }

  /** Asks, and where the person `pressed` the page's own Update, installs without asking them again. */
  void look(boolean pressed) {
    if (busy) return;
    busy = true;
    new Thread(() -> {
      try {
        JSONObject n = new JSONObject(new String(fetch(FROM + ".json", 1 << 16), "UTF-8"));
        int version = n.getInt("version");
        boolean later = kept.getInt("later", 0) == version && System.currentTimeMillis() < kept.getLong("until", 0);
        if (version > app.getPackageManager().getPackageInfo(app.getPackageName(), 0).versionCode && (pressed || !later)) {
          if (pressed) install(n.optString("sha256"));
          else app.runOnUiThread(() -> offer(version, n.optString("name"), n.optString("sha256")));
          return;
        }
      } catch (Exception e) { if (pressed) { failed(); return; } } // no connection: asked again the next time the app is opened
      busy = false;
    }).start();
  }

  private void offer(int version, String name, String sha) {
    if (app.isFinishing() || app.isDestroyed()) { busy = false; return; }
    new AlertDialog.Builder(app, android.R.style.Theme_DeviceDefault_Dialog_Alert)
        .setTitle("Version " + name + " is ready")
        .setMessage("The app closes to update. Open it again and your place is kept.")
        .setPositiveButton("Update", (d, w) -> new Thread(() -> install(sha)).start())
        .setNegativeButton("Later", (d, w) -> later(version))
        .setOnCancelListener(d -> busy = false) // a touch beside it is not a no: asked again the next time the app is opened
        .show();
  }

  private void later(int version) {
    kept.edit().putInt("later", version).putLong("until", System.currentTimeMillis() + 24 * 3600 * 1000L).apply();
    busy = false;
  }

  private void install(String sha) {
    PackageInstaller all = app.getPackageManager().getPackageInstaller();
    int id = -1;
    try {
      byte[] apk = fetch(FROM + ".apk", MOST);
      StringBuilder got = new StringBuilder();
      for (byte b : MessageDigest.getInstance("SHA-256").digest(apk)) got.append(String.format("%02x", b));
      if (!got.toString().equals(sha)) throw new IOException("not the file named");
      PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
      p.setAppPackageName(app.getPackageName());
      if (Build.VERSION.SDK_INT >= 31) p.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
      id = all.createSession(p);
      try (PackageInstaller.Session s = all.openSession(id)) {
        try (OutputStream out = s.openWrite("book", 0, apk.length)) { out.write(apk); s.fsync(out); }
        Intent back = new Intent(app, Book.class).setAction(DONE);
        s.commit(PendingIntent.getActivity(app, id, back, PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0)).getIntentSender());
      }
    } catch (Exception e) {
      if (id >= 0) try { all.abandonSession(id); } catch (Exception x) { }
      failed();
    }
  }

  /** Android's answer: it wants the person's leave, or it could not. (Done, the app has been replaced already.) */
  void answer(Intent i) {
    if (!DONE.equals(i.getAction())) return;
    int status = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
    if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
      Intent ask = i.getParcelableExtra(Intent.EXTRA_INTENT);
      busy = false;
      if (ask != null) try { app.startActivity(ask); } catch (Exception e) { failed(); }
    } else if (status == PackageInstaller.STATUS_FAILURE_ABORTED) busy = false;
    else if (status != PackageInstaller.STATUS_SUCCESS) failed();
  }

  private void failed() {
    busy = false;
    app.runOnUiThread(() -> Toast.makeText(app, "The update did not install. It is offered again next time.", Toast.LENGTH_LONG).show());
  }

  private static byte[] fetch(String url, int most) throws IOException {
    HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
    c.setConnectTimeout(15000); c.setReadTimeout(30000); c.setUseCaches(false);
    c.setRequestProperty("Cache-Control", "no-cache");
    try (InputStream in = c.getInputStream()) {
      if (c.getResponseCode() != 200) throw new IOException("answered " + c.getResponseCode());
      ByteArrayOutputStream all = new ByteArrayOutputStream();
      byte[] some = new byte[65536];
      for (int n; (n = in.read(some)) > 0; ) { all.write(some, 0, n); if (all.size() > most) throw new IOException("too big"); }
      return all.toByteArray();
    } finally { c.disconnect(); }
  }
}
