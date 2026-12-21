import {base,pub} from './project.mjs'
export const config={path:['/admin','/admin.html','/client','/client.html','/inbox','/inbox.html','/session','/register','/resend','/recover','/reset-password','/api/*','/content.json','/healthz']}
export default async function portal(req){
 const {origin,pathname:path}=new URL(req.url)
 const method=req.method,get=method==='GET',key='__Host-sp'
 const token=(req.headers.get('cookie')||'').split(/;\s*/).find(s=>s.startsWith(key+'='))?.slice(key.length+1)
 const out=new Headers({'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','X-Frame-Options':'DENY','X-Robots-Tag':'noindex, nofollow'})
 const json=(data,status=200)=>Response.json(data,{status,headers:out})
 const fail=(status=400,code='failed')=>json({code},status)
 const redirect=to=>{out.set('location',to);return new Response(null,{headers:out,status:303})}
 const cookie=(value,seconds)=>out.set('Set-Cookie',key+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+seconds)
 const call=(url,bearer,verb='GET',body,headers={})=>{
  headers.apikey=pub
  if(bearer)headers.Authorization='Bearer '+bearer
  return fetch(base+url,{method:verb,body,headers,redirect:'error',signal:AbortSignal.timeout(35000)})
 }
 const session=t=>call('/functions/v1/sp-portal/session',t)
 try{
  if(!get&&req.headers.get('origin')!==origin)return fail(403)
  if(path==='/healthz'&&get)return json({ok:true,platform:'netlify'})
  const page=path.match(/^\/(admin|client|inbox)(?:\.html)?$/)?.[1]
  if(page){
   if(!get)return fail(405)
   const ref=new URL(req.url,origin).searchParams.get('request')
  const suffix=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(ref)?'&request='+ref:''
   const login='/login.html?next='+page+'.html'+suffix
   if(!token)return redirect(login)
   const r=await session(token)
   if(r.status===401){cookie('',0);return redirect(login)}
   if(!r.ok)return fail(502)
   const user=await r.json()
   if(!user.signedIn)return redirect(login)
   if(page!=='client'&&!user.admin)return redirect(login+'&reason=staff')
   out.set('Content-Type','text/html; charset=utf-8')
   return new Response(pages[page].replace('<body ', '<body data-access="'+(user.admin?'staff':'client')+'" '),{headers:out})
  }
  if(path==='/session'&&method==='DELETE'){cookie('',0);return json({signedOut:true})}
  if(method==='POST'&&['/recover','/reset-password'].includes(path)){
   if(!req.headers.get('content-type')?.includes('application/json')||Number(req.headers.get('content-length'))>8192)return fail()
   const {email,password,token:recovery}=await req.json()
   const headers={'Content-Type':'application/json'}
   if(path==='/recover'){
    if(typeof email!=='string'||!email.trim()||email.length>254)return fail()
    const dest='https://solutionspathtechnology.com.np/login.html'
    const r=await call('/auth/v1/recover?redirect_to='+encodeURIComponent(dest),null,'POST',JSON.stringify({email:email.trim()}),headers)
    if(r.status===429)return fail(429,'limited')
    if(!r.ok&&r.status!==404)return fail(502)
    return json({submitted:true})
   }
   if(typeof recovery!=='string'||!recovery||recovery.length>6000||typeof password!=='string'||password.length<12||password.length>1023)return fail()
   const r=await call('/auth/v1/user',recovery,'PUT',JSON.stringify({password}),headers)
   if(!r.ok)return fail(r.status===422?422:400,r.status===422?'password_rejected':'expired')
   cookie('',0)
   return json({updated:true})
  }
  if(['/session','/register','/resend'].includes(path)&&method==='POST'){
   if(!req.headers.get('content-type')?.includes('application/json')||Number(req.headers.get('content-length'))>8192)return fail()
   const {email,password}=await req.json()
   const login=path==='/session',resend=path==='/resend'
   if(typeof email!=='string'||!email.trim()||email.length>254)return fail()
   if(!resend&&(typeof password!=='string'||password.length>1023||password.length<(login?1:12)))return fail()
   const route=login?'token?grant_type=password':(resend?'resend':'signup')+'?redirect_to='+encodeURIComponent(origin+'/login.html')
   const r=await call('/auth/v1/'+route,null,'POST',JSON.stringify(resend?{email:email.trim(),type:'signup'}:{email:email.trim(),password}),{'Content-Type':'application/json'})
   const a=await r.json()
   if(!r.ok){
    if(r.status===429)return fail(429,'limited')
    if(a.code==='email_not_confirmed')return fail(403,'unconfirmed')
    if(a.code==='weak_password')return fail(400,'weak_password')
    if(a.code==='invalid_credentials')return fail(400,'invalid_credentials')
    return fail(r.status>=500?502:400)
   }
   if(!login)return json({submitted:true})
   if(!a.access_token||!a.user?.id||!(a.expires_in>0))return fail(401)
   const info=await session(a.access_token)
   if(!info.ok)return fail(502)
   const user=await info.json()
   if(!user.signedIn)return fail(401)
   cookie(a.access_token,Math.min(3600,Math.floor(a.expires_in)))
   return json({signedIn:true,admin:!!user.admin})
  }
  if(path==='/api/profile'){
   if(!token)return fail(401)
   if(!['GET','PUT'].includes(method))return fail(405)
   let body
   if(!get){
    if(!req.headers.get('content-type')?.includes('application/json')||Number(req.headers.get('content-length'))>2048)return fail()
    const {name,business}=await req.json()
    if(typeof name!=='string'||!name.trim()||name.length>70||typeof business!=='string'||business.length>70)return fail()
    body=JSON.stringify({data:{sp_name:name.trim(),sp_business:business.trim()}})
   }
   const r=await call('/auth/v1/user',token,method,body,{'Content-Type':'application/json'})
   if(!r.ok)return fail(r.status===401||r.status===403?401:502)
   const u=await r.json(),m=u.user_metadata||{}
   return json({email:u.email,name:typeof m.sp_name==='string'?m.sp_name:'',business:typeof m.sp_business==='string'?m.sp_business:''})
  }
  if(path==='/session'&&get&&!token)return json({signedIn:false,admin:false})
  if(!(get&&['/session','/api/dashboard'].includes(path)||path==='/content.json'&&['GET','PUT'].includes(method)||/^\/api\/requests(?:\/[a-f0-9-]{36})?$/.test(path)&&['GET','POST','PUT','DELETE'].includes(method)))return fail(404)
  if(!token&&!(get&&path==='/content.json'))return fail(401)
  if(Number(req.headers.get('content-length'))>21100000)return fail(413)
  const headers={}
  for(const k of ['content-type','x-revision'])if(req.headers.has(k))headers[k]=req.headers.get(k)
  const r=await call('/functions/v1/sp-portal'+path,token,method,get?undefined:req.body,headers)
  if(r.status===401&&get&&path==='/session'){cookie('',0);return json({signedIn:false,admin:false})}
  for(const k of ['content-type','content-disposition','x-revision'])if(r.headers.has(k))out.set(k,r.headers.get(k))
  // Only the anonymous homepage copy may be reused by this browser.
  if(get && path==='/content.json' && !token && r.status===200 && new URL(req.url).search==='?published=1'){
   out.set('Cache-Control','private, max-age=30')
   out.set('Vary','Cookie')
  }
  return new Response(r.body,{status:r.status,headers:out})
 }catch(e){return fail(e instanceof SyntaxError?400:502)}
}
