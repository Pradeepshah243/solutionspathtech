import {createHash} from 'node:crypto'
import http from 'node:http'
import authRoute from './portal-edge.mjs'
import fs from 'node:fs'
import {check,published,amend} from './policy.mjs'
import {base,pub} from './project.mjs'
const {PORT=3000,RENDER_EXTERNAL_URL,APP_ORIGIN}=process.env
const origin=APP_ORIGIN||RENDER_EXTERNAL_URL||'http://localhost:3000'
const hosted=process.env.RENDER==='true'||!!RENDER_EXTERNAL_URL
if(hosted&&!origin.startsWith('https://'))throw Error('HTTPS origin required')
if(!origin.match(/^https:\/\/[^/]+$|^http:\/\/localhost:\d+$/))throw Error('Check APP_ORIGIN')
const defaults=JSON.parse(fs.readFileSync('defaults.json'))
const assets=new Set(fs.readdirSync('web')), mime={js:'text/javascript',css:'text/css',svg:'image/svg+xml',html:'text/html',webp:'image/webp',png:'image/png',ttf:'font/ttf'}
const tags=new Map([...assets].filter(k=>/\.(js|css|webp|png|svg|ttf)$/.test(k)).map(k=>[k,'"'+createHash('sha256').update(fs.readFileSync('web/'+k)).digest('hex')+'"']))
const cookie=origin.startsWith('https:')?'__Host-sp':'sp'
async function backend(path,token,method='GET',body,extra={}){
 const headers={apikey:pub,...extra}
 if(token)headers.Authorization='Bearer '+token
 return fetch(base+'/functions/v1/sp-portal'+path,{method,body,headers,signal:AbortSignal.timeout(45000)})
}
function limited(req){
 return (async()=>{let n=0,a=[];for await(const b of req){n+=b.length;check(n<=21100000,413);a.push(b)}return Buffer.concat(a)})()
}
export const server=http.createServer(async(req,res)=>{
 const path=new URL(req.url,origin).pathname,method=req.method,get=method==='GET'
 res.setHeader('X-Robots-Tag','noindex, nofollow')
 res.setHeader('Referrer-Policy','same-origin')
 res.setHeader('Cache-Control','no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('X-Frame-Options','DENY')
 function send(v,status=200,type='application/json'){
  res.writeHead(status,{'Content-Type':type});res.end(Buffer.isBuffer(v)?v:JSON.stringify(v))
 }
 const redirect=loc=>{res.writeHead(303,{Location:loc});res.end()}
 try{
  if(get&&path==='/healthz')return send({ok:true})
  if(!get)check(req.headers.origin===origin,403)
  const file=path==='/'?'index.html':path.slice(1)
  const portal=['client.html','admin.html','inbox.html'].includes(file)
  if(get&&tags.has(file)){
   const etag=tags.get(file)
   res.setHeader('ETag',etag)
   res.setHeader('Cache-Control',/\.(ttf|webp|png|svg)$/.test(file)?'public, max-age=86400':'public, no-cache')
   if(req.headers['if-none-match']===etag){res.writeHead(304);res.end();return}
  }
  if(get&&assets.has(file)&&!portal)return send(fs.readFileSync('web/'+file),200,mime[file.split('.').pop()]||'text/plain')
  const token=req.headers.cookie?.split('; ').find(s=>s.startsWith(cookie+'='))?.slice(cookie.length+1)
  const set=(t,seconds)=>res.setHeader('Set-Cookie',cookie+'='+t+'; HttpOnly; SameSite=Lax; Path=/; Max-Age='+seconds+(cookie==='sp'?'':'; Secure'))
  if(method==='POST'&&['/recover','/reset-password'].includes(path)){
   const body=await limited(req)
   check(body.length<=8192,413)
   const r=await authRoute(new Request(origin+path,{method,headers:{origin,'content-type':req.headers['content-type']||''},body}))
   if(r.ok&&path==='/reset-password')set('',0)
   return send(await r.json(),r.status)
  }
  async function authError(r){
   const error=await r.json().catch(()=>({}))
   if(r.status===429)return send({code:'limited'},429)
   if(error.code==='email_not_confirmed')return send({code:'unconfirmed'},403)
   if(error.code==='weak_password')return send({code:'weak_password'},400)
   return send({code:'failed'},r.status>=500?502:400)
  }
  if((path==='/register'||path==='/resend')&&method==='POST'){
   const {email,password}=JSON.parse(await limited(req))
   const resend=path==='/resend'
   check(typeof email==='string'&&email.trim()&&email.length<=254)
   if(!resend)check(typeof password==='string'&&password.length>=12&&password.length<1024)
   const r=await fetch(base+'/auth/v1/'+(resend?'resend':'signup')+'?redirect_to='+encodeURIComponent(origin+'/login.html'),{method,headers:{apikey:pub,'Content-Type':'application/json'},body:JSON.stringify(resend?{type:'signup',email:email.trim()}:{email:email.trim(),password})})
   if(!r.ok)return authError(r)
   return send({submitted:true})
  }
  if(path==='/session'&&method==='POST'){
   const {email,password}=JSON.parse(await limited(req))
   check(typeof email==='string'&&typeof password==='string'&&password.length<1024)
   const r=await fetch(base+'/auth/v1/token?grant_type=password',{method,headers:{apikey:pub,'Content-Type':'application/json'},body:JSON.stringify({email,password})})
   if(!r.ok)return authError(r)
   const a=await r.json();check(a.access_token&&a.user?.id,401);const info=await backend('/session',a.access_token)
   check(info.ok,401)
   const session=await info.json();check(session.signedIn,401)
   set(a.access_token,Math.min(3600,a.expires_in))
   return send(session)
  }
  if(path==='/session'&&method==='DELETE'){set('',0);return send({signedOut:true})}
  if(path==='/api/profile'){
   const r=await authRoute(new Request(origin+path,{method,headers:{origin,cookie:token?'__Host-sp='+token:'','content-type':req.headers['content-type']||''},body:get?undefined:await limited(req)}))
   return send(await r.json(),r.status)
  }
  if(portal||path==='/defaults.json'){
   const session=token?await backend('/session',token):null
   const {signedIn,admin}=session?.ok?await session.json():{}
   if(path==='/defaults.json'&&get)return send(admin?defaults:published(defaults))
   const ref=new URL(req.url,origin).searchParams.get('request')
  const suffix=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(ref)?'&request='+ref:''
   if(!signedIn)return redirect('/login.html?next='+file+suffix)
   if(file!=='client.html'&&!admin)return redirect('/login.html?next='+file+suffix+'&reason=staff')
   return send(fs.readFileSync('web/'+file),200,mime.html)
  }
  check(['/content.json','/session','/api/dashboard'].includes(path)||/^\/api\/requests(?:\/[a-f0-9-]{36})?$/.test(path),404)
  const headers={}
  for(const k of ['content-type','x-revision'])if(req.headers[k])headers[k]=req.headers[k]
  const r=await backend(path,token,method,get?undefined:await limited(req),headers)
  if(r.status===401&&get&&path==='/session'){set('',0);return send({signedIn:false,admin:false})}
  for(const k of ['x-revision','content-disposition'])if(r.headers.has(k))res.setHeader(k,r.headers.get(k))
  return send(Buffer.from(await r.arrayBuffer()),r.status,r.headers.get('content-type')||'application/json')
 }catch(e){send({error:'Request failed'},e.status|| (e instanceof SyntaxError?400:500))}
}).listen(Number(PORT),hosted?'0.0.0.0':'127.0.0.1')
