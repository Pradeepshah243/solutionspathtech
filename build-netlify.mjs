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
 const organization={'@context':'https://schema.org','@type':'Organization',name:'Solutions Path Technology Pvt. Ltd.',email:'info@solutionspathtechnology.com.np',url:domain+'/',logo:domain+'/SP.svg'}
 write('dist/index.html',read('dist/index.html','utf8').replace('</head>','<meta property="og:url" content="'+domain+'/"><script type="application/ld+json">'+JSON.stringify(organization)+'</script></head>'))
}
if(process.env.CONTEXT==='deploy-preview'){
 write('dist/photo-check.html',`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Team photo check | Solutions Path</title>
 <link rel="stylesheet" href="/base.css"><style>main{width:min(90%,480px);margin:7vh auto}input{max-width:100%;margin:20px 0}img{width:150px;height:180px;object-fit:cover;object-position:50% 13%;border-radius:14px}h1{font:700 34px dm;letter-spacing:-1px}</style>
 <main><img src="/SP.svg" alt="Solutions Path" style="width:56px;height:auto"><h1>Team photo check</h1>
 <p>Check a photo on this device. Nothing is uploaded or saved.</p>
 <label>Photo · up to 10 MB<input id="file" type="file" accept="image/*"></label><p role="status" id="result">Checking the image converter…</p>
 <img id="picture" alt="Team photo preview" hidden><p><a href="/admin.html#cms" class="btn">Open CMS ↗</a></p></main>
 <script type="module">
 import {preparePhoto} from './editor.js'
 const result=document.querySelector('#result'),picture=document.querySelector('#picture'),input=document.querySelector('#file')
 const check=async(file,sample=false)=>{
  input.disabled=true
  picture.hidden=true
  try{
   if(!file||file.size>10485760){result.textContent='Choose a photo up to 10 MB.';return}
   result.textContent='Preparing photo…'
   const url=await preparePhoto(file,900,360000)
   picture.src=url
   await picture.decode()
   picture.hidden=sample
   result.textContent=(sample?'Converter ready. Sample JPEG passed.':'Preview ready.')+' '+picture.naturalWidth+' × '+picture.naturalHeight+' · '+Math.ceil(url.length*.75/1024)+' KB'
  }catch{result.textContent='Could not read this image. Try JPEG or PNG.'}
  finally{input.disabled=false;input.value=''}
 }
 input.onchange=()=>check(input.files[0])
 const canvas=document.createElement('canvas');canvas.width=2400;canvas.height=1800
 const ctx=canvas.getContext('2d'),pixels=ctx.createImageData(canvas.width,canvas.height)
 for(let i=0;i<pixels.data.length;i+=4){pixels.data[i]=Math.random()*255;pixels.data[i+1]=i%251;pixels.data[i+2]=128;pixels.data[i+3]=255}
 ctx.putImageData(pixels,0,0)
 input.disabled=true
 canvas.toBlob(file=>check(file,true),'image/jpeg',.78)
 </script></html>`)
}

// Exercise the published layout at phone and desktop widths without writing to the CMS.
if(process.env.CONTEXT==='deploy-preview'){
 write('dist/layout-check.html',`<!doctype html><html lang="en"><meta charset="utf-8"><title>Layout check</title>
 <style>body{font:16px system-ui;color:#081334}iframe{border:1px solid #ddd;height:800px}section{display:inline-block;vertical-align:top}</style>
 <h1>Solutions Path · Layout check</h1><div id="results"></div>
 <script type="module">
 const homepage=await (await fetch("/")).text()
 for(const width of [390,1440]){
  const section=document.createElement('section'),frame=document.createElement('iframe'),status=document.createElement('p')
  frame.width=width;frame.title=width+' px homepage';status.textContent=frame.title+' loading'
  frame.onload=async()=>{
   const doc=frame.contentDocument,w=frame.contentWindow
   const until=async fn=>{for(let i=0;i<160&&!fn();i++)await new Promise(done=>setTimeout(done,100))}
   await until(()=>doc.querySelector('#company'))
   await doc.fonts.ready
   const fits=doc.documentElement.scrollWidth<=width
   const email=['info','support','careers'].every(name=>doc.querySelector('footer a[href="mailto:'+name+'@solutionspathtechnology.com.np"]'))
   const profile=!!doc.querySelector('a[href="https://rautpradeep.com.np/"] svg')
   const atCompany=()=>doc.querySelector('nav a.active')?.hash==='#company'
   doc.querySelector('#company')?.scrollIntoView({behavior:'instant'})
   await until(atCompany)
   status.textContent=width+' px · '+Object.entries({fits,email,profile,scroll:atCompany()}).map(([name,ok])=>name+' '+(ok?'PASS':'FAIL')).join(' · ')
   w.scrollTo({top:0,behavior:'instant'})
  }
  frame.srcdoc=homepage
  section.append(status,frame);document.body.append(section)
 }
 </script></html>`)
}
