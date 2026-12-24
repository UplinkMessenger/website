// Where Uplink's own files are. This repository is checked out inside Uplink's and reads the app's styles, pictures and
// tools from there: at website/, or at apps/website/ in a checkout from before the app moved to Uplink's root.
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const above=new URL('../../',import.meta.url);
let at=above;
while(!existsSync(new URL('tool/build-docs.mjs',at))){
  const up=new URL('../',at);
  if(up.href===at.href)throw Error('No Uplink above '+fileURLToPath(above)+'. Check this repository out inside it, at website/.');
  at=up;
}

/** Uplink's root, as a URL that ends in a slash. */
export const uplink=at;
/** The Flutter app: the root itself, or apps/uplink/ before the move. */
export const app=existsSync(new URL('apps/uplink/pubspec.yaml',at))?new URL('apps/uplink/',at):at;
export const uplinkDir=fileURLToPath(uplink),appDir=fileURLToPath(app);
