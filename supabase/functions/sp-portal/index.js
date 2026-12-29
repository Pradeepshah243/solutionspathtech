import {scheduleNotice} from './notifications.js'
import {isDeepStrictEqual} from 'node:util'
import {Buffer} from 'node:buffer'
import {check,published,amend} from './policy.mjs'
const base=Deno.env.get('SUPABASE_URL'),secret=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
const required=['Brand','Home','Services','Products','Media','Company','Contact','Layout','Studio','Academy']
async function remote(path,method='GET',body,headers={}){
 const r=await fetch(base+path,{method,headers:{apikey:secret,Authorization:'Bearer '+secret,'Content-Type':'application/json',Prefer:'return=representation',...headers},body:body instanceof Buffer?body:JSON.stringify(body),signal:AbortSignal.timeout(30000)})
 check(r.ok,r.status===409?409:502)
 return r
}
const db=async(...args)=>(await remote(...args)).json()
const lookupOwner=id=>db('/auth/v1/admin/users/'+encodeURIComponent(id))
const unpack=({payload,id,created,revision})=>({...payload,id,created,revision})
const storage='/storage/v1/object/sp-briefs/'
const requests='/rest/v1/sp_requests'

async function limited(req){
 const data=Buffer.from(await req.arrayBuffer())
 check(data.length<=21100000,413)
 return data
}
export async function handle(req){
 const path=new URL(req.url).pathname.replace(/^\/(?:functions\/v1\/)?sp-portal(?=\/)/,'')
 const method=req.method,get=method==='GET'
 const headers=new Headers({'cache-control':'private, no-store','X-Content-Type-Options':'nosniff'})
 const res={setHeader:(k,v)=>headers.set(k,v)}
 function send(v,status=200,type='application/json'){
  headers.set('content-type',type)
  return new Response(Buffer.isBuffer(v)?v:JSON.stringify(v),{status,headers})
 }
 try{
  let uid=null,staff=false
  const auth=req.headers.get('authorization')
  if(auth){
   const r=await fetch(base+'/auth/v1/user',{headers:{apikey:secret,Authorization:auth}})
   check(r.ok,401)
   const user=await r.json()
   check(user.id&&user.email_confirmed_at&&!user.is_anonymous,401)
   uid=user.id
   const [cfg]=await db('/rest/v1/sp_admin_access?id=eq.1&select=user_id,email')
   staff=cfg?.user_id===uid&&cfg.email===user.email?.toLowerCase()
  }
  const view=row=>{
   const data=unpack(row)
   if(!staff&&data.invoiceHistory)data.invoiceHistory=data.invoiceHistory.map(({reason,...rest})=>rest)
   return data
  }
  if(path==='/session'&&get)return send({signedIn:!!uid,admin:staff})
  if(path==='/content.json'){
   if(get){
    const [row]=await db('/rest/v1/sp_content?id=eq.1')
    res.setHeader('x-revision',String(row?.revision||0))
    if(!row)return send(null)
    const value=row.body
    return send(staff?value:published(value))
   }
   check(staff&&method==='PUT',403)
   const rev=Number(req.headers.get('x-revision')),body=JSON.parse(await limited(req))
   check(Number.isSafeInteger(rev)&&rev>=0&&required.every(k=>body[k])&&Array.isArray(body.Company.People))
   // A retry is safe if the full document already matches. Keep other conflicts intact.
   const current=async()=> (await db('/rest/v1/sp_content?id=eq.1'))[0]
   const acknowledge=row=>{
    check(row && isDeepStrictEqual(row.body,body),409)
    return send({version:row.revision})
   }
   if(!rev){
    const existing=await current()
    if(existing)return acknowledge(existing)
   }
   try{
    const [saved]=await db('/rest/v1/sp_content'+(rev?'?id=eq.1&revision=eq.'+rev:''),rev?'PATCH':'POST',{id:1,revision:rev+1,body})
    if(saved)return send({version:saved.revision})
   }catch(e){if(e.status!==409)throw e}
   return acknowledge(await current())
  }
  check(uid,401)
  if(path==='/api/dashboard'){
   check(staff&&get,403)
   const clients=await db('/rest/v1/rpc/sp_verified_clients','POST',{})
   return send({clients})
  }
  const match=path.match(/^\/api\/requests(?:\/([0-9a-f-]{36}))?$/)
  check(match,404)
  const id=match[1],scope=staff?'':'&owner_id=eq.'+uid
  if(!id&&get){
   const items=[]
   for(;;){
    const part=await db(requests+'?order=created.desc,id.desc'+scope+'&limit=500&offset='+items.length)
    items.push(...part.map(view))
    if(part.length<500)break
   }
   return send(items)
  }
  if(!id&&method==='POST'){
   const form=await new Response(await limited(req),{headers:{'content-type':req.headers.get('content-type')}}).formData()
   const fields=JSON.parse(form.get('fields')),type=form.get('type'),f=form.get('attachment')
   check(['Projects','Advertising','Support','Careers','Academy'].includes(type)&&fields?.Name?.trim()&&fields.Email?.trim()&&fields.Details?.trim()&&Object.keys(fields).length<=12&&Object.entries(fields).every(([k,v])=>k.length<60&&typeof v==='string'&&v.length<=1000))
   const key=crypto.randomUUID(),file_key=f?uid+'/'+key:null
   delete fields.Attachment
   if(f){
    check(f.size<=20971520&&['image/png','image/jpeg','image/webp','application/pdf','video/mp4','video/quicktime'].includes(f.type),413)
    fields.Attachment=f.name.slice(0,200)
    await remote(storage+file_key,'POST',Buffer.from(await f.arrayBuffer()),{'Content-Type':f.type})
   }
   const [row]=await db(requests,'POST',{id:key,owner_id:uid,file_key,payload:{type,status:'New',fields}})
   scheduleNotice(null,row,staff,lookupOwner)
   return send(unpack(row),201)
  }
  check(id,405)
  const endpoint=requests+'?id=eq.'+id+scope
  const [row]=await db(endpoint);check(row,404)
  if(get){
   check(row.file_key,404);res.setHeader('Content-Disposition','attachment')
   return send(Buffer.from(await (await remote(storage+row.file_key)).arrayBuffer()),200,'application/octet-stream')
  }
  check(+req.headers.get('x-revision')===row.revision,409)
  const lock=endpoint+'&revision=eq.'+row.revision
  if(method==='DELETE'){
   check(staff,403);check(row.payload.quote?.state!=='Approved'&&!row.payload.invoiceNo,409);check(!row.payload.paidOn&&!row.payload.payments?.length,409);check((await db(lock,'DELETE')).length,409)
   if(row.file_key)await remote(storage+row.file_key,'DELETE')
   return send({removed:true})
  }
  check(method==='PUT',405)
  const payload=amend(row,JSON.parse(await limited(req)),uid,staff)
  const [saved]=await db(lock,'PATCH',{payload,revision:row.revision+1})
  check(saved,409)
  scheduleNotice(row.payload,saved,staff,lookupOwner)
  return send(view(saved))
 }catch(e){return send({error:'Request failed'},e.status|| (e instanceof SyntaxError?400:500))}
}

