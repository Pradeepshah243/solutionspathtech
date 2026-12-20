import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import portal from './netlify/edge-functions/portal.js'
const origin='https://sample.netlify.app'
const request=(path,method='GET',cookie='',body,source=origin)=>portal(new Request(origin+path,{method,body,headers:{origin:source,cookie,...(typeof body==='string'?{'content-type':'application/json'}:{})}}))
test('Private HTML is not in the static output',()=>{
 for(const name of ['admin.html','client.html','inbox.html','private.json','server.mjs','.env'])assert.ok(!fs.existsSync('dist/'+name))
 assert.ok(fs.existsSync('dist/index.html'))
})
test('Signed out visitors are redirected and private API requests denied',async()=>{
 for(const path of ['/admin','/admin.html','/inbox','/client.html'])assert.equal((await request(path)).status,303)
 assert.equal((await request('/api/requests')).status,401)
 assert.equal((await request('/session','DELETE','',null,'https://other.example')).status,403)
})
test('Login creates a host-only cookie, authorizes admin and keeps client separate',async t=>{
 const orig=global.fetch;t.after(()=>global.fetch=orig)
 global.fetch=async(url,opt)=>url.includes('grant_type=password')?Response.json({user:{id:'a'},access_token:'fixture',expires_in:3600}):Response.json({signedIn:true,admin:opt.headers.Authorization==='Bearer fixture'})
 const r=await request('/session','POST','',JSON.stringify({email:'user@example.test',password:'fixture'}))
 assert.deepEqual(await r.json(),{signedIn:true,admin:true})
 const cookie=r.headers.get('set-cookie')
 assert.match(cookie,/Secure; HttpOnly; SameSite=Lax/)
 assert.match(await (await request('/admin.html','GET',cookie.split(';')[0])).text(),/Opening your workspace/)
 assert.equal((await request('/admin.html','GET','__Host-sp=client')).headers.get('location'),'/login.html?next=admin.html&reason=staff')
 assert.equal((await request('/client.html','GET','__Host-sp=client')).status,200)
 assert.equal((await request('/inbox.html','GET','__Host-sp=client')).headers.get('location'),'/login.html?next=inbox.html&reason=staff')
})
test('20 MiB multipart passes through and attachment returns as a stream',async t=>{
 const orig=global.fetch;t.after(()=>global.fetch=orig)
 const size=20*1024*1024
 const body=new FormData()
 body.set('attachment',new Blob([new Uint8Array(size)],{type:'application/pdf'}),'fixture.pdf')
 global.fetch=async(url,opt)=>{
  const f=await new Response(opt.body,{headers:opt.headers}).formData()
  assert.equal(f.get('attachment').size,size)
  return new Response(f.get('attachment').stream(),{headers:{'content-disposition':'attachment','x-revision':'12'}})
 }
 const r=await request('/api/requests','POST','__Host-sp=test',body)
 assert.equal(r.headers.get('x-revision'),'12')
 assert.equal((await r.arrayBuffer()).byteLength,size)
})
