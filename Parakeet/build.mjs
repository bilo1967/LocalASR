import {build} from 'esbuild';
import {mkdir,readdir,copyFile,rm} from 'node:fs/promises';
await rm('runtime',{recursive:true,force:true});
await mkdir('runtime',{recursive:true});
await build({entryPoints:['worker-src.js'],outfile:'runtime/worker.js',bundle:true,format:'esm',platform:'browser',target:'es2022',minify:true,alias:{'onnxruntime-web':'onnxruntime-web/webgpu'},define:{global:'globalThis'},legalComments:'linked'});
for(const file of await readdir('node_modules/onnxruntime-web/dist')){
  if(/^ort-wasm.*\.(wasm|mjs)$/.test(file))await copyFile('node_modules/onnxruntime-web/dist/'+file,'runtime/'+file);
}
