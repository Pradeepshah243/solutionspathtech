import {normalize,reconcile} from './content.js'
import {platforms,profileURL,iconFor} from './social.js'
export function editor(site,defaults,rev,esc){
const $=id=>document.getElementById(id)

document.title='Website CMS • Solutions Path'
let saved=JSON.stringify(site),tab='Home',map=[],dirty=false,busy=false
const tabs={Home:'Homepage',Brand:'Brand & SEO',Layout:'Navigation & order',Services:'Services',Products:'Products & work',Media:'Media & ads',Academy:'Academy',Company:'Company & team',Contact:'Contact & footer',Studio:'Insights & careers'}
const icons=['M3 10L12 3L21 10V21H15V14H9V21H3Z','M4 20L6 14L17 3L21 7L10 18ZM14 6L18 10','M3 5H21M3 12H21M3 19H21','M3 8H21V21H3ZM8 8V4H16V8M3 13H21','M12 2L22 7V17L12 22L2 17V7ZM2 7L12 12L22 7M12 12V22','M3 10H7L20 4V19L7 14H3ZM7 14L9 21H6L4 14','M1 9L12 4L23 9L12 14ZM5 11V17Q12 22 19 17V11','M12 13A5 5 0 1 0 12 3A5 5 0 1 0 12 13M3 22Q3 14 12 14T21 22','M2 5H22V19H2ZM2 5L12 13L22 5']
document.body.innerHTML=`<div class="shell"><aside><a class="brand" href="/"><img src="SP.svg" alt="">Solutions Path</a><a href="/admin.html">← Dashboard</a><small>WEBSITE CMS</small><button onclick="signOut()">Sign out</button><div id="links"></div><div class="bottom"><a href="/media.html">Media dashboard ↗</a><a href="/inbox.html">Manage requests ↗</a><a href="/client.html">Client portal ↗</a><a href="/" target="_blank">View website ↗</a></div></aside>
<div class="workspace"><div class="tools bar"><select aria-label="Edit section" id="jump">${Object.entries(tabs).map(([k,t])=>`<option value="${k}">${t}</option>`).join('')}</select><b id="state" role="status"></b><div class="row"><button id="discard">Discard changes</button><button class="btn alt" id="preview">Preview ↗</button><button class="btn" id="commit">Save changes</button></div></div>
<main><div class="label">Website content</div><h2 id="title"></h2><p id="hint"></p><div id="fields"></div><button id="reset">Restore section defaults</button></main></div></div><div id="toast" role="status" hidden></div>`
let timeout
function note(s){$('toast').textContent=s;$('toast').hidden=false;clearTimeout(timeout);timeout=setTimeout(()=>$('toast').hidden=true,5000)}
function status(){dirty=JSON.stringify(site)!==saved;$('state').textContent=!rev?'Offline · read only':busy?'Saving…':dirty?'Unsaved changes':'Up to date';$('commit').disabled=!rev||busy||!dirty;$('discard').disabled=!dirty||busy;$('fields').inert=busy||!rev;$('reset').disabled=busy||!rev}
function go(k){tab=k;draw();window.scrollTo(0,0)}
$('jump').onchange=e=>go(e.target.value)
function field(o,key){
 const v=o[key],id=map.push([o,key])-1,attr='data-field="'+id+'"'
 if(typeof v==='boolean')return `<label class="toggle"><input type="checkbox" ${attr} ${v?'checked':''}>${key}</label>`
 if(key==='Logo'||key==='Image')return `<div class="upload"><img src="${esc(v|| (key==='Logo'?'/SP.svg':o===site.Home?'/path.webp':'/SP.svg'))}" alt="" ${!v&&key==='Image'&&o!==site.Home?'hidden':''}><label>${key} · Photo · up to 10 MB<input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.heic,.heif,.webp,.png" ${attr}><small role="status">JPG, PNG, WebP or device-supported HEIC</small></label>${v?`<button data-clear="${id}">Remove</button>`:''}</div>`
 if(key==='Category')return `<label>Category<select ${attr}>${site.Services.Tabs.map((a,i)=>`<option value="${i}" ${i===v?'selected':''}>${esc(a.Name)}</option>`).join('')}</select></label>`
 if(['Heading','Features','Description','Meta description','Deliverables'].includes(key))return `<label>${key}${key==='Features'?' · one per line':''}<textarea ${attr} maxlength="1600">${esc(v)}</textarea></label>`
 return `<label>${key}<input ${attr} type="${key==='Accent'?'color':key==='Email'?'email':key==='URL'?'url':'text'}" value="${esc(v)}" maxlength="250"></label>`
}
function fields(o){
 const person=site.Company.People.includes(o)
 const base=Object.keys(o).filter(k=>!Array.isArray(o[k])&&(!person||!platforms.includes(k))).map(k=>field(o,k)).join('')
 if(!person)return base
 return base+'<fieldset class="socialFields"><legend>Website & social profiles</legend><p>Optional. Only filled links appear on public profiles.</p>'+platforms.map(k=>{
  const id=map.push([o,k])-1
  return '<label><span>'+iconFor(k)+k+'</span><input data-field="'+id+'" inputmode="url" autocapitalize="none" spellcheck="false" maxlength="500" placeholder="https://…" value="'+esc(o[k]||'')+'"></label>'
 }).join('')+'</fieldset>'
}
function draw(){
 map=[];$('title').textContent=tabs[tab];$('jump').value=tab
 $('hint').textContent=({Home:'Edit the opening message, buttons and main image.',Layout:'Move sections to change both the homepage and menu order. Edit menu labels inside each section.',Media:'Manage publications and the packages shown in the ad request form.',Brand:'Set the logo, accent colour and page metadata. Maintenance mode replaces the homepage with a notice.',Products:'Manage project status and planned features. Enable Calculator only for Ceiling Pro.'})[tab]||'Edit this section, preview your changes and save to your website.'
 $('links').innerHTML=Object.keys(tabs).map((k,i)=>`<button data-tab="${k}" class="${k===tab?'active':''}"><svg viewBox="0 0 24 24"><path d="${icons[i]||icons[3]}"/></svg>${tabs[k]}</button>`).join('')
 let obj=site[tab],base=fields(obj)
 $('fields').innerHTML=(base?'<article>'+base+'</article>':'')+Object.entries(obj).filter(([k,v])=>Array.isArray(v)).map(([key,items])=>{
 const fixed=['Tabs','Shortcuts','Sections'].includes(key),move=!['Tabs','Shortcuts'].includes(key)
 return `<div class="bar listTitle"><h3>${key==='Items'?tab:key} <small>${items.length}</small></h3>${fixed?'':`<button data-op="add" data-list="${key}">＋ Add item</button>`}</div>`+items.map((item,i)=>`<article data-item="${key}${i}"><div class="bar"><b>${esc(item.Name||'New item')}</b><div class="row">${(move?['up','down']:[]).concat(fixed?[]:['remove']).map((act,j)=>`<button data-list="${key}" data-i="${i}" data-op="${act}" aria-label="${act} ${esc(item.Name)}" ${(j===0&&i===0)||(j===1&&i===items.length-1)?'disabled':''}>${['↑','↓','Remove'][j]}</button>`).join('')}</div></div>${key==='Sections'?'':fields(item)}</article>`).join('')}).join('')
 status()
}
$('links').onclick=e=>{let b=e.target.closest('[data-tab]');if(b)go(b.dataset.tab)}
$('fields').oninput=e=>{const t=e.target;if(!t.dataset.field||t.type==='file')return;const [o,k]=map[t.dataset.field];o[k]=t.type==='checkbox'?t.checked:k==='Category'?Number(t.value):t.value;status()}
$('fields').onchange=async e=>{
 let t=e.target;if(t.type!=='file'||!t.files[0])return
 let [o,k]=map[t.dataset.field]
 const file=t.files[0]
 t.value=''
 const feedback=t.parentElement.querySelector('small')
 const report=message=>{feedback.textContent=message;note(message)}
 if(file.size>10*1024*1024)return report('This file exceeds 10 MB. Choose a smaller image.')
 if(!/^(image\/(png|jpe?g|webp|heic|heif))$/i.test(file.type)&&!/[.](jpe?g|png|webp|heic|heif)$/i.test(file.name))return report('Choose a JPG, PNG, WebP or HEIC photo.')
 if(busy)return report('Please wait for the current operation.')
 busy=true;status()
 $('state').textContent='Preparing photo…'
 feedback.textContent='Preparing preview…'
 const person=site.Company.People.includes(o)
 try{
  const image=await preparePhoto(file,k==='Logo'?600:person?900:1400,person?360000:1450000)
  if(!t.isConnected)return note('Editor changed. Select the photo again.')
  o[k]=image
  const wrap=t.closest('.upload'),photo=wrap.querySelector('img')
  photo.src=image;photo.hidden=false
  if(!wrap.querySelector('[data-clear]'))wrap.insertAdjacentHTML('beforeend','<button data-clear="'+t.dataset.field+'">Remove</button>')
  report('Photo ready · '+Math.ceil(image.length*.75/1024)+' KB. Save changes to publish.')
 }catch{report('Cannot decode this photo on this device. Export it as JPEG and retry.')}
 finally{busy=false;status()}
}
$('fields').onclick=e=>{
 let b=e.target.closest('button');if(!b)return
 if(b.hasAttribute('data-clear')){let [o,k]=map[b.dataset.clear];o[k]='';draw();return}
 let {list,op}=b.dataset,a=site[tab][list],i=Number(b.dataset.i)
 if(op==='remove'){if(!confirm('Remove this item from your draft?'))return;a.splice(i,1)}
 else if(op==='add'){let v=structuredClone(defaults[tab][list][0]);for(let k of Object.keys(v))if(typeof v[k]==='string')v[k]='';a.push(v);i=a.length-1}
 else{let j=i+(op==='up'?-1:1);[a[i],a[j]]=[a[j],a[i]];i=j}
 draw();document.querySelector('[data-item="'+list+i+'"]')?.scrollIntoView({block:'center'})
}
$('reset').onclick=()=>{if(confirm('Replace this section with its original content in the draft?')){site[tab]=structuredClone(defaults[tab]);draw()}}
$('discard').onclick=()=>{if(confirm('Discard all unsaved edits?')){site=JSON.parse(saved);draw()}}
$('preview').onclick=()=>{try{sessionStorage.setItem('spPreview',JSON.stringify(site));window.open('/?draft#'+(site[tab].Visible?tab.toLowerCase():'home'),'_blank')}catch{note('Preview storage is full. Reduce image sizes.')} }
async function reviewConflict(){
 const read=async path=>fetch(path,{cache:'no-store',signal:AbortSignal.timeout(15000)})
 const r=await read('/content.json')
 const version=r.headers.get('x-revision')
 if(!r.ok||!version||!(await (await read('/session')).json()).admin)throw Error('Cannot refresh. Keep this tab open and sign in as admin in another tab.')
 const latest=normalize(await r.json(),defaults)
 const {draft,conflicts}=reconcile(JSON.parse(saved),site,latest)
 if(conflicts.length){
  const box=document.createElement('dialog')
  box.innerHTML='<h3>Review simultaneous edits</h3><p>Choose which version of each section to keep. Other edits will be combined. Nothing will be published yet.</p><form method="dialog">'+conflicts.map((k,i)=>'<label>'+esc(tabs[k]||k)+'<select required name="pick'+i+'"><option value="">Choose a version</option><option value="remote">Use latest saved section</option><option value="local">Keep my entire section</option></select></label>').join('')+'<div class="row"><button value="cancel" formnovalidate>Cancel</button><button class="btn" value="review">Review draft</button></div></form>'
  document.body.append(box)
  await new Promise(resolve=>{box.onclose=resolve;box.showModal()})
  box.remove()
  if(box.returnValue!=='review')return note('Draft unchanged. Export content to keep a copy.')
  const choices=box.querySelectorAll('select')
  conflicts.forEach((k,i)=>{if(choices[i].value==='remote')draft[k]=latest[k]})
 }
 saved=JSON.stringify(latest);site=draft;rev=version
 go(conflicts[0]||tab)
 note(dirty?'Draft updated with recent changes. Review before saving.':'Up to date with the latest save.')
}
$('commit').onclick=async()=>{
 for(let [name,obj] of Object.entries(site)){
 for(let item of [obj,...Object.values(obj).filter(Array.isArray).flat()]){
 for(let k of ['Name','Navigation','Headline','Email','Heading'])if(k in item&&!item[k].trim()){go(name);note('Please complete '+k+' before saving.');return}
 if(site.Company.People.includes(item))for(const key of platforms){
  if(item[key]?.trim()&&!profileURL(key,item[key])){
   go('Company')
   const index=map.findIndex(([obj,k])=>obj===item&&k===key)
   document.querySelector('[data-field="'+index+'"]')?.focus()
   return note('Check the '+key+' link for '+item.Name+'. Paste the complete profile URL.')
  }
 }
 if(item.URL&&!/^https?:\/\/[^\s]+$/i.test(item.URL)){go(name);note('Use a full link beginning with https://');return}
 }}
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(site.Contact.Email)){go('Contact');note('Check the contact email.');return}
 busy=true;status()
 try{const body=JSON.stringify(site),r=await fetch('/content.json',{method:'PUT',headers:{'Content-Type':'application/json','x-revision':rev},body})
 if(r.status===409){await reviewConflict();return}
 if(!r.ok)throw Error([401,403].includes(r.status)?'Keep this tab open. Sign in as admin in another tab, then retry.':r.status===413?'Images too large. Remove or reduce them.':'Changes were not saved. Please retry.')
 rev=(await r.json()).version;try{localStorage.setItem("spPrevious",saved)}catch{}saved=body;note('Saved to your website.')
 }catch(e){note(e.message)}finally{busy=false;status()}
}
window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=''}}
const actions=document.createElement('div');actions.className='adminActions';actions.innerHTML='<button id="history">Restore previous save</button><button id="export">Export content ↓</button><button id="assets">Image library</button>';document.querySelector('main').append(actions)
$('export').onclick=()=>{let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(site,null,2)],{type:'application/json'}));a.download='Solutions-Path-content.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)}
$('history').onclick=()=>{if(busy)return;const old=localStorage.getItem('spPrevious');if(!old)return note('No previous save in this browser yet.');if(confirm('Load the last saved backup as an editable draft?')){site=normalize(JSON.parse(old),defaults);go('Home')}}
$('assets').onclick=()=>{let images=[...new Set(JSON.stringify(site).match(/data:image\/(?:png|webp|jpeg);base64,[A-Za-z0-9+/=]+/g)||[])];let box=document.createElement('dialog');box.innerHTML='<button class="btn" autofocus>Close</button><h3>Website images</h3><p>Select an image to download it for reuse.</p><div class="grid">'+images.map((src,i)=>`<a download="SP-${i+1}.${src.split('/')[1].split(';')[0]}" href="${src}"><img style="width:100%;height:150px;object-fit:contain" src="${src}" alt="Download image ${i+1}"></a>`).join('')+'</div>';document.body.append(box);box.querySelector('button').onclick=()=>box.close();box.onclose=()=>box.remove();box.showModal()}


window.onhashchange=()=>location.reload()
draw()
}

export async function preparePhoto(file,limit,maxLength=1450000){
 let im
 try{im=await createImageBitmap(file,{imageOrientation:"from-image"})}
 catch{
  const url=URL.createObjectURL(file)
  try{im=new Image();im.src=url;await im.decode()}finally{URL.revokeObjectURL(url)}
 }
 try{
  const canvas=document.createElement('canvas')
  for(let size=limit;size>=180;size=Math.floor(size*.75)){
   const scale=Math.min(1,size/Math.max(im.width,im.height))
   canvas.width=Math.max(1,Math.round(im.width*scale))
   canvas.height=Math.max(1,Math.round(im.height*scale))
   const ctx=canvas.getContext('2d')
   ctx.drawImage(im,0,0,canvas.width,canvas.height)
   for(const quality of [.87,.75,.64]){
    let data=canvas.toDataURL('image/webp',quality)
    if(data.startsWith('data:image/png')&&(/jpe?g|heic|heif/i.test(file.type||file.name)||data.length>maxLength)){
     // Safari may return PNG for WebP. Flatten transparency only when JPEG is needed.
     ctx.globalCompositeOperation='destination-over'
     ctx.fillStyle='#fff'
     ctx.fillRect(0,0,canvas.width,canvas.height)
     data=canvas.toDataURL('image/jpeg',quality)
    }
    if(/^data:image\/(webp|png|jpeg);base64,/.test(data)&&data.length<=maxLength)return data
   }
  }
  throw Error('Image conversion failed')
 }finally{im.close?.()}
}
