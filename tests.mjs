import test from 'node:test'
import assert from 'node:assert/strict'
import {amend,published} from './policy.mjs'
import fs from 'node:fs'
const data=JSON.parse(fs.readFileSync('defaults.json'))
const row={owner_id:'a',payload:{status:'Under review',type:'Projects',fields:{Name:'A'},quote:{amount:'5000',scope:'Website',state:'Awaiting review'}}}
const accept={...row.payload,status:'In progress',quote:{...row.payload.quote,state:'Approved'}}
const client=(patch,id='a')=>amend(row,patch,id,false)
test('Only leadership returned to visitors',()=>{assert.deepEqual(published(data).Company.People.map(p=>p.Name),['Pradeep Raut','Suraj Kumar Sah']);assert.equal(data.Company.People.length,2)})
test('Reject another account',()=>assert.throws(()=>client(accept,'b')))
test('Reject status edits by client',()=>assert.throws(()=>client({...row.payload,status:'Completed'})))
test('Reject client price edits',()=>assert.throws(()=>client({...accept,quote:{...accept.quote,amount:1}})))
test('Reject admin approval',()=>assert.throws(()=>amend(row,accept,'boss',true)))
test('Owner can accept original quote',()=>assert.deepEqual(client(accept),accept))
test('No approved quote rewrite',()=>assert.throws(()=>amend({...row,payload:accept},row.payload,'boss',true)))
test('Message role derived from actor',()=>assert.equal(client({...row.payload,notes:[{text:'ok',who:'Studio'}]}).notes[0].who,'Client'))
test('Studio can send an estimate',()=>assert.equal(amend(row,{...row.payload,quote:{...row.payload.quote,amount:'2000'}},'boss',true).quote.amount,'2000'))
test('Existing messages cannot be erased',()=>assert.throws(()=>amend({...row,payload:{...row.payload,notes:[{who:'Client',text:'hi'}]}},row.payload,'boss',true)))
test('HTTP session, portals, CMS and brief permissions with a simulated Supabase service',async t=>{
 const admin='aaaabbbb-2222-4444-8888-111111111111'
 Object.assign(process.env,{PORT:'0',APP_ORIGIN:'http://localhost:3000',SUPABASE_URL:'https://fixture.supabase.co',SUPABASE_SECRET_KEY:'fixture',SUPABASE_PUBLISHABLE_KEY:'public',ADMIN_USER_ID:admin})
 delete process.env.RENDER;delete process.env.RENDER_EXTERNAL_URL
 const real=global.fetch
 const records=[]
 global.fetch=async(url,opts)=>{
  const u=new URL(url)
  assert.equal(u.hostname,'fixture.supabase.co')
  if(u.pathname==='/auth/v1/token'){
   const {email}=JSON.parse(opts.body)
   return Response.json({access_token:email,expires_in:3600,user:{id:email}})
  }
  if(u.pathname==='/auth/v1/user')return Response.json({id:opts.headers.Authorization.split(' ')[1]})
  if(u.pathname==='/rest/v1/sp_requests'){
   if(opts.method==='POST'){
    records.push({...JSON.parse(opts.body),revision:1})
    return Response.json(records)
   }
   return Response.json(records.filter(r=>!u.searchParams.has('owner_id')||u.searchParams.get('owner_id')==='eq.'+r.owner_id))
  }
  if(u.pathname.startsWith('/storage/v1/object/sp-briefs/'))return new Response('sample')
  throw Error('unexpected path')
 }
 const mock=global.fetch
 global.Deno={env:{get:key=>key==='SUPABASE_URL'?'https://fixture.supabase.co':'test'}}
 const {handle}=await import('./supabase/functions/sp-portal/index.js')
 global.fetch=async(url,opts)=>{
  const u=new URL(url)
  if(u.pathname.startsWith('/functions/v1/'))return handle(new Request(url,opts))
  if(u.pathname==='/rest/v1/rpc/sp_verified_clients')return Response.json(1)
  if(u.pathname==='/rest/v1/sp_admin_access')return Response.json([{user_id:admin,email:'owner@example.test'}])
  if(u.pathname==='/auth/v1/user'){
   const id=opts.headers.Authorization.split(' ')[1]
   return Response.json({id,email_confirmed_at:id==='unverified'?null:'2026-01-01',email:id===admin?'owner@example.test':'client@example.test'})
  }
  if(u.pathname==='/auth/v1/resend'){
   assert.deepEqual(JSON.parse(opts.body),{email:'admin@example.org',type:'signup'})
   return Response.json({})
  }
  if(u.pathname==='/auth/v1/signup')return Response.json({code:'over_email_send_rate_limit'},{status:429})
  if(u.pathname==='/auth/v1/token'&&JSON.parse(opts.body).email==='pending@example.org')return Response.json({code:'email_not_confirmed'},{status:400})
  if(u.pathname==='/auth/v1/token')return mock('https://fixture.supabase.co'+u.pathname,opts)
  return mock(url,opts)
 }
 const {server}=await import('./server.mjs')
 t.after(()=>{global.fetch=real;server.close()})
 if(!server.listening)await new Promise(r=>server.once('listening',r))
 const request=(path,cookie='',method='GET',body)=>real('http://127.0.0.1:'+server.address().port+path,{method,body,redirect:'manual',headers:{origin:process.env.APP_ORIGIN,cookie}})
 assert.equal((await request('/healthz')).status,200)
 assert.equal((await request('/private.json')).status,404)
 assert.equal((await request('/server.mjs')).status,404)
 const login=async email=>(await request('/session','','POST',JSON.stringify({email,password:'fixture'}))).headers.get('set-cookie').split(';')[0]
 assert.equal((await request('/session','','POST',JSON.stringify({email:'unverified',password:'test'}))).status,401)
 const payload=JSON.stringify({email:'admin@example.org',password:'fixture-only-example'})
 assert.equal((await request('/register','','POST',payload)).status,429)
 assert.equal((await request('/resend','','POST',payload)).status,200)
 assert.equal((await request('/session','','POST',JSON.stringify({email:'pending@example.org',password:'fixture'}))).status,403)
 const a=await login('a'),b=await login('b'),boss=await login(admin)
 assert.equal((await request('/admin.html')).status,303)
 assert.equal((await request('/admin.html',a)).headers.get('location'),'/login.html?next=admin.html&reason=staff')
 assert.equal((await request('/admin.html',boss)).status,200)
 assert.equal((await request('/api/dashboard',a)).status,403)
 assert.equal((await request('/api/dashboard')).status,401)
 assert.deepEqual(await (await request('/api/dashboard',boss)).json(),{clients:1})
 assert.equal((await request('/content.json',a,'PUT','{}')).status,403)
 assert.equal((await request('/api/requests')).status,401)
 const f=new FormData()
 f.set('type','Projects');f.set('fields',JSON.stringify({Name:'Client',Email:'example@example.org',Details:'Brief'}))
 f.set('attachment',new Blob(['sample'],{type:'application/pdf'}),'test.pdf')
 const response=await request('/api/requests',a,'POST',f)
 assert.equal(response.status,201)
 const path='/api/requests/'+(await response.json()).id
 assert.equal((await request(path,b)).status,404)
 assert.equal((await request(path,a)).status,200)
 assert.equal((await request(path,boss)).status,200)
 assert.deepEqual(await (await request('/api/requests',b)).json(),[])
 assert.equal((await request('/session',a,'DELETE')).headers.get('set-cookie').includes('Max-Age=0'),true)
})
import {report} from './web/overview.js'
const now='2026-12-18T18:30:00Z'
const ticket={...accept,id:'one',created:now,fields:{Name:'A'},type:'Projects'}
test('Approved amounts remain separate from received revenue',()=>{
 const x=report([ticket,{...ticket,type:'Advertising',id:'two',status:'Completed'}],now)
 assert.equal(x.ads.length,1);assert.equal(x.projects.length,1);assert.equal(x.approved.length,2);assert.equal(x.months.at(-1).revenue,0)
})
test('Monthly receipts and requests use Nepal time',()=>{
 const x=report([{...ticket,created:'2026-11-30T18:20:00Z',paidOn:'2026-12-01'}],now)
 assert.equal(x.months.at(-1).requests,1);assert.equal(x.months.at(-1).revenue,5000)
})
test('Client cannot mark paid',()=>assert.throws(()=>amend({...row,payload:ticket},{...ticket,paidOn:'2026-01-01'},'a',false)))
test('Unapproved quote cannot be marked paid',()=>assert.throws(()=>amend(row,{...row.payload,paidOn:'2026-01-01'},'boss',true)))
test('Only valid receipt dates can be recorded or cleared',()=>{
 const change=paidOn=>amend({...row,payload:ticket},{...ticket,paidOn},'boss',true)
 assert.throws(()=>change('2024-02-31'));assert.throws(()=>change('2099-01-01'))
 const paid=change('2024-02-02')
 assert.equal(paid.paidOn,'2024-02-02')
 assert.equal(amend({...row,payload:paid},{...paid,paidOn:null},'boss',true).paidOn,undefined)
})
test('New client notes trigger a notification, studio notes do not',()=>{
 const x=report([{...ticket,quote:null,notes:[{who:'Client',text:'hi'},{who:'Studio',text:'hello'}]}],now)
 assert.equal(x.events.length,1);assert.equal(x.events[0].text,'hi')
})

import {price,ledger,docNo} from './web/billing.js'
const calc=price([{name:'Design',qty:2,rate:'500.25'},{name:'Code',qty:1,rate:'2000'}],'100.50','13')
const item={...row,id:'11112222-3333-4444-5555-666677778888'}
const sent=amend(item,{...item.payload,quote:{...calc,scope:'Website',state:'Awaiting review'}},'boss',true)
const signed=amend({...item,payload:sent},{...sent,quote:{...sent.quote,state:'Approved'},status:'In progress'},'a',false)
const pay=(d,amount,date='2024-02-02',staff=true)=>amend({...item,payload:d},{...d,payment:{amount,method:'Bank',date}},'a',staff)
const partial=pay(signed,'1000.25')
test('VAT on discounted lines',()=>assert.equal(sent.quote.amount,'3277.00'))
test('Payment totals',()=>assert.equal(ledger(partial).due,227675))
test('Exact final installment',()=>assert.equal(ledger(pay(partial,'2276.75')).state,'Paid'))
test('Reject excess',()=>assert.throws(()=>pay(partial,'2276.76')))
test('Reject forged client payment',()=>assert.throws(()=>pay(signed,'1','2024-01-01',false)))
test('Reject changes to payment history',()=>assert.throws(()=>amend({...item,payload:partial},{...partial,payments:[]},'boss',true)))
test('Reject future payment',()=>assert.throws(()=>pay(signed,'1','2099-12-31')))
test('No pending payments',()=>assert.throws(()=>pay(sent,'1')))
test('Stable invoice reference',()=>assert.equal(docNo({...partial,id:item.id},true),docNo({...signed,id:item.id},true)))
test('Monthly receipts only',()=>assert.equal(report([{...pay(partial,'2276.75','2024-03-03'),created:'2024-01-01'}],Date.parse('2024-03-15')).months.at(-1).revenue,2276.75))

import {documentDate,invoiceSummary,matchInvoice,today} from './web/billing.js'
test('Approval date persists through instalments and older invoices label generation date',()=>{
 assert.equal(signed.invoiced,today())
 assert.deepEqual(documentDate(partial,true),{label:'Approval date',date:signed.invoiced})
 assert.deepEqual(documentDate(ticket,true),{label:'PDF generated (NPT)',date:today()})
 assert.equal(documentDate(sent,false).date,sent.quote.issued)
})
test('Invoice balances exclude pending quotes and include each payment once',()=>{
 const full=pay(partial,'2276.75')
 assert.deepEqual(invoiceSummary([sent,signed,partial,full]),{total:983100,paid:427725,due:555375})
})
test('Invoice lookup by reference, client, and exact payment state',()=>{
 const d={...partial,id:item.id,fields:{Name:'Test Client'}}
 assert.ok(matchInvoice(d,'inv-11112222','Partially paid'))
 assert.ok(matchInvoice(d,'client',''))
 assert.ok(!matchInvoice(d,'','Paid'))
 assert.ok(!matchInvoice(sent,'',''))
})

test('Fiscal invoice number follows the persisted record, including after payment',()=>{
 const d={...signed,id:item.id,invoiceNo:'SPT-INV-2083-84-0002',fields:{Name:'Sample'}}
 assert.equal(docNo(d,true),d.invoiceNo)
 assert.equal(docNo({...pay(d,'100.00'),id:d.id},true),d.invoiceNo)
 assert.ok(matchInvoice(d,'INV-111122223333',''))
 assert.ok(matchInvoice(d,'2083-84-0002',''))
 assert.equal(docNo(d,false),'QT-111122223333-R1')
 assert.equal(docNo({...d,invoiceNo:'SPT-INV-2084-85-10000'},true),'SPT-INV-2084-85-10000')
})

import {fiscalYear,canTrash} from './web/billing.js'
const adjust=(d,kind,amount,admin=true,reason='Duplicate')=>amend({...item,payload:d},{invoiceAction:{kind,amount,method:'Bank',reason}},'a',admin)
test('Folder follows issued number and not a later payment',()=>{
 assert.equal(fiscalYear({invoiceNo:'SPT-INV-2083-84-0002'}),'2083/84')
 assert.equal(fiscalYear({}),'Earlier records')
})
test('Trash and restore preserve invoice number, quote and enquiry',()=>{
 const a={...signed,invoiceNo:'SPT-INV-2083-84-0001'}
 const b=adjust(a,'trash')
 assert.equal(ledger(b).state,'Trash');assert.equal(ledger(b).due,0)
 assert.throws(()=>pay(b,'1'));assert.throws(()=>adjust(b,'trash'))
 const c=adjust(b,'restore')
 assert.equal(ledger(c).due,327700);assert.equal(c.invoiceNo,a.invoiceNo)
 assert.deepEqual(c.quote,a.quote);assert.deepEqual(c.fields,a.fields)
 assert.equal(c.invoiceHistory.length,2)
})
test('Cancellation keeps history and blocks new payments',()=>{
 const d=adjust(signed,'cancel')
 assert.equal(ledger(d).state,'Cancelled')
 assert.throws(()=>pay(d,'1'))
 assert.throws(()=>adjust(d,'cancel'));assert.throws(()=>adjust(d,'return','1'))
 assert.equal(ledger(adjust(adjust(d,'trash'),'restore')).state,'Cancelled')
})
test('Adjustments require staff, a reason and approval',()=>{
 for(const kind of ['trash','cancel','restore','return','refund'])assert.throws(()=>adjust(signed,kind,'1',false))
 assert.throws(()=>adjust(sent,'cancel'));assert.throws(()=>adjust(signed,'trash',undefined,true,'  '))
 assert.throws(()=>adjust(partial,'cancel'));assert.throws(()=>adjust(partial,'trash'))
 assert.throws(()=>adjust(signed,'return','3277.01'))
})
test('Return first reduces debt then tracks refunds without transferring funds',()=>{
 const a=adjust(partial,'return','1000.00')
 assert.equal(ledger(a).due,127675);assert.equal(ledger(a).refundDue,0)
 const b=adjust(a,'return','1500')
 assert.equal(ledger(b).net,77700);assert.equal(ledger(b).refundDue,22325)
 assert.throws(()=>adjust(b,'refund','223.26'))
 const c=adjust(b,'refund','23.25')
 assert.equal(ledger(c).refundDue,20000)
 const d=adjust(c,'refund','200')
 assert.equal(ledger(d).state,'Paid')
 assert.equal(ledger(d).paid,77700);assert.equal(canTrash(d),false)
 const e=adjust(adjust(d,'return','777'),'refund','777')
 assert.equal(ledger(e).state,'Returned');assert.ok(canTrash(e))
 assert.equal(ledger(e).paid,0)
 assert.throws(()=>adjust(e,'refund','1'))
 assert.equal(report([{...e,created:'2024-02-02'}],Date.parse(today()+'T04:00Z')).months.at(-1).revenue,-1000.25)
})
test('History survives subsequent edits and cannot be set by a client',()=>{
 const a=adjust(signed,'return','1')
 const b=amend({...item,payload:a},{...a,invoiceHistory:[],trashed:true,cancelled:true},'a',false)
 assert.deepEqual(b,a)
 assert.equal(ledger(pay(a,'3276')).state,'Paid')
})

test('Invoice CSV protects formula-like names and preserves adjusted balances',async()=>{
 const vm=await import('node:vm')
 const src=(await import('node:fs')).readFileSync('web/routes.js','utf8')
 const csv=vm.runInNewContext(src.slice(src.indexOf('function invoiceCSV('),src.indexOf('function book('))+'\ninvoiceCSV',{...await import('./web/billing.js'),topic:d=>d.type})
 const file=csv([{id:'abc',invoiceNo:'SPT-INV-2083-84-0001',type:'Web, mobile',fields:{Name:' =SUM(1,2)'},quote:{state:'Approved',amount:'5000'},payments:[{amount:'1250.25'}],invoiceHistory:[{kind:'return',amount:'100'}]}])
 assert.ok(file.includes("' =SUM(1,2)"))
 assert.ok(file.includes('"2083/84"'))
 assert.ok(file.endsWith('"4900.00","1250.25","3649.75","0.00"'))
})

test('CMS compresses large encoded images before rejecting a small source',async t=>{
 const {preparePhoto}=await import('./web/editor.js')
 let attempts=0,closed=false
 t.after(()=>{delete global.document;delete global.createImageBitmap})
 global.createImageBitmap=async()=>({width:3000,height:2000,close(){closed=true}})
 global.document={createElement:()=>({getContext:()=>({drawImage(){},fillRect(){}}),toDataURL(){attempts++;return 'data:image/webp;base64,'+(this.width>1100?'a'.repeat(1500000):'abcd')}})}
 assert.equal(await preparePhoto({size:1000000},1400),'data:image/webp;base64,abcd')
 assert.equal(attempts,4)
 assert.equal(closed,true)
})

test('Team profile shows only supplied, valid website and platform links',async()=>{
 const {profileURL,profileIcons,platforms}=await import('./web/social.js')
 assert.equal(profileURL('Website','example.org'),'https://example.org/')
 assert.equal(profileURL('Facebook','https://facebook.com.example.org/page'),'')
 assert.equal(profileURL('Instagram','https://instagram.com@other.test/abc'),'')
 assert.equal(profileURL('Website','javascript:alert(1)'),'')
 assert.equal(profileURL('Website','data:text/html,Hello'),'')
 assert.equal(profileURL('X','twitter.com/test'),'https://twitter.com/test')
 assert.equal(profileIcons({Name:'User'},String),'')
 const icons=profileIcons({Name:'User',Website:'example.org',LinkedIn:'linkedin.com/in/test',GitHub:'https://example.org'},String)
 assert.equal(icons.match(/<svg/g).length,2)
 assert.equal(platforms.length,8)
 assert.match(icons,/noopener noreferrer/)
})
test('JPEG fallback for browsers that encode WebP as PNG',async t=>{
 const {preparePhoto}=await import('./web/editor.js')
 t.after(()=>{delete global.document;delete global.createImageBitmap})
 global.createImageBitmap=async()=>({width:4032,height:3024,close(){}})
 let canvas
 global.document={createElement:()=>canvas={getContext:()=>({drawImage(){},fillRect(){}}),toDataURL(format){return format==='image/webp'?'data:image/png;base64,'+'A'.repeat(1600000):'data:image/jpeg;base64,abcd'}}}
 assert.equal(await preparePhoto({type:'image/jpeg',size:1000000},900,360000),'data:image/jpeg;base64,abcd')
 assert.equal(canvas.width,900)
 assert.equal(canvas.height,675)
 assert.equal(await preparePhoto({type:'image/png',size:2000000},900,360000),'data:image/jpeg;base64,abcd')
})
test('Admin history orders recorded events by Nepal calendar date',async()=>{
 const {activity}=await import('./web/overview.js')
 const events=activity([{created:'2026-12-18T20:00:00Z',payments:[{date:'2026-12-20',amount:'100'}],invoiceHistory:[{kind:'return',date:'2026-12-21',amount:'50'}]}])
 assert.deepEqual(events.map(e=>e.date),['2026-12-21','2026-12-20','2026-12-19'])
})

import {notify,noticeFor} from './supabase/functions/sp-portal/notifications.js'
test('Route studio emails by category and never include private fields',async()=>{
 for(const [type,mailbox] of Object.entries({Support:'support',Careers:'careers',Advertising:'info',Academy:'info',Projects:'info'})){
  let calls=0
  const row={id:'request',revision:1,payload:{type,fields:{Email:'spoof@example.com',Details:'private-note'}}}
  await notify({row,key:'fixture',send:async(url,opts)=>{
   calls++
   assert.deepEqual(JSON.parse(opts.body).to,[mailbox+'@solutionspathtechnology.com.np'])
   assert.doesNotMatch(opts.body,/spoof|private-note/)
   assert.equal(opts.headers['Idempotency-Key'],'sp-request-1-studio')
   return Response.json({})
  }})
  assert.equal(calls,1)
 }
})
test('Only the confirmed owner receives a studio update',async()=>{
 const before={type:'Projects',status:'New'},row={id:'ref',owner_id:'a',revision:2,payload:{...before,status:'In progress',fields:{Email:'other@example.org'}}}
 const out=[]
 for(const user of [{id:'b',email_confirmed_at:true},{id:'a'},{id:'a',email_confirmed_at:true}]){
  await notify({row,before,staff:true,key:'fixture',lookup:async()=>({...user,email:'owner@example.org'}),send:async(url,opts)=>{out.push(JSON.parse(opts.body));return Response.json({})}})
 }
 assert.equal(out.length,1)
 assert.deepEqual(out[0].to,['owner@example.org'])
 assert.match(out[0].text,/client.html\?request=ref/)
})
test('Billing events are summarized, with no mail for unchanged records',()=>{
 assert.equal(noticeFor({},{}),'')
 assert.equal(noticeFor({},{quote:{state:'Approved'}}),'Quotation approved')
 assert.equal(noticeFor({},{payments:[{}]}),'Payment recorded')
 assert.equal(noticeFor({},{invoiceHistory:[{}]}),'Invoice updated')
 assert.equal(noticeFor({},{notes:[{}]}),'New message in your workspace')
})

import {normalize,reconcile} from './web/content.js'
test('Founder website appears on legacy records and respects removal',()=>{
 const site=structuredClone(data),p=site.Company.People[0]
 delete p.Website
 normalize(site,data)
 assert.equal(p.Website,'https://rautpradeep.com.np/')
 p.Website=''
 normalize(site,data)
 assert.equal(p.Website,'')
 assert.ok(!site.Company.People[1].Website)
})
test('Concurrent CMS edits keep remote content and local edits in separate sections',()=>{
 const base={Home:{Headline:'A'},Company:{People:[]}}
 const local={...base,Company:{People:[{Name:'A'}]}}
 const remote={...base,Home:{Headline:'B'}}
 const {draft,conflicts}=reconcile(base,local,remote)
 assert.deepEqual(conflicts,[])
 assert.deepEqual(draft,{Home:remote.Home,Company:local.Company})
 draft.Home.Headline='C'
 assert.equal(remote.Home.Headline,'B')
})
test('Simultaneous team list changes require a choice, identical saves do not',()=>{
 const base={Company:{People:[]}},local={Company:{People:['A']}},remote={Company:{People:['B']}}
 assert.deepEqual(reconcile(base,local,remote).conflicts,['Company'])
 assert.deepEqual(reconcile(base,local,local).conflicts,[])
})
test('Support notification replies go to support and exclude message contents',async()=>{
 const row={id:'id',owner_id:'user',revision:3,payload:{type:'Support',notes:[{body:'confidential'}]}}
 let mail
 await notify({row,before:{},staff:true,key:'fixture',lookup:async()=>({id:'user',email:'person@example.org',email_confirmed_at:true}),send:async(url,opts)=>{mail=JSON.parse(opts.body);return Response.json({})}})
 assert.equal(mail.reply_to,'support@solutionspathtechnology.com.np')
 assert.doesNotMatch(mail.text,/confidential/)
})
test('Existing site email migrates for website and PDF without changing custom addresses',()=>{
 const site=structuredClone(data)
 site.Contact.Email='SolutionsPathTechnology@gmail.com '
 assert.equal(normalize(site,data).Contact.Email,'info@solutionspathtechnology.com.np')
 assert.equal(data.Contact.Email,site.Contact.Email)
 site.Contact.Email='custom@example.org'
 assert.equal(normalize(site,data).Contact.Email,'custom@example.org')
})
