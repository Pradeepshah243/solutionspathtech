import {readFileSync as read,writeFileSync as write,cpSync,mkdirSync,rmSync} from 'node:fs'
const routes=['admin','client','inbox']
const pages={}
rmSync('dist',{recursive:true,force:true})
cpSync('web','dist',{recursive:true})
for(const name of routes){
 const file='dist/'+name+'.html'
 pages[name]=read(file,'utf8')
 rmSync(file)
}
cpSync('defaults.json','dist/defaults.json')
mkdirSync('netlify/edge-functions',{recursive:true})
const source=read('portal-edge.mjs','utf8').replace("import {base,pub} from './project.mjs'",()=>read('project.mjs','utf8').replace('export const','const'))
write('netlify/edge-functions/portal.js', 'const pages='+JSON.stringify(pages)+'\n'+source)
