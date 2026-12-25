// Delivery stays off until both domain verification and explicit activation.
if(typeof Deno!=='undefined')console.info('Portal notifications: '+(!Deno.env.get('SP_RESEND_KEY')?'key missing':Deno.env.get('SP_EMAIL_ENABLED')==='true'?'enabled':'disabled'))
const site='https://solutionspathtechnology.com.np'
const address='solutionspathtechnology.com.np'
const categories={Projects:'info',Advertising:'info',Academy:'info',Careers:'careers',Support:'support'}
export function noticeFor(before,after,staff){
 if(!before)return 'New request received'
 if(after.invoiceHistory?.length>(before.invoiceHistory?.length||0))return 'Invoice updated'
 if(after.payments?.length>(before.payments?.length||0)||after.paidOn&&!before.paidOn)return 'Payment recorded'
 if(after.quote?.state==='Approved'&&before.quote?.state!=='Approved')return 'Quotation approved'
 if(staff&&after.quote&&JSON.stringify(after.quote)!==JSON.stringify(before.quote))return 'Quotation ready for review'
 if(after.notes?.length>(before.notes?.length||0))return 'New message in your workspace'
 if(after.status!==before.status)return 'Request status updated'
 return ''
}
export async function notify({before,row,staff,lookup,send=fetch,key}){
 const event=noticeFor(before,row.payload,staff)
 if(!event||!key||!Object.hasOwn(categories,row.payload.type))return
 const toClient=staff&&!!before
 const mailbox=categories[row.payload.type]+'@'+address
 let to=mailbox
 if(toClient){
  if(!row.owner_id)return
  const user=await lookup(row.owner_id)
  if(user?.id!==row.owner_id||!user.email_confirmed_at||user.is_anonymous||!user.email||/[\s,;<>]/.test(user.email))return
  to=user.email
 }
 const link=site+(toClient?'/client.html':'/inbox.html')+'?request='+encodeURIComponent(row.id)
 const body=JSON.stringify({from:'Solutions Path <info@'+address+'>',to:[to],...(toClient?{reply_to:mailbox}:{}),subject:'Solutions Path · '+event,text:event+'.\n\nSign in to view the details in your private workspace.\n'+link+'\n\nSolutions Path Technology Pvt. Ltd.\n'+site})
 const id='sp-'+row.id+'-'+row.revision+'-'+(toClient?'client':'studio')
 for(let i=0;i<2;i++){
  try{
   const r=await send('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','Idempotency-Key':id},body,signal:AbortSignal.timeout(6000)})
   if(r.ok)return
   if(r.status<500&&r.status!==429)break
  }catch{}
  if(!i)await new Promise(resolve=>setTimeout(resolve,1000))
 }
 throw Error('Notification unavailable')
}
export function scheduleNotice(before,row,staff,lookup){
 try{
  if(Deno.env.get('SP_EMAIL_ENABLED')!=='true')return
  if(before&&Deno.env.get('SP_EMAIL_UPDATES')!=='true')return
  const key=Deno.env.get('SP_RESEND_KEY')
  if(!key)return
  const task=notify({before,row,staff,lookup,key}).catch(()=>console.warn('Portal email delivery failed'))
  globalThis.EdgeRuntime?.waitUntil(task)
 }catch{console.warn('Portal notification unavailable')}
}
