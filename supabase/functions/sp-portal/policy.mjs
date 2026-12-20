import {price,ledger,today,cents} from './billing.js'
import {isDeepStrictEqual as same} from 'node:util'
export function check(ok,status=400){if(!ok)throw Object.assign(Error('Invalid operation'),{status})}
export function published(site){
 let s=structuredClone(site)
 s.Company.People=s.Company.Visible?s.Company.People.filter(p=>p.Visible===true):[]
 return s
}
export function amend(row,input,uid,isAdmin){
 const old=row.payload, next=structuredClone(old)
 check(isAdmin||row.owner_id===uid,403)
 const history=old.notes??[], notes=input.notes??[]
 check(Array.isArray(notes)&&notes.length>=history.length&&notes.length<=history.length+1&&same(history,notes.slice(0,history.length)),403)
 if(notes.length>history.length){
  const {text}=notes.at(-1)
  check(typeof text==='string'&&text.trim()&&text.length<=500)
  next.notes=[...history,{who:isAdmin?'Studio':'Client',text,at:new Date().toISOString()}]
 }
 check(same(input.payments,old.payments)&&same(input.invoiced,old.invoiced),403)
 if(input.payment!==undefined){
  check(isAdmin&&old.quote?.state==='Approved'&&input.paidOn===old.paidOn,403)
  const {amount,date,method}=input.payment
  const {due,entries}=ledger(old)
  check(cents(amount)>0&&cents(amount)<=due&&entries.length<200)
  check(['Bank','Cash','Wallet','Other'].includes(method))
  check(typeof date==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(date)&&date<=today()&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date)
  next.payments=[...entries,{amount,date,method,at:new Date().toISOString()}]
  if(cents(amount)===due)next.paidOn=next.payments.map(p=>p.date).sort().at(-1)
 }else if(input.paidOn!==old.paidOn){
  check(!old.payments?.length,403)
  check(isAdmin&&old.quote?.state==='Approved',403)
  const date=input.paidOn
  if(date===null)delete next.paidOn
  else{
   const today=new Date(Date.now()+345*60000).toISOString().slice(0,10)
   check(typeof date==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(date)&&date<=today&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date)
   next.paidOn=date
  }
 }
 if(isAdmin){
  check(['New','Under review','Ready for discussion','In progress','Completed','Closed'].includes(input.status))
  next.status=input.status
  if(!same(input.quote,old.quote)){
   const q=input.quote
   check(old.quote?.state!=='Approved'&&q?.state==='Awaiting review'&&cents(q.amount)>0&&typeof q.scope==='string'&&q.scope.trim()&&q.scope.length<=180)
   const calculated=q.items?price(q.items,q.discount,q.vat):null
   if(calculated)check(calculated.amount===q.amount)
   next.quote={amount:q.amount,...calculated,scope:q.scope.trim(),state:q.state,issued:today(),version:(old.quote?.version||0)+1}
  }
  if(input.metrics){
   check(old.type==='Advertising'&&Object.entries(input.metrics).every(([k,v])=>['Reach','Views','Clicks'].includes(k)&&/^\d{0,12}$/.test(v)))
   next.metrics=input.metrics
  }
 }else{
  check(same(old.metrics,input.metrics),403)
  if(!same(old.quote,input.quote)){
   check(old.quote?.state==='Awaiting review'&&same(input.quote,{...old.quote,state:'Approved'})&&input.status==='In progress'&&!['Closed','Completed'].includes(old.status),403)
   next.quote={...old.quote,state:'Approved'}
   next.status='In progress'
   if(row.id)next.invoiced=today()
  }else check(input.status===old.status,403)
 }
 return next
}
