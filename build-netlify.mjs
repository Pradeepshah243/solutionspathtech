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

// Keep private pages and previews out of search, and point the homepage to the company domain.
const production = process.env.CONTEXT === 'production'
const blocks = production ? ['/login.html','/login','/media.html','/media','/defaults.json'] : ['/*']
write('dist/_headers',blocks.map(path=>path+'\n  X-Robots-Tag: noindex, nofollow\n').join('\n'))
if(production)write('dist/index.html',read('web/index.html','utf8').replace('<head>','<head><link rel="canonical" href="https://solutionspathtechnology.com.np/">'))
const domain='https://solutionspathtechnology.com.np'
write('dist/robots.txt',production?'User-agent: *\nAllow: /\nSitemap: '+domain+'/sitemap.xml\n':'User-agent: *\nDisallow: /\n')
if(production){
 write('dist/sitemap.xml','<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>'+domain+'/</loc></url></urlset>')
 const organization={'@context':'https://schema.org','@type':'Organization',name:'Solutions Path Technology Pvt. Ltd.',url:domain+'/',logo:domain+'/SP.svg'}
 write('dist/index.html',read('dist/index.html','utf8').replace('</head>','<meta property="og:url" content="'+domain+'/"><script type="application/ld+json">'+JSON.stringify(organization)+'</script></head>'))
}
