import {ledger} from './billing.js'
const nepal=t=>new Date(new Date(t).getTime()+345*60000).toISOString().slice(0,10)
const amount=n=>'NPR '+n.toLocaleString('en-IN')
const sum=items=>items.reduce((n,x)=>n+Math.round(Number(x.quote?.amount||0)*100),0)/100
const label=x=>x.fields.Publication||x.fields.Interest||x.fields.Subject||x.type
const link=x=>(x.type==='Advertising'?'/media.html?tab=Campaigns':'/inbox.html?tab='+encodeURIComponent(x.type))+'&request='+encodeURIComponent(x.id)
const open=x=>!['Completed','Closed'].includes(x.status)
export function activity(rows){
 const events=[]
 for(const x of rows){
  const push=(date,action)=>{if(date)events.push({x,date:String(date).slice(0,10),action})}
  push(nepal(x.created),'Request received')
  push(x.quote?.issued,'Quotation issued')
  push(x.invoiced,'Quotation approved')
  for(const note of x.notes||[])if(note.at)push(nepal(note.at),note.who+' message')
  for(const p of x.payments||[])push(p.date,'Payment · '+amount(+p.amount))
  for(const e of x.invoiceHistory||[])push(e.date,'Invoice · '+e.kind+(e.amount?' · '+amount(+e.amount):''))
 }
 return events.sort((a,b)=>b.date.localeCompare(a.date))
}
export function report(rows,now=Date.now()){
 const projects=rows.filter(x=>x.type==='Projects'),ads=rows.filter(x=>x.type==='Advertising')
 const approved=rows.filter(x=>x.quote?.state==='Approved'),paid=approved.flatMap(x=>{
  const l=ledger(x)
  return [...l.entries,...l.refunds.map(p=>({...p,amount:'-'+p.amount}))].map(p=>({...x,paidOn:p.date,quote:{...x.quote,amount:p.amount}}))
 })
 const pending=rows.filter(x=>['New','Under review','Ready for discussion'].includes(x.status))
 const day=nepal(now),months=Array.from({length:6},(_,i)=>{
  const date=new Date(day.slice(0,7)+'-01T00:00:00Z')
  date.setUTCMonth(date.getUTCMonth()+i-5)
  const key=date.toISOString().slice(0,7)
  return {key,name:date.toLocaleString('en',{timeZone:'UTC',month:'short'}),requests:rows.filter(x=>nepal(x.created).startsWith(key)).length,revenue:sum(paid.filter(x=>x.paidOn.startsWith(key)))}
 })
 const notes=rows.flatMap(x=>(x.notes||[]).map((m,i)=>({x,m,key:x.id+':m'+i}))).sort((a,b)=>(b.m.at||'').localeCompare(a.m.at||''))
 const events=[...rows.filter(x=>x.status==='New').map(x=>({x,key:x.id+':new',text:'New enquiry'})),...notes.filter(n=>n.m.who==='Client').map(n=>({...n,text:n.m.text})),...approved.map(x=>({x,key:x.id+':approved',text:'Estimate approved · '+amount(+x.quote.amount)}))]
 return {projects,ads,approved,paid,pending,months,notes,events,day}
}
const paths={Invoices:'M4 3h16v18l-4-2-4 2-4-2-4 2z M8 9h8 M8 13h6',Overview:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',Enquiries:'M3 5h18v14H3z M3 6l9 7 9-7',Projects:'M3 6h7l2 2h9v12H3z',Campaigns:'M3 10h4l13-6v15L7 14H3z M7 14l2 6h4l-2-4',Quotes:'M5 3h10l4 4v14H5z M9 11h6 M9 15h4',Website:'M3 4h18v16H3z M3 9h18 M9 9v11',Bell:'M4 17h16l-2-3V9a6 6 0 0 0-12 0v5z M10 20q2 2 4 0',Refresh:'M20 4v6h-6 M20 10a8 8 0 1 0 0 5'}
const icon=k=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[k]+'"/></svg>'
export async function mount(esc){
 document.title='Business overview · Solutions Path'
 const $=id=>document.getElementById(id)
 const nav=[['Overview','/admin.html'],['Enquiries','/inbox.html'],['Projects','/inbox.html?tab=Projects'],['Campaigns','/media.html?tab=Campaigns'],['Quotes','/inbox.html?tab=Quotes'],['Invoices','/inbox.html?tab=Invoices'],['Website','/admin.html#cms']]
 document.body.innerHTML=`<aside><a class="logo" href="/"><img src="/SP.svg" alt="">Solutions Path</a><small>Workspace</small><nav>${nav.map(([k,url])=>`<a href="${url}">${icon(k)}${k==='Website'?'Website CMS':k}</a>`).join('')}</nav><div class="foot"><a href="/" target="_blank">View website ↗</a><button onclick="signOut()">Sign out</button></div></aside>
 <main><div class="head"><div><small>Studio administrator</small><h1>Business overview</h1></div><div class="tools"><button id="refresh">${icon('Refresh')}Refresh</button><button id="bell" disabled aria-label="Notifications">${icon('Bell')}<b id="count">0</b></button><a href="/admin.html#cms">Edit website ↗</a></div></div>
 <div class="head historyTools"><p id="sync" role="status">Loading dashboard…</p><div><button id="timeline" disabled>Activity history</button><button id="records" disabled>Export records ↓</button></div></div><section id="board"><div aria-hidden="true" class="cards placeholders"><article class="card"></article><article class="card"></article><article class="card"></article><article class="card"></article><article class="card"></article><article class="card"></article></div></section></main>
 <dialog id="panel"><div class="head"><h2 id="heading"></h2><button aria-label="Close" id="close">×</button></div><div id="details"></div></dialog>`
 window.onhashchange=()=>location.reload()
 let rows=[],clients=0,mode='requests',seen=new Set(),working=false
 try{seen=new Set(JSON.parse(localStorage.getItem('sp-seen-v2')||'[]'))}catch{}
 const empty=t=>'<p class="empty">'+t+'</p>'
 function row(x,title=label(x),line=x.fields.Name||x.type){
  return `<a class="entry" href="${link(x)}"><div><b>${esc(title)}</b><span>${esc(line)}</span></div><i class="${open(x)?'active':''}">${esc(x.status)}</i><strong>↗</strong></a>`
 }
 function panel(title,content){
  $('heading').textContent=title;$('details').innerHTML=content;$('panel').showModal()
 }
 $('close').onclick=()=>$('panel').close()
 function draw(){
  const {projects,ads,approved,paid,pending,months,notes,events,day}=report(rows)
  $('timeline').disabled=$('records').disabled=false
  $('timeline').onclick=()=>panel('Activity history',activity(rows).map(({x,date,action})=>row(x,action,date+' · '+label(x))).join('')||empty('No recorded activity.'))
  $('records').onclick=()=>{
   if(!confirm('Download private request, invoice and message records? Keep this file secure. Attachments, accounts and CMS content are excluded.'))return
   const a=document.createElement('a')
   a.download='Solutions-Path-records-'+day+'.json'
   a.href=URL.createObjectURL(new Blob([JSON.stringify({exportedAt:new Date().toISOString(),requests:rows},null,2)],{type:'application/json'}))
   a.click()
   setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }
  const unseen=events.filter(e=>!seen.has(e.key))
  $('count').textContent=unseen.length;$('bell').disabled=false
  $('bell').onclick=()=>{
   panel('Notifications',unseen.length?'<button id="read">Mark all as read</button>'+unseen.map(n=>row(n.x,label(n.x),n.text)).join(''):empty('No unread notifications.'))
   if($('read'))$('read').onclick=()=>{
    unseen.forEach(e=>seen.add(e.key))
    try{localStorage.setItem('sp-seen-v2',JSON.stringify([...seen]))}catch{}
    $('panel').close();draw()
   }
  }
  const monthPaid=paid.filter(x=>x.paidOn.startsWith(day.slice(0,7)))
  const cards=[
   ['Total clients',clients,'Verified accounts',null],
   ['Active projects',projects.filter(open).length,projects.filter(x=>x.status==='Completed').length+' completed',projects],
   ['Ad campaigns',ads.length,ads.filter(open).length+' active',ads],
   ['Pending enquiries',pending.length,'New or under review',pending],
   ['Approved quotes',amount(sum(approved)),approved.length+' original estimates',approved],
   ['Monthly revenue',amount(months.at(-1).revenue),monthPaid.length+' payments and refunds',monthPaid]]
  const max=Math.max(1,...months.map(m=>Math.abs(m[mode])))
  const messages=notes.map(n=>row(n.x,(n.m.who==='Studio'?'Studio':n.x.fields.Name||'Client')+' · '+label(n.x),n.m.text))
  const upcoming=ads.filter(x=>open(x)&&x.fields.Date>=day).sort((a,b)=>a.fields.Date.localeCompare(b.fields.Date))
  $('board').innerHTML=`<div class="cards">${cards.map(([name,value,hint,list],i)=>`<${list?'button data-card="'+i+'"':'article'} class="card c${i}"><span>${name}${list?'<em>↗</em>':''}</span><b>${value}</b><span>${hint}</span></${list?'button':'article'}>`).join('')}</div>
  <div class="split"><article><div class="head"><h2>Six-month activity</h2><div class="switch">${['requests','revenue'].map(k=>`<button data-mode="${k}" aria-pressed="${mode===k}">${k}</button>`).join('')}</div></div>
  <div class="chart">${months.map(m=>`<div title="${m.key} · ${mode==='requests'?m.requests:amount(m.revenue)}"><b>${m[mode].toLocaleString('en-IN')}</b><div style="height:${Math.max(2,118*Math.abs(m[mode])/max)}px"></div><span>${m.name}</span></div>`).join('')}</div>
  <p>${mode==='requests'?'Requests by month received':'Net receipts in NPR after refunds'} · Nepal time</p></article>
  <article><div class="head"><h2>Recent messages</h2><button id="all">View all</button></div>${messages.slice(0,3).join('')||empty('No messages yet.')}</article></div>
  <div class="split"><article><div class="head"><h2>Latest requests</h2><a href="/inbox.html">Inbox ↗</a></div>${rows.slice(0,5).map(x=>row(x)).join('')||empty('No requests yet.')}</article>
  <article><div class="head"><h2>Upcoming campaigns</h2><a href="/media.html?tab=Calendar">Calendar ↗</a></div>${upcoming.slice(0,4).map(x=>row(x,label(x),x.fields.Date)).join('')||empty('No open campaigns scheduled.')}</article></div>`
  $('all').onclick=()=>panel('Messages',messages.join('')||empty('No messages yet.'))
  document.querySelectorAll('[data-mode]').forEach(el=>el.onclick=()=>{mode=el.dataset.mode;draw()})
  document.querySelectorAll('[data-card]').forEach(el=>el.onclick=()=>{
   const [name,,,items]=cards[el.dataset.card]
   panel(name.startsWith('Active')?'Projects · all statuses':name,items.map(x=>row(x,label(x),name==='Monthly revenue'?x.paidOn+' · '+amount(+x.quote.amount):name==='Approved quotes'?amount(+x.quote.amount):x.fields.Name)).join('')||empty('No matching records.'))
  })
 }
 async function reload(){
  if(working)return
  working=true;$('refresh').disabled=true
  try{
   const [a,b]=await Promise.all(['/api/dashboard','/api/requests'].map(p=>fetch(p,{cache:'no-store',signal:AbortSignal.timeout(25000)})))
   if([401,403].includes(a.status)||[401,403].includes(b.status)){location.replace('/login.html?next=admin.html');return}
   if(!a.ok||!b.ok)throw Error()
   clients=(await a.json()).clients;rows=await b.json()
   draw()
   $('sync').textContent='Updated '+new Date().toLocaleString('en-GB',{timeZone:'Asia/Kathmandu',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})+' NPT'
  }catch{if($('board').querySelector('.placeholders'))$('board').replaceChildren();$('sync').innerHTML='Could not refresh. Check the connection and retry. <a href="/admin.html#cms">Open CMS ↗</a>'}
  finally{working=false;$('refresh').disabled=false}
 }
 $('refresh').onclick=reload
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)reload()})
 setInterval(()=>{if(!document.hidden&&!$('panel').open)reload()},60000)
 await reload()
}
