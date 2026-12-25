// Where Uplink's own files are. This repository is checked out inside Uplink's, at website/, and reads the app's styles,
// pictures and tools from there.
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const above=new URL('../../',import.meta.url);
let at=above;
while(!existsSync(new URL('packages/uplink_icons/pubspec.yaml',at))){
  const up=new URL('../',at);
  if(up.href===at.href)throw Error('No Uplink above '+fileURLToPath(above)+'. Check this repository out inside it, at website/, and run make parts there.');
  at=up;
}

/** Uplink's root, as a URL that ends in a slash. */
export const uplink=at;
export const uplinkDir=fileURLToPath(uplink);
