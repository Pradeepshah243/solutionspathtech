import {PDFDocument,rgb,fontkit} from './pdf-lib.js'
import {docNo,today,ledger,cents,documentDate} from './billing.js'
const navy=rgb(.045,.10,.23),blue=rgb(.08,.24,.84),gray=rgb(.31,.39,.51),pale=rgb(.94,.96,1),white=rgb(1,1,1)
const fmt=p=>(p/100).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})
export async function downloadPDF(d,invoice,C,entry=null){
 const q=d.quote,l=ledger(d),ref=docNo(d,invoice),doc=await PDFDocument.create()
 if(invoice&&q.state!=='Approved')throw Error('Approval required')
 const receipt=entry!==null
 if(receipt&&(!invoice||!Number.isInteger(entry)||!l.entries[entry]))throw Error('Payment required')
 const no=receipt?ref+'-P'+String(entry+1).padStart(2,'0'):ref
 doc.setTitle(no);doc.setAuthor(C.Company);doc.registerFontkit(fontkit)
 const [regular,bold]=await Promise.all(['400Regular','700Bold'].map(async f=>doc.embedFont(await (await fetch('/DMSans_'+f+'.ttf')).arrayBuffer())))
 const svg=new DOMParser().parseFromString(await (await fetch('/SP.svg')).text(),'image/svg+xml')
 let page,y
 const rect=(x,t,width,height,color)=>page.drawRectangle({x,y:842-t-height,width,height,color})
 const pending=[],ctx=document.createElement('canvas').getContext('2d')
 const latin=s=>/^[\x20-\x7e\u00a0-\u00ff\u2010-\u2026]*$/.test(s)
 function width(s,size,b){
  if(latin(s))return (b?bold:regular).widthOfTextAtSize(s,size)
  ctx.font=(b?'bold ':'')+size+'px sans-serif'
  return ctx.measureText(s).width
 }
 const text=(s,x,t,size=10,color=navy,b=false,right=false)=>{
  s=String(s).replace(/\s+/g,' ')
  if(!latin(s)){
   const target=page,w=Math.ceil(width(s,size,b))+3,h=Math.ceil(size*1.7)
   const canvas=document.createElement('canvas')
   canvas.width=w*4;canvas.height=h*4
   const g=canvas.getContext('2d');g.scale(4,4)
   g.fillStyle='rgb('+[color.red,color.green,color.blue].map(n=>Math.round(n*255)).join(',')+')'
   g.font=(b?'bold ':'')+size+'px sans-serif'
   g.fillText(s,0,size*1.15)
   pending.push(doc.embedPng(canvas.toDataURL()).then(img=>target.drawImage(img,{x:right?x-w:x,y:842-t+size*1.15-h,width:w,height:h})))
   return
  }
  page.drawText(s,{x:x-(right?width(s,size,b):0),y:842-t,size,font:b?bold:regular,color})
 }
 function start(){
  page=doc.addPage([595,842])
  rect(0,0,595,6,blue)
  for(const path of svg.querySelectorAll('path'))page.drawSvgPath(path.getAttribute('d'),{x:40,y:802,scale:.068,color:blue})
  text('Solutions Path',94,55,16,navy,true);text('TECHNOLOGY PVT. LTD.',94,69,7,gray,true)
  text(receipt?'PAYMENT RECEIPT':invoice?(d.trashed?'REMOVED':d.cancelled?'CANCELLED':!l.net?'RETURNED':'PRO FORMA INVOICE'):'QUOTATION',555,54,19,blue,true,true);text(no,555,71,10,gray,true,true)
  rect(40,94,515,1,pale);y=119
 }
 const room=h=>{if(y+h>755)start()}
 function para(value,max=510,size=10,b=false,color=navy){
  const lines=[];let line=''
  for(const word of String(value||'').split(/\s+/)){
   if(width(line+' '+word,size,b)>max&&line){lines.push(line);line=''}
   if(line)line+=' '
   for(const c of word){if(width(line+c,size,b)>max){lines.push(line);line=''}line+=c}
  }
  if(line)lines.push(line)
  for(const s of lines){room(size+5);text(s,40,y,size,color,b);y+=size+5}
 }
 start()
 text('PREPARED FOR',40,y,9,blue,true)
 const stamp=receipt?{label:'Payment date',date:l.entries[entry].date}:documentDate(d,invoice)
 text(stamp.label,555,y,9,gray,false,true)
 text(stamp.date,555,y+20,11,navy,true,true)
 y+=21;para(d.fields.Name,320,14,true);para(d.fields.Email,320,10,false,gray)
 y+=15
 if(receipt){
  const payment=l.entries[entry]
  para('Invoice reference   /   '+ref,510,11,true,blue)
  para(q.scope)
  y+=18;room(150)
  rect(40,y,515,55,pale)
  text('Amount received (NPR)',54,y+33,12,navy,true)
  text(fmt(cents(payment.amount)),540,y+33,18,blue,true,true)
  y+=80
  para('Method   /   '+payment.method)
  para('Current invoice status   /   '+l.state)
  para('Total refunded on this invoice (NPR)   /   '+fmt(l.refunded))
  para('Balance due today (NPR)   /   '+fmt(l.due))
  para('This receipt covers the listed payment only.',510,10,false,gray)
 }else{
 para(q.scope);y+=10
 function header(){
  room(70);rect(40,y,515,28,navy)
  for(const [s,x] of [['SERVICE',51],['QTY',344],['RATE',431],['TOTAL (NPR)',544]])text(s,x,y+18,9,white,true,x!==51)
  y+=48
 }
 header()
 for(const a of q.items||[{name:d.fields.Interest||d.fields.Publication||d.type,rate:q.amount,qty:1}]){
  if(y+85>755)header()
  text(a.qty,344,y,10,gray,false,true);text(fmt(cents(a.rate)),431,y,10,gray,false,true);text(fmt(cents(a.rate)*a.qty),544,y,10,navy,true,true)
  y-=1
  const name=a.name
  let line=''
  for(const word of name.split(/\s+/)){
   if(line&&width(line+' '+word,10)>254){text(line,51,y);y+=14;line=''}
   if(line)line+=' '
   for(const ch of word){if(width(line+ch,10)>254){text(line,51,y);y+=14;line=''}line+=ch}
  }
  text(line,51,y);y+=14;rect(40,y,515,1,pale);y+=22
 }
 room(190)
 function pair(key,n,accent=false){
  if(accent)rect(260,y-17,295,27,pale)
  text(key,272,y,10,accent?blue:gray,accent);text(fmt(n),544,y,11,accent?blue:navy,true,true);y+=accent?32:22
 }
 pair('Subtotal',q.sub??cents(q.amount));pair('Discount',-cents(q.discount||'0')||0);pair('VAT ('+(q.vat||0)+'%)',q.tax||0)
 pair('Total (NPR)',cents(q.amount),true)
 if(invoice){
  room(180)
  if(d.cancelled||d.trashed)pair('Voided',-cents(q.amount))
  else if(l.returned)pair('Returns',-l.returned)
  if(l.returned||d.cancelled||d.trashed)pair('Net total',l.net)
  pair('Received',l.received)
  if(l.refunded)pair('Refunded',l.refunded)
  if(l.refundDue)pair('Refund due',l.refundDue,true)
  pair('Balance due (NPR)',l.due,true)
  room(45);text('PAYMENT HISTORY   /   '+l.state.toUpperCase(),40,y,10,blue,true);y+=21
  if(!l.entries.length)para('No payments recorded.')
  for(const p of l.entries){
   room(22);text(p.date,40,y);text(p.method,180,y);text('NPR '+fmt(cents(p.amount)),555,y,10,navy,true,true);y+=22
  }
  for(const e of d.invoiceHistory||[]){
   room(24);text(e.date,40,y);text(e.kind.toUpperCase()+(e.method?' / '+e.method:''),180,y)
   if(e.amount)text('NPR '+fmt(cents(e.amount)),555,y,10,navy,true,true)
   y+=22
  }
 }else{room(38);para('Status · '+q.state,500,11,true,blue);para('Review the scope and confirm your decision in the client portal.',500,10,false,gray)}
 }
 for(const [i,p] of doc.getPages().entries()){
  page=p;rect(40,770,515,1,pale)
  text('Solutions Path Technology Pvt. Ltd.   /   Reg. 322165   /   Kathmandu, Nepal',40,788,9,navy,true)
  text(String(C.Email||'').slice(0,55)+'   ·   '+String(C.Phone||'').slice(0,25),40,803,9,gray)
  text('Generated '+today()+' NPT   ·   '+(invoice?'For payment reference only. Not a tax invoice.':'For review only.'),40,820,8,gray)
  text((i+1)+' / '+doc.getPageCount(),555,820,9,blue,true,true)
 }
 await Promise.all(pending)
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([await doc.save()],{type:'application/pdf'}));a.download=no+'.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
