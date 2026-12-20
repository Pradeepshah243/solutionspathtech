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
 const paid=entries.reduce((n,p)=>n+cents(p.amount),0)
 return {entries,paid,due:total-paid,state:!paid?'Unpaid':paid===total?'Paid':'Partially paid'}
}
export function docNo(d,invoice=false){
 return (invoice?'INV-':'QT-')+d.id.replaceAll('-','').slice(0,12).toUpperCase()+(invoice?'':'-R'+(d.quote.version||1))
}
