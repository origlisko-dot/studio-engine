import {build} from 'esbuild';import {mkdir,readFile,writeFile} from 'node:fs/promises';
await mkdir('v7/generated',{recursive:true});
await build({entryPoints:['v7/runtime.mjs'],bundle:true,format:'iife',platform:'browser',target:'es2022',minify:true,legalComments:'inline',outfile:'v7/generated/runtime.js'});
await writeFile('v7/generated/LICENSE.txt',await readFile('node_modules/three/LICENSE','utf8'));
console.log('V7 browser runtime built');
