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

test('HTML carries only the verified workspace role and is never cached',async t=>{
 const original=global.fetch;t.after(()=>global.fetch=original)
 global.fetch=async(url,opt)=>Response.json({signedIn:true,admin:opt.headers.Authorization==='Bearer staff'})
 for(const role of ['client','staff']){
  const r=await request('/client.html','GET','__Host-sp='+role)
  assert.match(r.headers.get('cache-control'),/no-store/)
  assert.ok((await r.text()).includes('data-access="'+role+'"'))
 }
})
test('Recovery uses company callback, rejects cross-site requests and delegates password validation to Auth',async t=>{
 const original=global.fetch;t.after(()=>global.fetch=original)
 const calls=[]
 global.fetch=async(url,opts)=>{
  calls.push({url:new URL(url),opts})
  return opts.headers.Authorization==='Bearer expired'?Response.json({},{status:401}):Response.json({id:'hidden'})
 }
 const body=JSON.stringify({email:'example@example.org'})
 assert.equal((await request('/recover','POST','',body,'https://other.example')).status,403)
 assert.equal((await request('/reset-password','POST','',JSON.stringify({token:'fake',password:'short'}))).status,400)
 assert.equal(calls.length,0)
 assert.equal((await request('/recover','POST','',body)).status,200)
 assert.equal(calls[0].url.searchParams.get('redirect_to'),'https://solutionspathtechnology.com.np/login.html')
 const reset=token=>request('/reset-password','POST','',JSON.stringify({token,password:'long-test-example'}))
 assert.equal((await reset('expired')).status,400)
 const r=await reset('fixture')
 assert.deepEqual(await r.json(),{updated:true})
 assert.match(r.headers.get('set-cookie'),/Max-Age=0/)
 assert.equal(calls[2].opts.method,'PUT')
 assert.equal(calls[2].opts.headers.Authorization,'Bearer fixture')
 assert.equal(calls[2].url.pathname,'/auth/v1/user')
})
test('Robots and sitemap are scoped to production',()=>{
 const production=process.env.CONTEXT==='production'
 assert.equal(fs.existsSync('dist/sitemap.xml'),production)
 assert.equal(fs.readFileSync('dist/robots.txt','utf8').includes('Disallow: /'),!production)
 assert.equal(fs.readFileSync('dist/index.html','utf8').includes('rel="canonical"'),production)
})
test('Client profile only updates allowlisted personal fields with a signed-in cookie',async t=>{
 const old=global.fetch;t.after(()=>global.fetch=old)
 const payload=JSON.stringify({name:' User ',business:'Studio',email:'other@example.net',admin:true})
 assert.equal((await request('/api/profile')).status,401)
 assert.equal((await request('/api/profile','PUT','__Host-sp=user',payload,'https://other.example')).status,403)
 global.fetch=async(url,opt)=>{
  assert.match(url,/\/auth\/v1\/user$/)
  assert.equal(opt.headers.Authorization,'Bearer user')
  if(opt.method==='PUT')assert.deepEqual(JSON.parse(opt.body),{data:{sp_name:'User',sp_business:'Studio'}})
  return Response.json({email:'me@example.org',user_metadata:{sp_name:'User',sp_business:'Studio',secret:'excluded'}})
 }
 for(const method of ['GET','PUT']){
  const res=await request('/api/profile',method,'__Host-sp=user',method==='GET'?undefined:payload)
  assert.match(res.headers.get('cache-control'),/no-store/)
  assert.deepEqual(await res.json(),{name:'User',business:'Studio',email:'me@example.org'})
 }
})
test('Notification links preserve only valid request IDs through login',async()=>{
 const id='80000000-1234-4567-9123-123456781234'
 for(const path of ['inbox.html','client.html']){
  const response=await request('/'+path+'?request='+id+'&extra=private')
  assert.equal(response.headers.get('location'),'/login.html?next='+path+'&request='+id)
  const invalid=await request('/'+path+'?request=bad%26extra')
  assert.equal(invalid.headers.get('location'),'/login.html?next='+path)
 }
})
test('Short browser cache is restricted to successful anonymous homepage content',async t=>{
 const orig=global.fetch;t.after(()=>global.fetch=orig)
 global.fetch=async()=>Response.json({})
 const path='/content.json?published=1'
 const res=await request(path)
 assert.equal(res.headers.get('cache-control'),'private, max-age=30')
 assert.equal(res.headers.get('vary'),'Cookie')
 for(const r of [await request('/content.json'),await request(path,'GET','__Host-sp=staff'),await request('/session')])
  assert.match(r.headers.get('cache-control'),/no-store/)
 global.fetch=async()=>new Response(null,{status:503})
 assert.match((await request(path)).headers.get('cache-control'),/no-store/)
})
