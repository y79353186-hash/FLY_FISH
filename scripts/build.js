import { build } from 'esbuild'
import { mkdir,copyFile,readFile,writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { buildMini } from './mini.js'
await mkdir('dist/web',{recursive:true})
const web = standalone=>build({
  entryPoints:['client/app.js'],bundle:true,minify:true,format:'iife',write:false,charset:'utf8',
  plugins:[{name:'client-adapters',setup(api){
    api.onResolve({filter:/^\.\/rules\.js$/},()=>({path:resolve('core/rules.js')}))
    if(standalone)api.onResolve({filter:/^\.\/session\.js$/},args=>
      args.importer===resolve('client/app.js')?{path:resolve('scripts/standalone.js')}:null)
  }}]
})
const index=await readFile('client/index.html','utf8')
const css=await readFile('client/style.css','utf8')
const inline=(await web(true)).outputFiles[0].text
await writeFile('dist/changming.html',index
  .replace('<link rel="stylesheet" href="/style.css">',()=>'<style>'+css+'</style>')
  .replace('<script type="module" src="/app.js"></script>',()=>'<script>'+inline.replace(/<\/script/gi,'<\\/script')+'</script>'))
await writeFile('dist/web/app.js',(await web(false)).outputFiles[0].text)
for(const f of ['index.html','style.css'])await copyFile('client/'+f,'dist/web/'+f)
await buildMini()
