import {build} from 'esbuild';
import {mkdir,readdir,copyFile,rm} from 'node:fs/promises';

// Remove the previous generated bundle so stale runtime files cannot survive a rebuild.
await rm('runtime',{recursive:true,force:true});

// Create the output directory for the static browser runtime.
await mkdir('runtime',{recursive:true});

// Bundle the worker and its dependencies as a minified browser ES module, with the WebGPU-capable ORT entry point.
await build({
  entryPoints: ['worker-src.js'],
  outfile: 'runtime/worker.js',
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  minify: true,
  alias: {'onnxruntime-web': 'onnxruntime-web/webgpu'},
  define: {global: 'globalThis'},
  legalComments: 'linked'
});

// Copy the ONNX Runtime WASM binaries and their JavaScript loaders beside the generated worker.
for (const file of await readdir('node_modules/onnxruntime-web/dist')){
  if (/^ort-wasm.*\.(wasm|mjs)$/.test(file))await copyFile('node_modules/onnxruntime-web/dist/'+file,'runtime/'+file);
}
