#!/bin/bash
# Builds Uplink: Under the Hood as an APK with the SDK's own tools (no Gradle): tool/book-apk/build.sh
# Signed with ~/.config/uplink/book-apk.jks (made on the first run, its password beside it, never printed); keep both,
# or a later APK can't update an installed one. Build the book first (tool/build-book.mjs --book tech): its page goes
# inside. Raise the versionCode in AndroidManifest.xml with each APK. Out: public/downloads/uplink-under-the-hood.apk
set -euo pipefail
cd "$(dirname "$0")"; ROOT=../..; SDK=${ANDROID_HOME:-$HOME/Library/Android/sdk}
BT=$SDK/build-tools/$(ls $SDK/build-tools | sort -V | tail -1); JAR=$SDK/platforms/android-34/android.jar
KS=$HOME/.config/uplink/book-apk.jks; PW=$HOME/.config/uplink/book-apk.pass
O=$(mktemp -d); trap 'rm -rf "$O"' EXIT
mkdir -p $O/res/mipmap-xxxhdpi $O/classes $O/assets res/mipmap-xxxhdpi
cp $ROOT/public/docs/under_the_hood/{index.html,cover.jpg,icon-192.png} $O/assets/
sips -z 192 192 $ROOT/public/docs/under_the_hood/icon-512.png --out res/mipmap-xxxhdpi/icon.png >/dev/null
$BT/aapt2 compile --dir res -o $O/res.zip
$BT/aapt2 link -o $O/base.apk -I $JAR --manifest AndroidManifest.xml -A $O/assets $O/res.zip --java $O/gen --auto-add-overlay
javac -source 17 -target 17 -classpath $JAR -d $O/classes $(find src $O/gen -name '*.java') 2>&1 | grep -v "warning: \[options\]" || true
$BT/d8 --min-api 26 --lib $JAR --output $O $(find $O/classes -name '*.class')
(cd $O && zip -q base.apk classes.dex)
$BT/zipalign -f 4 $O/base.apk $O/aligned.apk
if [ ! -f "$KS" ]; then mkdir -p "$(dirname "$KS")"; umask 077; openssl rand -hex 24 > "$PW"
  BOOK_PW=$(cat "$PW") keytool -genkeypair -keystore "$KS" -storetype PKCS12 -storepass:env BOOK_PW -keypass:env BOOK_PW -alias book -keyalg RSA -keysize 4096 -validity 36500 -dname "CN=Uplink Book" >/dev/null 2>&1; fi
mkdir -p $ROOT/public/downloads
$BT/apksigner sign --v4-signing-enabled false --ks "$KS" --ks-pass file:"$PW" --ks-key-alias book --out $ROOT/public/downloads/uplink-under-the-hood.apk $O/aligned.apk
$BT/apksigner verify $ROOT/public/downloads/uplink-under-the-hood.apk && ls -l $ROOT/public/downloads/uplink-under-the-hood.apk
# What the app asks for as it is opened (Update.java): the newest version, and the file it must be.
A=$ROOT/public/downloads/uplink-under-the-hood
printf '{"version": %s, "name": "%s", "sha256": "%s"}\n' "$(sed -n 's/.*versionCode="\([0-9]*\)".*/\1/p' AndroidManifest.xml)" "$(sed -n 's/.*versionName="\([^"]*\)".*/\1/p' AndroidManifest.xml)" "$(shasum -a 256 $A.apk | cut -d' ' -f1)" > $A.json
cat $A.json
