// Build separately from release builds and from the interactive Studio.
import {copyFileSync,existsSync,lstatSync,mkdirSync,readFileSync,readdirSync,symlinkSync,unlinkSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {join,resolve} from 'node:path';
import {uplinkDir as root,appDir as app} from '../../uplink.mjs';

const here=fileURLToPath(new URL('.',import.meta.url));
const out=join(root,'build/orbit-tour'),project=join(out,'project');
for(const folder of ['.dart_tool','web','studio_assets'])mkdirSync(join(project,folder),{recursive:true});
for(const dir of ['lib','test','assets','shaders']){
  const link=join(project,dir);
  if(lstatSync(link,{throwIfNoEntry:false})?.isSymbolicLink())unlinkSync(link);
  symlinkSync(join(app,dir),link,'dir');
}
for(const name of ['pubspec.lock','.dart_tool/package_graph.json','.dart_tool/version']){
  if(existsSync(join(app,name)))copyFileSync(join(app,name),join(project,name));
}
// The project sits outside the app's folder, so its packages need full paths.
const config=JSON.parse(readFileSync(join(app,'.dart_tool/package_config.json'),'utf8'));
for(const entry of config.packages){
  if(entry.rootUri.startsWith('../')&&entry.rootUri!=='../')entry.rootUri=pathToFileURL(resolve(app,'.dart_tool',entry.rootUri)).href;
}
writeFileSync(join(project,'.dart_tool/package_config.json'),JSON.stringify(config));
const pub=readFileSync(join(app,'pubspec.yaml'),'utf8');
writeFileSync(join(project,'pubspec.yaml'),pub.replace('  assets:\n','  assets:\n    - studio_assets/images.json\n'));
const cover=join(here,'../public/art/aurora.webp'),preview=join(out,'preview.webp');
// The app keeps a preview of up to 18 KB with a message (SpaceFile.maxThumb).
execFileSync('cwebp',['-quiet','-size','18200','-pass','10','-m','6','-af','-resize','776','0',cover,'-o',preview]);
if(readFileSync(preview).length>18*1024)throw Error('The cover preview is too large');
const images={cover:readFileSync(cover,'base64'),preview:readFileSync(preview,'base64')};
const faces=join(root,'tool/design-studio/faces');
for(const face of readdirSync(faces).filter(f=>f.endsWith('.jpg')))images[face.slice(0,-4)]=readFileSync(join(faces,face),'base64');
writeFileSync(join(project,'studio_assets/images.json'),JSON.stringify(images));
copyFileSync(join(here,'index.html'),join(project,'web/index.html'));
writeFileSync(join(project,'web/flutter_bootstrap.js'),"{{flutter_js}}\n{{flutter_build_config}}\n_flutter.loader.load({config:{canvasKitBaseUrl:'/design/app/canvaskit/'}});\n");
execFileSync('flutter',['build','web','--no-pub','--release','--no-web-resources-cdn','--no-wasm-dry-run','--no-tree-shake-icons','-t','test/studio/website.dart','-o',join(out,'web')],{cwd:project,stdio:'inherit'});
