export const today=()=>new Date(Date.now()+345*60000).toISOString().slice(0,10)
function requireValue(ok){if(!ok)throw Object.assign(Error('Check service names, prices, discount and VAT.'),{status:400})}
export function cents(value){
 requireValue(typeof value==='string'&&/^\d{1,10}(\.\d{1,2})?$/.test(value))
 return Math.round(Number(value)*100)
}
export function price(items,discount='0',vat='0'){
 requireValue(Array.isArray(items)&&items.length>0&&items.length<=20)
 const lines=items.map(({name,rate,qty})=>{
  requireValue(typeof name==='string'&&name.trim()&&name.length<=100&&Number.isInteger(qty)&&qty>0&&qty<=999&&cents(rate)>0)
  return {name:name.trim(),qty,rate}
 })
 const sub=lines.reduce((n,l)=>n+l.qty*cents(l.rate),0),net=sub-cents(discount),bp=cents(vat)
 requireValue(sub<=99999999999&&net>0&&bp<=10000)
 const tax=Math.round(net*bp/10000)
 return {items:lines,discount,vat,sub,tax,amount:((net+tax)/100).toFixed(2)}
}
export function ledger(d){
 const total=cents(String(d.quote.amount)),entries=d.payments?.length?d.payments:d.paidOn?[{date:d.paidOn,amount:String(d.quote.amount),method:'Legacy'}]:[]
 const events=d.invoiceHistory||[]
 const returns=events.filter(e=>e.kind==='return')
 const refunds=events.filter(e=>e.kind==='refund')
 const sum=list=>list.reduce((n,p)=>n+cents(p.amount),0)
 const received=sum(entries),returned=sum(returns),refunded=sum(refunds),paid=received-refunded
 const net=d.cancelled||d.trashed?0:total-returned
 const due=Math.max(0,net-paid),refundDue=Math.max(0,paid-net)
 const state=d.trashed?'Trash':d.cancelled?'Cancelled':refundDue?'Refund due':!net?'Returned':!paid?'Unpaid':due?'Partially paid':'Paid'
 return {entries,received,returned,refunded,paid,net,due,refundDue,state,refunds}
}
export function fiscalYear(d){
 const year=/^SPT-INV-(\d{4})-(\d{2})-/.exec(d.invoiceNo||'')
 return year?year[1]+'/'+year[2]:'Earlier records'
}
export function canTrash(d){
 const l=ledger(d)
 return !d.trashed&&!l.paid&&!l.refundDue&&(!l.received||!l.net)
}
export function legacyInvoiceNo(d){
 return 'INV-'+d.id.replaceAll('-','').slice(0,12).toUpperCase()
}
export function docNo(d,invoice=false){
 if(invoice)return /^SPT-INV-\d{4}-\d{2}-\d{4,}$/.test(d.invoiceNo)?d.invoiceNo:legacyInvoiceNo(d)
 return 'QT-'+d.id.replaceAll('-','').slice(0,12).toUpperCase()+'-R'+(d.quote.version||1)
}

export function documentDate(d,invoice){
 const date=invoice?d.invoiced:d.quote.issued
 return date?{label:invoice?'Approval date':'Quote date',date}:{label:'PDF generated (NPT)',date:today()}
}
export function invoiceSummary(rows){
 const totals={total:0,paid:0,due:0}
 for(const d of rows){
  if(d.quote?.state!=='Approved')continue
  const {paid,due,net}=ledger(d)
  totals.total+=net
  totals.paid+=paid
  totals.due+=due
 }
 return totals
}
export function matchInvoice(d,query,state){
 if(d.quote?.state!=='Approved')return false
 const status=ledger(d).state
 const text=[docNo(d,true),legacyInvoiceNo(d),status,d.quote.amount,d.quote.scope,...Object.values(d.fields)].join(' ')
 return (!state||state===status||(state==='Returns'&&ledger(d).returned>0))&&text.toLowerCase().includes(query.trim().toLowerCase())
}
