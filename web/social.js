const networks={
 Website:['','M2 12h20M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20M12 2q-9 10 0 20 9-10 0-20'],
 LinkedIn:['linkedin.com','M4 9v12M4 4v.4M10 21V9m0 5c0-6 10-7 10 0v7'],
 Facebook:['facebook.com','M14 22V13h3l.6-4H14V7q0-2 2-2h2V2h-3q-5 0-5 5v2H7v4h3v9'],
 Instagram:['instagram.com','M8 2h8q6 0 6 6v8q0 6-6 6H8q-6 0-6-6V8q0-6 6-6M16 12a4 4 0 1 0-8 0 4 4 0 1 0 8 0M17.5 6.5v.2'],
 X:['x.com twitter.com','M3 3h5l13 18h-5ZM3 21l7-8m4-4 6-6'],
 GitHub:['github.com','M9 22v-4q0-2 1-2c-5 0-8-5-5-9L5 3l4 2q3-1 6 0l4-2v4c3 4 0 9-5 9q1 0 1 2v4M9 20c-5 1-4-3-7-3'],
 YouTube:['youtube.com youtu.be','M6 5h12q4 0 4 4v6q0 4-4 4H6q-4 0-4-4V9q0-4 4-4M10 9l5 3-5 3Z'],
 TikTok:['tiktok.com','M14 2v14a5 5 0 1 1-5-5M14 2q1 6 7 6']
}
export const platforms=Object.keys(networks)
export function profileURL(key,raw){
 const value=String(raw??'').trim()
 if(!platforms.includes(key)||!value||/[\s\\<>"]/.test(value))return ''
 try{
  const url=new URL(/^https?:\/\//i.test(value)?value:'https://'+value)
  if(!['http:','https:'].includes(url.protocol)||url.username||url.password||!url.hostname.includes('.'))return ''
  const hosts=networks[key][0]
  if(hosts&&(!hosts.split(' ').some(h=>url.hostname===h||url.hostname.endsWith('.'+h))||url.pathname==='/'))return ''
  return url.href
 }catch{return ''}
}
export function iconFor(key){
 return '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+(key==='LinkedIn'?3:1.8)+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+networks[key][1]+'"/></svg>'
}
export function profileIcons(person,escape){
 const links=platforms.map(key=>{
  const href=profileURL(key,person[key])
  if(!href)return ''
  return '<a href="'+escape(href)+'" target="_blank" rel="noopener noreferrer" aria-label="'+escape(person.Name)+' · '+key+'" title="'+key+'">'+iconFor(key)+'</a>'
 }).join('')
 return links?'<div class="profileIcons">'+links+'</div>':''
}
