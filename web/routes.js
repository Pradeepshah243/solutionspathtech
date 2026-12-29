import {normalize} from './content.js'
import {profileIcons} from './social.js'
import {price,ledger,docNo,today,matchInvoice,invoiceSummary,cents,canTrash,fiscalYear} from './billing.js'
if(new URLSearchParams(location.hash.slice(1)).get('type')!=='recovery'&&/^#(access_token=|error=)/.test(location.hash))history.replaceState(null,"",location.pathname)
const isEditor=document.body.dataset.page==='admin'&&location.hash==='#cms'
const home=!document.body.dataset.page && location.search!=='?draft'
const access=document.body.dataset.access
const firstRequests=access&&['inbox','client'].includes(document.body.dataset.page)
 ? fetch('/api/requests',{cache:'no-store',signal:AbortSignal.timeout(20000)}).then(r=>r.ok?r.json():null).catch(()=>null):null
const session=access?Promise.resolve({signedIn:true,admin:access==='staff'}):fetch('/session',{signal:AbortSignal.timeout(15000)}).then(r=>r.json()).catch(()=>({signedIn:false,admin:false}))
// Current published records already carry their photos and section data.
// Fetch the full fallback only for the editor, legacy content or a failed read.
const readDefaults=()=>fetch('/defaults.json',{signal:AbortSignal.timeout(12000)}).then(r=>r.json()).catch(()=>null)
const [auth,initialDefaults,content]=await Promise.all([
 home?{signedIn:false,admin:false}:session,
 home?null:readDefaults(),
 window.publishedContent||fetch('/content.json',{credentials:isEditor?'same-origin':'omit',signal:AbortSignal.timeout(isEditor?20000:7000)}).catch(()=>null)
])
const published=home&&content?.ok?await content.json().catch(()=>null):null
const complete=published?.Studio && published.Company?.People?.every(p=>'Introduction' in p) && published.Services?.Items?.every(s=>'Deliverables' in s)
const defaults=home?(complete?published:await readDefaults()):initialDefaults
if(!defaults){
 const area=document.querySelector('.loading')
 if(area)area.textContent='Unable to load the workspace. Check your connection.'
 throw Error('Site settings unavailable')
}
window.signOut=async()=>{
 if(!confirm('Sign out and discard any unsaved changes?'))return
 if(!(await fetch('/session',{method:'DELETE'}).catch(()=>null))?.ok)return alert('Could not sign out. Please retry.')
 window.onbeforeunload=null
 sessionStorage.removeItem('spPreview')
 localStorage.removeItem('spPrevious')
 location.replace('/login.html')
}
if(!home)addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
const $=s=>document.getElementById(s),nav=$('nav'),modal=$('modal'),panel=$('body'),desk=$('desk')
document.addEventListener('click',e=>{if(!e.target.closest('#menu'))nav?.classList.remove('show')})
const paths=['M8 7L2 12L8 17M16 7L22 12L16 17M14 3L10 21','M12 2Q13 11 22 12Q13 13 12 22Q11 13 2 12Q11 11 12 2ZM20 2V6M18 4H22','M3 10H7L20 4V19L7 14H3ZM7 14L9 21H6L4 14M7 10V14','M1 9L12 4L23 9L12 14ZM5 11V17Q12 22 19 17V11M23 9V16']
function icon(i){return '<svg class="icon" viewBox="0 0 24 24"><path d="'+paths[i]+'"/></svg>'}
const safe=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
let site,rev,preview=auth.admin&&location.search==='?draft'

try{
 const resp=content
 if(!resp.ok)throw Error('Cannot load saved content')
 rev=resp.headers.get('x-revision')
 site=(home?published:await resp.json())||structuredClone(defaults)
 if(preview)site=JSON.parse(sessionStorage.getItem('spPreview'))||site
}catch(e){if(isEditor)throw e;site=structuredClone(defaults);rev=null}
normalize(site,defaults)
if(isEditor){
 await import('/editor.js').then(m=>m.editor(site,defaults,rev,safe))
}else{
const {Home:H,Brand:B,Contact:C,Services:S,Products:P,Company:Co,Media:M,Academy:A,Layout:L}=site
const img=s=>/^data:image\/(png|jpeg|webp);base64,/.test(s)?safe(s):''
const image=(v,c='cover')=>{const src=img(v);return src?`<img loading="lazy" decoding="async" class="${c}" src="${src}" alt="">`:''}
const href=v=>/^https?:\/\//i.test(v)?safe(v):'#'
const ext=(u,t)=>`<a href="${href(u)}" target="_blank" rel="noopener">${safe(t)} ↗</a>`
const visible=list=>list.filter(i=>i.Visible)
const tabs=S.Tabs.map(t=>t.Name),list=tabs.map((_,i)=>visible(S.Items).filter(a=>a.Category===i)),services=list.map(l=>l.map(a=>[a.Name,a.Description]))
const pubs=visible(M.Items),channels=pubs.map(a=>a.Name),packages=visible(M.Packages).map(a=>a.Name+(a['Rate (optional)']?' · '+a['Rate (optional)']:''))
if(channels.length>1)channels.push(channels.length===2?'Both pages':'All pages')
const training=Object.fromEntries(visible(A.Courses).map(a=>[a.Name,a.Description]))
const order=L.Sections.map(x=>x.Name).filter(k=>site[k].Visible)
nav.innerHTML=['Home',...order].map(k=>`<a href="${document.body.dataset.page?'/':''}#${k.toLowerCase()}">${safe(site[k].Navigation)}</a>`).join('')
document.body.style.setProperty('--b',B.Accent)
if(!document.body.dataset.page)document.title=B['Page title']
const meta=document.querySelector('meta[name=description]')||document.createElement('meta');meta.name='description';meta.content=B['Meta description'];document.head.append(meta)
document.querySelector('.brand').innerHTML=`<img src="${img(B.Logo)||'/SP.svg'}" alt=""><span>${safe(B.Name)}<small>${safe(B.Subheading)}</small></span>`
document.querySelector('header .btn').innerHTML=safe(B['Talk button'])+' <i>↗</i>'
const mailbox=type=>type==='Support'?'support@solutionspathtechnology.com.np':type==='Careers'?'careers@solutionspathtechnology.com.np':C.Email
function mailLink(type){
 const address=safe(mailbox(type))
 return '<a class="contactMail" href="mailto:'+address+'">'+address+'</a>'
}
document.querySelector('footer .bar>div').innerHTML=`<b>${safe(C.Company)}</b><br>${safe(C.Address)}<br><a href="tel:${safe(C.Phone)}">${safe(C.Phone)}</a><br>${mailLink('Projects')}${mailLink('Support')}${mailLink('Careers')}${visible(C.Links).map(a=>ext(a.URL,a.Name)).join(' · ')}`
document.querySelector('footer small').textContent=C.Copyright
function filter(i){if(i>2||!$('filters'))return;$('filters').innerHTML=tabs.map((n,j)=>`<button class="${i===j?'on':''}" onclick="filter(${j})">${safe(n)}</button>`).join('')
$('offer').innerHTML=list[i].map((a,j)=>`<article class="tile">${image(a.Image)||icon(i)}<h3>${safe(a.Name)}</h3><p>${safe(a.Description)}</p><button class="link" onclick="detail(${i},${j})">Explore service ↗</button></article>`).join('')||'<p>Contact us for details.</p>'}
const studioData=site.Studio,art=visible(studioData.Articles),people=visible(Co.People)
function teamSection(){
 const intro=`<div class="teamIntro"><div><div class="label">${safe(Co.Label)}</div><h2>${safe(people.length?Co['Team heading']:Co.Heading)}</h2></div>
 <div>${people.length?`<b>${safe(Co.Heading.replaceAll('\n',' '))}</b>`:''}<p>${safe(Co.Description)}</p></div></div>`
 const links=`<div class="teamLinks"><button class="btn" onclick="ask()">Contact our team ↗</button>${Co.Careers?'<button class="link" onclick="careers()">Careers & internships ↗</button>':''}</div>`
 if(!people.length)return intro+links
 return intro+`<div class="leaders">${people.map((p,i)=>`
 <article class="leader">
 <button class="headshot" aria-label="View profile for ${safe(p.Name)}" onclick="person(${i})">${image(p.Image,'leaderPhoto')||safe(p.Name.slice(0,1))}</button>
 <div><h3>${safe(p.Name)}</h3><strong>${safe(p.Role)}</strong>
 <p>${safe(p.Introduction)}</p>
 <div class="leaderActions"><button class="link" onclick="person(${i})">View profile ↗</button>${profileIcons(p,safe)}</div></div></article>`).join('')}</div>`+links
}
function studio(){return `<section class="wrap" id="insights"><div class="label">${safe(studioData.Label)}</div><h2>${safe(studioData.Heading)}</h2><div class="grid">${art.map((a,i)=>`<button class="tile" onclick="article(${i})">${image(a.Image)}<h3>${safe(a.Name)}</h3><span class="link">Read article ↗</span></button>`).join('')}</div>${visible(studioData.Reviews).map(a=>`<blockquote>${image(a.Image,'avatar')} “${safe(a.Description)}”<small>${safe(a.Name)} · ${safe(a.Role)}</small></blockquote>`).join('')}</section>`}
function detail(i,j){const a=list[i][j];show(a.Name,`${image(a.Image)}<p>${safe(a.Description)}</p><h3>Scope</h3><p>${safe(a.Deliverables||'Tailored to your brief.')}</p><button class="btn" id="discuss">Discuss this service ↗</button>`);$('discuss').onclick=()=>a.Booking&&M.Visible?ads():ask(a.Name)}
function person(i){const v=people[i];show(v.Name,image(v.Image,'bio')+'<h3>'+safe(v.Role)+'</h3><p>'+safe(v.Introduction)+'</p>'+profileIcons(v,safe)+' <button class="link" onclick="ask()">Contact the team ↗</button>')}
function article(i){show(art[i].Name,image(art[i].Image)+'<p>'+safe(art[i].Description)+'</p>')}
function careers(){const jobs=visible(studioData.Openings);show('Careers & internships',jobs.map((v,i)=>`<h3>${safe(v.Name)}</h3><p>${safe(v.Description)}</p><button class="link" data-job="${i}">Express interest ↗</button>`).join('')||'<p>No listings at present.</p>');panel.insertAdjacentHTML('beforeend',mailLink('Careers'));panel.querySelectorAll('[data-job]').forEach(b=>b.onclick=()=>form('Careers','Career enquiry',select('Interest',jobs.map(j=>j.Name),+b.dataset.job)))}
function guide(){show('How can we help?',`<p>Choose a topic for a quick answer.</p><div class="lines"><button onclick="ask()">Discuss a software project</button>${M.Visible?'<a href="/media.html">Compare media placements ↗</a>':''}${A.Visible?'<a href="#academy" onclick="modal.close()">Find training</a>':''}<button onclick="support()">Request support</button></div>`)}
function support(){form('Support','Open a support ticket','<label>Subject<input name="Subject" required maxlength="100"></label>')}
function terms(){show('Terms','<p>Requests are subject to studio review. Approving an estimate records your decision. Payments are handled separately.</p>')}
function night(){document.body.classList.toggle('night');try{localStorage.setItem('spTheme',document.body.classList.contains('night')?'night':'day')}catch{}}


function section(k){
 const a=site[k],label=`<div class="label">${safe(a.Label)}</div><h2>${safe(a.Heading)}</h2>${a.Description?'<p>'+safe(a.Description)+'</p>':''}`
 let inner='',style=''
 if(k==='Services')inner=label+'<div id="filters" class="tabs"></div><div class="grid" id="offer"></div>'
 if(k==='Products'){style='muted';inner=label+'<div class="grid">'+visible(P.Items).map((v,i)=>`<article class="tile">${image(v.Image)}<span class="tag">${safe(v.Status)}</span><h3>${safe(v.Name)}</h3><p>${safe(v.Description)}</p><div class="lines">${v.Features.split('\n').filter(Boolean).map(x=>'<div>'+safe(x)+'</div>').join('')}</div>${v.Calculator?'<button class="link" onclick="calc()">Try the calculator ↗</button> ':''}${v.Enquiry?'<button class="link" onclick="ask(this.parentElement.querySelector(\'h3\').textContent)">Get in touch ↗</button>':''}</article>`).join('')+'</div>'}
 if(k==='Media'){style='dark';inner=label+'<a class="mediaGo" href="/media.html">Media kit & campaign planner ↗</a><div class="grid">'+pubs.map((v,i)=>`<article class="mediaTile">${image(v.Image)||'<div class="poster '+(i%2?'thug':'')+'">'+safe(v.Name)+'</div>'}<p>${safe(v.Description)}</p><button onclick="ads(${i})">Advertise with ${safe(v.Name)} ↗</button> ${v.URL?ext(v.URL,'Visit page'):''}</article>`).join('')+'</div>'+(pubs.length>1?`<button class="btn" onclick="ads(${pubs.length})">Book ${pubs.length===2?'both':'all'} pages ↗</button>`:'')}
 if(k==='Academy')inner=`<div class="grid"><div>${label}</div><div class="lines">${Object.keys(training).map((n,i)=>`<button onclick="course(${i})">${safe(n)}</button>`).join('')}</div></div>`
 if(k==='Company'){style='teamBlock';inner=teamSection()}
 return `<section id="${k.toLowerCase()}" class="${style}"><div class="wrap">${inner}</div></section>`
}
if(!document.body.dataset.page){
// Keep the first paint and its decoded image while published content arrives.
$('pendingSections')?.remove()
const hero=$('home')
hero.querySelector('.label').textContent=H.Label
hero.querySelector('h1').innerHTML=`${safe(H.Headline)}<br><em>${safe(H.Highlight)}</em>`
hero.querySelector('p').textContent=H.Description
hero.querySelector('.actions').innerHTML=`<button class="btn" onclick="ask()">${safe(H['Primary button'])} ↗</button>${S.Visible?'<a class="btn alt" href="#services">'+safe(H['Secondary button'])+' ↓</a>':''}`
if(img(H.Image))hero.querySelector('.art img').src=H.Image
hero.insertAdjacentHTML('afterend',(H.Shortcuts?'<div class="strip"><div class="wrap grid">'+L.Shortcuts.map((v,i)=>{const k=['Services','Services','Media','Academy'][i];return site[k].Visible?`<a href="#${k.toLowerCase()}" onclick="filter(${i})">${icon(i)}<span>${safe(v.Name)}<small>${safe(v.Subtitle)}</small></span></a>`:''}).join('')+'</div></div>':'')+order.map(section).join(''))
filter(0)
if(site.Studio.Visible)$('publicSite').insertAdjacentHTML('beforeend',studio())
if(B['Maintenance mode']){nav.innerHTML='';$('publicSite').innerHTML='<section class="wrap"><h2>'+safe(B['Maintenance message'])+'</h2></section>'}
}
if(preview)document.body.insertAdjacentHTML('afterbegin','<div class="notice" style="text-align:center">Unsaved draft · <button onclick="window.close()">Close preview</button></div>')

function show(title,html){panel.innerHTML='<h2>'+safe(title)+'</h2>'+html;if(!modal.open)modal.showModal();modal.scrollTop=0}
function course(i){const n=Object.keys(training)[i];show(n,'<p>'+safe(training[n])+'.</p><button class="btn" onclick="ask(Object.keys(training)['+i+'],true)">Request batch details ↗</button>')}
function calc(){show('Ceiling Pro','<p>Flat ceiling · 4 × 6 ft gypsum sheets · 10% extra for cuts</p><label>Length (m)<input id="len" type="number" step=".01" value="5.75"></label><label>Width (m)<input id="wid" type="number" step=".01" value="4.65"></label><h3 id="result"></h3><p>Area estimate only. Check the cutting layout before ordering.</p>');const update=()=>{let a=+$('len').value*+$('wid').value;$('result').textContent=a>0&&$('len').value>0?a.toFixed(2)+' m² · '+Math.ceil(a*1.1/(24*.3048**2))+' sheets':'Enter two positive measurements'};$('len').oninput=$('wid').oninput=update;update()}
function select(label,options,i=0){return '<label>'+label+'<select name="'+label+'">'+options.map((v,j)=>'<option '+(i===j?'selected':'')+'>'+safe(v)+'</option>').join('')+'</select></label>'}
function ask(n='Start a project',study=false){form(study?'Academy':'Projects',n,select('Interest',[...new Set([n,...(S.Visible?services:[]).flat().map(a=>a[0]),'General enquiry','Support'])]))}
function ads(i=0){if(!M.Visible||!channels.length||!packages.length)return ask('Advertising');form('Advertising','Plan an advertisement',select('Publication',channels,i)+select('Package',packages)+'<label>Preferred date<input type="date" name="Date" min="'+new Date().toLocaleDateString('sv-SE')+'" required></label><label>Budget in NPR (optional)<input name="Budget" type="number" min="1"></label>')}
let data=[],syncState=auth.signedIn?'Loading requests…':'Signed out',writing=false
const api='/api/requests'
async function call(url,options={}){
 const r=await fetch(url,{...options,headers:{'x-workspace':'private',...options.headers}})
 if(!r.ok)throw Error(r.status===409?'This request changed elsewhere. Refresh before editing again.':r.status===413?'File or request too large.':r.status===401?'Sign in again before continuing.':r.status===400?'Check the request fields.':'Could not sync. Check your connection and retry.')
 return r
}
async function sync(initial=null){
 if(!auth.signedIn||writing||modal.open)return
 const state=$('syncState')
 if(state)state.textContent='Refreshing…'
 try{
  const next=(await initial)??await (await call(api)).json()
  if(!auth.signedIn||writing||modal.open)return
  data=next;syncState='Synced · '+new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})
 }catch(err){syncState='Refresh failed · Data may be unavailable'}
 if(page)render()
}
window.sync=sync
async function write(url,options){
 if(writing)return
 writing=true;panel.inert=true;$('close').disabled=true
 try{const out=await (await call(url,options)).json();syncState='Saved to private workspace';return out}
 catch(err){alert(err.message)}
 finally{writing=false;panel.inert=false;$('close').disabled=false}
}
modal.addEventListener('cancel',e=>{if(writing)e.preventDefault()})
async function save(i,d){
 const r=await write(api+'/'+d.id,{method:'PUT',headers:{'x-revision':String(d.revision),'Content-Type':'application/json'},body:JSON.stringify(d)})
 if(!r)return false
 data[i]=r;return true
}
async function download(i){
 try{const r=await call(api+'/'+data[i].id),url=URL.createObjectURL(await r.blob())
 const a=document.createElement('a');a.href=url;a.download=data[i].fields.Attachment;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)
 }catch{alert('Unable to download the attachment.')}}
window.download=download
function campaignReport(d){
 if(d.type!=='Advertising')return ''
 const keys=['Reach','Views','Clicks']
 if(admin)return '<h3>Campaign report</h3><p>Enter the campaign results.</p>'+keys.map(k=>'<label>'+k+'<input type="number" id="result'+k+'" min="0" value="'+safe(d.metrics?.[k]||'')+'"></label>').join('')
 return d.metrics&&Object.values(d.metrics).some(Boolean)?'<h3>Campaign report</h3>'+stats(keys.map(k=>[k,d.metrics[k]||'—'])):''
}


async function readProfile(){
 return (await call('/api/profile',{cache:'no-store',signal:AbortSignal.timeout(12000)})).json()
}
window.myProfile=async()=>{
 show('My profile','<p id="profileWait">Loading your contact details…</p>')
 const target=$('profileWait')
 try{
  const info=await readProfile()
  if(!target.isConnected||!modal.open)return
  show('My profile','<p>'+safe(info.email)+'</p><form id="account"><label>Full name<input name="fullName" autocomplete="name" maxlength="70" required></label><label>Business (optional)<input name="business" autocomplete="organization" maxlength="70"></label><p>New requests will use these contact details. Existing invoices stay unchanged.</p><button class="btn">Save profile</button><p role="status" id="profileResult"></p></form>')
  const f=$('account'),feedback=$('profileResult'),save=f.querySelector('button')
  f.elements.fullName.value=info.name;f.elements.business.value=info.business
  f.onsubmit=async e=>{
   e.preventDefault()
   const name=f.elements.fullName.value.trim(),business=f.elements.business.value.trim()
   if(!name){feedback.textContent='Enter your name.';return}
   save.disabled=true
   try{
    await call('/api/profile',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,business})})
    feedback.textContent='Profile saved.'
   }catch(err){feedback.textContent=err.message}
   finally{save.disabled=false}
  }
 }catch{target.textContent='Could not load profile. Check your connection or sign in again.'}
}
async function form(type,n,fields){
 if(home)Object.assign(auth,await session)
 if(!auth.signedIn)return show('Sign in to continue','<p>Sign in before submitting a request or sharing an attachment.</p><a class="btn" href="/login.html">Sign in →</a><p>Or email us directly</p>'+mailLink(type))
 show(n,'<p class="notice">Your details and files will be shared with Solutions Path for review.</p><form>'+fields+'<label>Name or business<input name="Name" required maxlength="70" pattern=".*\\S.*"></label><label>Email<input name="Email" required type="email" placeholder="name@example.com"></label><label>Details<textarea name="Details" required maxlength="800"></textarea></label><label>Optional file · 20 MB max<input type="file" id="uploadBrief" accept="image/png,image/jpeg,image/webp,application/pdf,video/mp4,video/quicktime"></label><button class="btn">Submit request ↗</button></form>')
const requestForm=panel.querySelector('form')
 if(!auth.admin)readProfile().then(p=>{
  if(!requestForm.isConnected)return
  const {Name,Email}=requestForm.elements
  if(!Name.value&&!Name.matches(':focus'))Name.value=p.business||p.name
  if(!Email.value&&!Email.matches(':focus'))Email.value=p.email
 }).catch(()=>{})
 requestForm.onsubmit=async e=>{e.preventDefault()
 const f=$('uploadBrief').files[0],fields=Object.fromEntries(new FormData(e.target))
 if(f){
 if(!['image/png','image/jpeg','image/webp','application/pdf','video/mp4','video/quicktime'].includes(f.type)||f.size>20971520)return alert('Choose a JPG, PNG, WebP, PDF, MP4 or MOV up to 20 MB.')
 }
 const formData=new FormData()
 formData.set('fields',JSON.stringify(fields));formData.set('type',type==='Projects'&&fields.Interest==='Support'?'Support':type)
 if(f)formData.set('attachment',f)
 const created=await write(api,{method:'POST',body:formData})
 if(!created)return
 data.unshift(created)
 if(document.body.dataset.page)render();show('Saved to your workspace','<p>Your request is ready for review by Solutions Path.</p><div class="actions"><a class="btn" href="/client.html" onclick="modal.close();render()">Client portal ↗</a></div>')}}
function privacy(){show('Privacy','<p>Requests and files are accessible to the submitting account and the studio administrator. Contact the studio to request removal.</p>')}

let category=new URLSearchParams(location.search).get('tab')||'All'
const page=document.body.dataset.page,admin=auth.admin&&['inbox','admin','media'].includes(page),media=page==='media',client=page==='client'
const btn=(t,f,cls='btn')=>`<button class="${cls}" onclick="${f}">${safe(t)}</button>`
let now=new Date(),month=new Date(now.getFullYear(),now.getMonth(),1)
const money=n=>'NPR '+Number(n).toLocaleString('en-IN')
const states=['New','Under review','Ready for discussion','In progress','Completed','Closed']
const stats=entries=>'<div class="metrics">'+entries.map(([t,n])=>`<article><small>${safe(t)}</small><b>${safe(n)}</b></article>`).join('')+'</div>'
const topic=d=>d.fields.Publication||d.fields.Interest||d.fields.Subject||d.type
function breakdown(q){
 return (q.items||[]).map(l=>'<div><span>'+safe(l.name)+' · '+l.qty+' × '+money(l.rate)+'</span><b>'+money(l.qty*l.rate)+'</b></div>').join('')+(q.items?'<div><span>Discount</span><b>− '+money(q.discount)+'</b></div><div><span>VAT ('+safe(q.vat)+'%)</span><b>'+money(q.tax/100)+'</b></div>':'')
}
const actionNames={cancel:'Cancel invoice',trash:'Move to Trash',restore:'Restore invoice',return:'Record return',refund:'Record refund'}
function adjustments(d,i,l){
 const options=d.trashed?['restore']:[
  ...(!l.received&&!l.returned&&!d.cancelled?['cancel']:[]),
  ...(l.net?['return']:[]),...(l.refundDue?['refund']:[]),...(canTrash(d)?['trash']:[])]
 const line=(title,n)=>'<div><span>'+title+'</span><b>'+money(n/100)+'</b></div>'
 const history=(d.invoiceHistory||[]).map(e=>`<div><b>${actionNames[e.kind]} · ${safe(e.date)}</b>
  <span>${e.amount?money(e.amount):''} ${safe(e.method||'')}</span>${admin?'<small>'+safe(e.reason)+'</small>':''}</div>`).join('')
 return `<div class="billrows">${l.returned?line('Returned',l.returned):''}${line('Net invoice',l.net)}${line('Received',l.received)}${l.refunded?line('Refunded',l.refunded):''}${l.refundDue?line('Refund due',l.refundDue):line('Balance due',l.due)}</div>
 ${history?'<details><summary>Invoice history</summary><div class="billrows">'+history+'</div></details>':''}
 ${admin&&options.length?`<details id="manageBill"><summary>Manage invoice</summary>
 <label>Action<select id="billAction" onchange="billInputs(${i})"><option value="">Choose an action</option>${options.map(k=>'<option value="'+k+'">'+actionNames[k]+'</option>').join('')}</select></label>
 <div id="billInputs"></div></details>`:''}`
}
window.billInputs=i=>{
 const k=$('billAction').value,l=ledger(data[i]),max=(k==='refund'?l.refundDue:l.net)/100
 const hints={cancel:'Void this unpaid invoice permanently. The project stays in place.',trash:'Hide this bill from current invoices. Restore it later from Trash.',restore:'Return this bill to its previous status.',return:'Reduce the bill by the returned amount, including any tax. A credit first reduces the outstanding balance.',refund:'Only record money already sent back. This does not transfer funds.'}
 $('billInputs').innerHTML=k?`<p>${hints[k]}</p>
 ${['return','refund'].includes(k)?`<label>Amount in NPR (up to ${max})<input id="adjustValue" required type="number" min="0.01" step="0.01" max="${max}" inputmode="decimal"></label>`:''}
 ${k==='refund'?'<label>Refund method<select id="refundMethod"><option>Bank</option><option>Cash</option><option>Wallet</option><option>Other</option></select></label>':''}
 <label>Reason<input required maxlength="180" id="adjustReason"></label>
 ${btn(actionNames[k],'adjustBill('+i+')')}`:''
}
window.adjustBill=async i=>{
 if(!admin||writing)return
 const d=data[i],kind=$('billAction').value,reason=$('adjustReason'),input=$('adjustValue')
 if(!reason.value.trim())reason.value=''
 if(!reason.reportValidity()||(input&&!input.reportValidity()))return
 const action={kind,reason:reason.value.trim()}
 if(input){
  if(!/^\d{1,10}(\.\d{1,2})?$/.test(input.value))return alert('Enter a valid amount with up to two decimal places.')
  action.amount=input.value
 }
 if(kind==='refund')action.method=$('refundMethod').value
 const preview=kind==='return'?' Remaining due '+money(Math.max(0,ledger(d).due-cents(action.amount))/100)+'. Refund due '+money((ledger(d).refundDue+Math.max(0,cents(action.amount)-ledger(d).due))/100)+'.':''
 if(!confirm(actionNames[kind]+' · '+docNo(d,true)+(input?' · '+money(action.amount):'')+'?'+preview+' Only this invoice action will be saved.'))return
 const res=await write(api+'/'+d.id,{method:'PUT',headers:{'x-revision':String(d.revision),'Content-Type':'application/json'},body:JSON.stringify({invoiceAction:action})})
 if(!res)return
 data[i]=res;modal.close();syncState='Invoice updated';render();ticket(i)
}
let bookYear='',bookTrash=false
function invoiceCSV(records){
 const quote=v=>{
  const value=String(v).replace(/[\r\n\t]/g,' ')
  return '"'+(/^[\s\uFEFF]*[=+@-]/.test(value)?"'":"")+value.replaceAll('"','""')+'"'
 }
 const rows=records.map(d=>{
  const l=ledger(d)
  return [docNo(d,true),fiscalYear(d),d.fields.Name,topic(d),l.state,...[l.net,l.paid,l.due,l.refundDue].map(n=>(n/100).toFixed(2))]
 })
 return [['Invoice','FY','Client','Service','Status','Net NPR','Received NPR','Due NPR','Refund due NPR'],...rows].map(row=>row.map(quote).join(',')).join('\r\n')
}
function book(items){
 const years=[...new Set(items.map(fiscalYear))].sort().reverse()
 const folders=[['','All years'],...years.map(y=>[y,'FY '+y]),['trash','Trash']]
 const count=y=>items.filter(d=>y==='trash'?d.trashed:!d.trashed&&(!y||fiscalYear(d)===y)).length
 const selected=bookTrash?'trash':bookYear
 desk.innerHTML=`<div class="wrap books">
 <div class="bar"><a class="link" href="/admin.html">← Dashboard</a><button class="link" onclick="sync()">Refresh ↻</button></div>
 <div class="bar"><h2>Invoices</h2><button id="csv" class="link">Export CSV ↓</button></div><p id="syncState" role="status">${safe(syncState)}</p>
 <div class="folders">${folders.map(([y,title],i)=>`<button data-index="${i}" aria-pressed="${selected===y}"><svg viewBox="0 0 36 28" aria-hidden="true"><path d="M1 5Q1 2 4 2H14L18 6H32Q35 6 35 9V23Q35 26 32 26H4Q1 26 1 23Z" fill="currentColor"/><path d="M1 11H35V23Q35 26 32 26H4Q1 26 1 23Z" fill="white" opacity=".35"/></svg>
 <strong>${title}</strong><small>${count(y)} bills</small></button>`).join('')}</div>
 <div class="board"><div class="bar"><input id="find" type="search" aria-label="Search invoices" placeholder="Invoice number, client or service">
 <select id="bookYear" aria-label="Fiscal year"><option value="">All years</option>${years.map(y=>'<option value="'+y+'">FY '+y+'</option>').join('')}</select>
 <select id="invoiceFilter" aria-label="Invoice status" ${bookTrash?'hidden':''}><option value="">All statuses</option><option>Unpaid</option><option>Partially paid</option><option>Paid</option><option>Cancelled</option><option>Returns</option><option>Refund due</option><option>Returned</option></select></div>
 <div id="results"></div></div></div>`
 const search=$('find'),filter=$('invoiceFilter'),year=$('bookYear')
 search.value=invoiceQuery;filter.value=invoiceState;year.value=bookYear
 const refresh=()=>{
  invoiceQuery=search.value;invoiceState=filter.value
  const selectedRows=items.filter(d=>!!d.trashed===bookTrash&&(!bookYear||fiscalYear(d)===bookYear)).sort((a,b)=>docNo(b,true).localeCompare(docNo(a,true),'en',{numeric:true}))
  $('results').innerHTML=invoiceResults(selectedRows)
  const matches=selectedRows.filter(d=>matchInvoice(d,invoiceQuery,invoiceState))
  $('csv').disabled=!matches.length
  $('csv').onclick=()=>{
   const a=document.createElement('a')
   a.href=URL.createObjectURL(new Blob(['\uFEFF',invoiceCSV(matches)],{type:'text/csv;charset=utf-8'}))
   a.download='Invoices-'+(bookTrash?'Trash':bookYear.replace('/','-')||'all')+'-'+today()+'.csv'
   a.click()
   setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }
 }
 desk.querySelectorAll('[data-index]').forEach(el=>el.onclick=()=>{
  const y=folders[+el.dataset.index][0]
  bookTrash=y==='trash';bookYear=bookTrash?'':y;invoiceState=invoiceQuery='';book(items)
 })
 year.onchange=()=>{bookYear=year.value;book(items)}
 search.oninput=filter.onchange=refresh;refresh()
}

function bills(d,i){
 if(!admin&&d.trashed)return '<p>This invoice has been withdrawn.</p>'
 const q=d.quote,ok=q?.state==='Approved',l=ok?ledger(d):null
 return '<section class="billing">'+(q?`
 <h3>Quotation · ${money(q.amount)}</h3><p>${docNo(d)} · ${safe(q.state)}</p><p>${safe(q.scope)}</p>
 <div class="billrows">${breakdown(q)}</div>
 <div class="actions">${btn('Quotation PDF ↓','getDoc('+i+',false)','btn alt')}${client&&!ok?btn('Approve estimate','approve('+i+')'):''}</div>`:'')+
 (ok?`<h3>Invoice · ${l.state}</h3><p>${docNo(d,true)} · Pro forma</p><p>${d.invoiced?"Approved on "+safe(d.invoiced)+" (NPT)":"Approval date unavailable for this earlier record."}</p>
 ${adjustments(d,i,l)}
 ${btn('Invoice PDF ↓','getDoc('+i+',true)')}
 <h4>Payment history</h4><div class="billrows">${l.entries.map((p,j)=>'<div><span>'+safe(p.date)+' · '+safe(p.method)+'</span><b>'+money(p.amount)+'</b>'+btn('Receipt PDF ↓','getDoc('+i+',true,'+j+')','link')+'</div>').join('')||'<p>No payments recorded.</p>'}</div>
 ${admin&&l.due>0?`<details><summary>Record a payment</summary><p>Only enter funds already received. Entries are permanent. This does not transfer money.</p>
 <button type="button" class="link" onclick="document.getElementById('received').value=this.dataset.due" data-due="${(l.due/100).toFixed(2)}">Fill remaining balance · ${money(l.due/100)}</button>
 <label>Amount received (NPR)<input id="received" type="number" step=".01" min=".01" max="${l.due/100}" placeholder="Up to ${l.due/100}"></label>
 <label>Received on<input type="date" required id="receivedOn" value="${today()}" max="${today()}"></label>
 <label>Method<select id="method"><option>Bank</option><option>Cash</option><option>Wallet</option><option>Other</option></select></label></details>`:''}`:
 admin&&d.type!=='Support'?`<details id="compose"><summary>${q?'Revise quotation':'Create quotation'}</summary><p>Save update to share the quotation with your client.</p>
 <label>Scope<input id="scope" maxlength="180" value="${safe(q?.scope||'')}"></label>
 <div id="servicesList"></div><button type="button" class="link" id="addLine">+ Add service</button>
 <div class="pair"><label>Discount (NPR)<input type="number" min="0" step=".01" id="discount" value="${safe(q?.discount||0)}"></label>
 <label>VAT (%)<input type="number" min="0" max="100" step=".01" id="vat" value="${safe(q?.vat||0)}"></label></div>
 <output id="total" aria-live="polite"></output></details>`:'')+'</section>'
}
function draft(){
 const items=Array.from($('servicesList').children,e=>({name:e.children[0].value,qty:Number(e.children[1].value),rate:e.children[2].value}))
 return price(items,$('discount').value||'0',$('vat').value||'0')
}
function wireBill(q){
 const box=$('compose')
 if(!box)return
 function recalc(){
  box.dataset.changed='yes'
  try{const v=draft();$('total').textContent='Subtotal '+money(v.sub/100)+' · VAT '+money(v.tax/100)+' · Total '+money(v.amount)}
  catch{$('total').textContent='Complete the service lines and check the amounts.'}
 }
 function add(l={}){
  const row=document.createElement('div')
  row.className='serviceLine'
  row.innerHTML=`<input aria-label="Service" maxlength="100" placeholder="Service" value="${safe(l.name||'')}"><input aria-label="Quantity" type="number" min="1" max="999" value="${l.qty||1}"><input aria-label="Unit price in NPR" type="number" step=".01" min=".01" placeholder="Rate (NPR)" value="${safe(l.rate||'')}"><button aria-label="Remove service" type="button">×</button>`
  row.lastElementChild.onclick=()=>{row.remove();recalc()}
  $('servicesList').append(row)
 }
 ;(q?.items||[q?{name:q.scope.slice(0,100),rate:q.amount}:{}]).forEach(add)
 $('addLine').onclick=()=>{if($('servicesList').children.length<20){add();recalc()}}
 box.oninput=recalc
 recalc();delete box.dataset.changed
}
window.getDoc=async(i,invoice,entry=null)=>{
 const d=data[i]
 try{const {downloadPDF}=await import('./documents.js');await downloadPDF(d,invoice,C,entry)}
 catch(e){console.error(e);alert('PDF unavailable. Please refresh and retry.')}
}
function ticket(i){
 const d=data[i],q=d.quote
 show(topic(d),`<div class="label">${safe(d.type)} · ${safe(d.status)}</div><div class="lines">${Object.entries(d.fields).filter(([k,v])=>v).map(([k,v])=>`<div><b>${safe(k)}</b><span>${safe(v)}</span></div>`).join('')}</div>
 ${admin?`<label>Request status<select id="status">${states.map(n=>`<option ${n===d.status?'selected':''}>${n}</option>`).join('')}</select></label>`:''}
 ${bills(d,i)}
 ${d.fields.Attachment?btn('Download attachment','download('+i+')','link'):''}${campaignReport(d)}<h3>Messages</h3>${(d.notes||[]).map(n=>`<p><b>${safe(n.who)}</b> · ${safe(n.text)}</p>`).join('')}
 <label>New message<textarea id="reply" maxlength="500" placeholder="Saved to your private workspace"></textarea></label><div class="actions">${btn(admin?'Save update':'Add message','update('+i+')')}${admin&&q?.state!=='Approved'&&!d.paidOn&&!d.payments?.length?btn('Remove','removeEntry('+i+')','alt btn'):''}</div>`)
 wireBill(q)
}
async function update(i){if($('billAction')?.value)return alert('Finish the invoice action first or clear the action selection.');let d=structuredClone(data[i]),msg=$('reply').value.trim()

 if(!admin&&!msg)return $('reply').focus()
 if(admin&&d.type==='Advertising'){
 const metrics={}
 for(let k of ['Reach','Views','Clicks']){const t=$('result'+k);if(!t.reportValidity())return;metrics[k]=t.value}
 d.metrics=metrics
 }
 if(admin)d.status=$('status').value
 if(admin&&$('compose')?.dataset.changed){
  const scope=$('scope').value.trim()
  if(!scope)return alert('Add a scope for this quotation.')
  try{d.quote={...draft(),scope,state:'Awaiting review'}}catch(e){return alert(e.message)}
 }
 if(admin&&$('received')&&($('received').value||$('received').validity.badInput)){
  const r=$('received'),t=$('receivedOn')
  if(!r.reportValidity()||!t.reportValidity())return
  if(!/^\d{1,10}(\.\d{1,2})?$/.test(r.value))return alert('Enter an amount like 1000.50.')
  if(!confirm('Record '+money(r.value)+' received on '+t.value+' by '+$('method').value+'? This entry is permanent.'))return
  d.payment={amount:r.value,date:t.value,method:$('method').value}
 }
 if(msg)(d.notes??=[]).push({who:admin?'Studio':'Client',text:msg})
 if(await save(i,d)){modal.close();syncState='Update saved';render()}
}
async function approve(i){if(!confirm("Approve this estimate and its scope?"))return;let d=structuredClone(data[i]);d.quote.state='Approved';d.status='In progress';if(await save(i,d)){render();ticket(i)}}
async function removeEntry(i){const d=data[i];if(confirm('Delete this request and attachment across your private workspace?')&&await write(api+'/'+d.id,{method:'DELETE',headers:{'x-revision':String(d.revision)}})){data.splice(i,1);modal.close();render()}}
let invoiceState='',invoiceQuery=''
function invoiceResults(items){
 const filtered=items.filter(d=>matchInvoice(d,invoiceQuery,invoiceState))
 const sums=invoiceSummary(filtered)
 const refunds=filtered.reduce((n,d)=>n+ledger(d).refundDue,0)
 const totals=stats([['Net invoiced',money(sums.total/100)],['Net received',money(sums.paid/100)],['Balance due',money(sums.due/100)],['Refund due',money(refunds/100)]])
 return '<div class="invoiceTotals">'+totals+'</div>'+ (filtered.map(d=>{
  const l=ledger(d)
  return `<button class="request invoiceRow" onclick="ticket(${data.indexOf(d)})">
   <span><strong>${safe(topic(d))}</strong><small>${docNo(d,true)} · ${safe(d.fields.Name||'')}</small></span>
   <span class="invoiceMoney"><b>${money(d.quote.amount)}</b><small>${l.refundDue?'Refund '+money(l.refundDue/100):'Due '+money(l.due/100)}</small></span>
   <span class="badge" data-payment="${l.state}">${l.state}</span></button>`
 }).join('')||'<p role="status">No matching invoices.</p>')
}
function rows(items){
 if(category==='Invoices')return invoiceResults(items)
 return items.length?items.map(d=>`<button class="request" onclick="ticket(${data.indexOf(d)})"><span class="glyph">${icon(d.type==='Advertising'?2:d.type==='Academy'?3:0)}</span><span><strong>${safe(topic(d))}</strong><small>${safe(d.fields.Package||d.type)} · ${safe(d.fields.Date||d.fields.Name)}</small></span><span class="badge">${category==="Invoices"?ledger(d).state:safe(d.status)}</span><span>↗</span></button>`).join(''):'<div class="empty"><b>No requests here yet.</b><p>Saved requests for this account appear here.</p></div>'
}
function calendar(){
 let first=month.getDay(),last=new Date(month.getFullYear(),month.getMonth()+1,0).getDate()
 let a=Array(first).fill('<span></span>')
 for(let n=1;n<=last;n++){
 let date=new Date(month.getFullYear(),month.getMonth(),n).toLocaleDateString('sv-SE')
 let hits=data.filter(d=>d.type==='Advertising'&&d.fields.Date===date)
 a.push(`<button class="${hits.length?'has':''}" onclick="day('${date}')">${n}${hits.length?'<b>'+hits.length+'</b>':''}</button>`)}
 return `<div class="board"><div class="bar"><h3>${month.toLocaleDateString('en-GB',{month:'long',year:'numeric'})}</h3><div class="row">${btn('←','moveMonth(-1)','tag')}${btn('→','moveMonth(1)','tag')}</div></div><p>Choose a date to see planned ads or draft a campaign.</p><div class="calendar">${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(n=>'<small>'+n+'</small>').join('')+a.join('')}</div></div>`
}
function moveMonth(n){month.setMonth(month.getMonth()+n);render()}
function day(date){
 const hits=data.filter(d=>d.type==='Advertising'&&d.fields.Date===date)
 show(date,rows(hits)+(date>=new Date().toLocaleDateString('sv-SE')?btn('Draft campaign','ads(0);if(document.querySelector(\'input[type=date]\'))document.querySelector(\'input[type=date]\').value=\''+date+'\''):''))
}
function kit(){
 return `<div class="grid">${pubs.map((p,i)=>`<article class="board mediaTile">${image(p.Image)||'<div class="poster '+(i%2?'thug':'')+'">'+safe(p.Name)+'</div>'}<h3>${safe(p.Name)}</h3><p>${safe(p.Description)}</p><p>${safe(p.Audience||'')} ${safe(p.Period||'')}</p>${stats(['Followers','Reach','Views'].map(k=>[k,p[k]||'—']))}${btn('Plan an ad ↗','ads('+i+')','link')} ${p.URL?ext(p.URL,'View page'):''}</article>`).join('')}</div><p class="caption">Metrics are entered in Media & ads in the CMS. A dash means no data is supplied.</p>`
}
function changeCategory(c){category=c;invoiceState=invoiceQuery='';render()}
function render(){
 if(!page)return
 const adList=data.filter(d=>d.type==='Advertising'),active=data.filter(d=>!['Completed','Closed'].includes(d.status)),quotes=data.filter(d=>d.quote)
 const heading=media?'Media dashboard':admin?'Enquiry inbox':'Client portal'
 const tabs=media?['Media kit','Rate card','Calendar','Campaigns']:admin?['All','Projects','Advertising','Academy','Support','Careers','Quotes','Invoices']:['All','Projects','Advertising','Quotes','Invoices','Support','Academy','Careers']
 if(!tabs.includes(category))category=tabs[0]
 let subset=category==='All'?data:category==='Quotes'?quotes:category==='Invoices'?quotes.filter(d=>d.quote.state==='Approved'):category==='Campaigns'?adList:data.filter(d=>d.type===category)
 if(category==='Invoices'&&admin){document.title='Invoices | Solutions Path';return book(subset)}
 if(category==='Invoices')subset=subset.filter(d=>!d.trashed)
 let content=category==='Media kit'?kit():category==='Rate card'?'<div class="board">'+visible(M.Packages).map((v,i)=>`<button class="request" onclick="ads(0);if(document.querySelector('select[name=Package]'))document.querySelector('select[name=Package]').selectedIndex=${i}"><strong>${safe(v.Name)}</strong><span>${safe(v['Rate (optional)']||'Request a quote')}</span>↗</button>`).join('')+'</div>':category==='Calendar'?calendar():`<div class="board"><div class="bar"><h3>${category==='All'?'Recent requests':category}</h3><input id="find" type="search" placeholder="Search requests" aria-label="Search requests"></div><div id="results">${rows(subset)}</div></div>`
 if(media&&!M.Visible)content='<div class="board">Media is currently hidden in the CMS.</div>'
 desk.innerHTML=`<div class="wrap"><div class="porthead"><div class="row"><a href="/client.html">Client portal</a>${client&&auth.signedIn?'<button onclick="myProfile()">My profile</button>':''}<a href="/media.html">Media</a>${auth.admin?'<a href="/inbox.html">Enquiries</a><a href="/admin.html">Dashboard</a><a href="/admin.html#cms">CMS ↗</a>':''}${auth.signedIn?'<button onclick="signOut()">Sign out</button>':'<a href="/login.html">Sign in</a>'}</div><h2>${heading}</h2><p>${media?'Compare placements or open Campaigns to review bookings.':admin?'Review requests, prepare quotes and update project status.':'Track projects, review estimates and follow up with the studio.'}</p><div class="actions">${media?btn('Print media kit','printKit()','btn alt'):btn('New project +','ask()')}${M.Visible?btn('Book an ad ↗','ads()','btn alt'):''}${client?btn('Get support','support()','btn alt'):''}</div></div><p class="caption">${auth.signedIn?(auth.admin?'Studio administrator':'Your client workspace'):'Sign in to manage requests.'}</p><p class="caption"><span id="syncState" role="status">${safe(syncState)}</span> &nbsp; <button style="color:var(--b);font-weight:bold" onclick="sync()">Refresh ↻</button></p>
 ${media?'':stats([['Requests',data.length],['Active',active.length],['Quotes',quotes.length],['Campaigns',adList.length]])}
 <div class="tabs">${tabs.map(t=>btn(t,'changeCategory(this.textContent)',t===category?'on':'off')).join('')}</div>${content}</div>`
 if(category==='Invoices'){
  const search=$('find')
  search.placeholder='Invoice number, client or service'
  search.setAttribute('aria-label','Search invoices')
  search.value=invoiceQuery
  search.insertAdjacentHTML('afterend','<select aria-label="Payment status" id="invoiceFilter"><option value="">All payments</option><option>Unpaid</option><option>Partially paid</option><option>Paid</option><option>Cancelled</option><option>Returns</option><option>Refund due</option><option>Returned</option></select>')
  const filter=$('invoiceFilter')
  filter.value=invoiceState
  search.oninput=filter.onchange=()=>{
   invoiceState=filter.value
   invoiceQuery=search.value
   $('results').innerHTML=invoiceResults(subset)
  }
 }else if($('find'))$('find').oninput=e=>$('results').innerHTML=rows(subset.filter(d=>JSON.stringify(d.fields).toLowerCase().includes(e.target.value.trim().toLowerCase())))
}
function printKit(){changeCategory('Media kit');window.print()}
Object.assign(window,{ask,ads,privacy,calc,course,render,data,save,modal,services,training,filter,detail,person,article,careers,guide,support,terms,night,ticket,update,approve,removeEntry,day,moveMonth,changeCategory,printKit})
try{if(localStorage.getItem('spTheme')==='night')document.body.classList.add('night')}catch{}
document.querySelector('footer .row').insertAdjacentHTML('afterbegin','<a href="/media.html">Media dashboard</a><button onclick="terms()">Terms</button>')
document.querySelector('header .row').insertAdjacentHTML('afterbegin','<button aria-label="Switch theme" onclick="night()" class="theme"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path fill="currentColor" d="M12 3a9 9 0 0 0 0 18z"/></svg></button>');
if(media&&auth.admin&&category==='All')category='Campaigns'

if(home)session.then(user=>{Object.assign(auth,user);if(user.signedIn)document.querySelector('footer .row').insertAdjacentHTML('beforeend','<button onclick="signOut()">Sign out</button>')})
if(!home&&!page&&auth.signedIn)document.querySelector('footer .row').insertAdjacentHTML('beforeend','<button onclick="signOut()">Sign out</button>')
if(!page&&!B['Maintenance mode']){
 document.querySelector('header .row').insertAdjacentHTML('afterbegin','<button class="help" onclick="guide()" aria-label="Quick help">?</button>')
 if(C.WhatsApp)document.querySelector('footer .row').insertAdjacentHTML('beforeend',ext('https://wa.me/'+C.WhatsApp.replace(/\D/g,''),'WhatsApp'))
}
if(page){
 window.onhashchange=()=>{if(page==='admin')location.reload();else render()}
 render()
}else if(location.hash && scrollY===0){
 // Late-mounted sections missed the browser's initial fragment navigation.
 const target=$(location.hash.slice(1))
 if(target?.matches('#publicSite section'))target.scrollIntoView({behavior:'instant'})
}
if(page&&auth.signedIn){await sync(firstRequests);
 const target=new URLSearchParams(location.search).get('request')
 if(target){
  const ix=data.findIndex(x=>x.id===target&&(!media||x.type==='Advertising'))
  if(ix>=0)ticket(ix)
  else if($('syncState'))$('syncState').textContent='Request unavailable. Refresh to check for changes.'
 }
 window.addEventListener("pageshow",e=>{if(e.persisted)sync()})}
if(!page && nav.children.length){
 const entries=Array.from(nav.children,link=>({link,section:$(link.hash.slice(1))})).filter(e=>e.section)
 let active,frame=0,threshold
 function highlight(){
  frame=0
  const y=scrollY+threshold
  let next=entries[0]?.link
  for(const item of entries)if(item.top<=y)next=item.link
  if(next===active)return
  active?.classList.remove('active')
  next?.classList.add('active')
  active=next
 }
 function schedule(){if(!frame)frame=requestAnimationFrame(highlight)}
 function measure(){
  const y=scrollY
  threshold=Math.max(110,innerHeight*.28)
  for(const item of entries)item.top=item.section.getBoundingClientRect().top+y
  schedule()
 }
 const observer=new ResizeObserver(measure)
 for(const item of entries)observer.observe(item.section)
 observer.observe($('publicSite'))
 observer.observe(document.querySelector('header'))
 addEventListener('scroll',schedule,{passive:true})
 addEventListener('resize',measure)
 measure()
}
}
