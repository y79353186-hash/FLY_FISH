import { build } from 'esbuild'
import { mkdir,copyFile } from 'node:fs/promises'
import { buildMini } from './mini.js'
await mkdir('dist/web',{recursive:true})
await build({entryPoints:['client/app.js'],bundle:true,outfile:'dist/web/app.js',format:'esm',minify:true,
  plugins:[{name:'shared-rules',setup(api){api.onResolve({filter:/^\.\/rules\.js$/},()=>({path:process.cwd()+'/core/rules.js'}))}}]})
for(const f of ['index.html','style.css'])await copyFile('client/'+f,'dist/web/'+f)
await buildMini()
