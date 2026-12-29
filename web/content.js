// Migrate older CMS snapshots without replacing explicitly cleared links.
export function normalize(site,defaults){
 const company=site.Company
 if(company['Team heading']==='Meet the team' && company.People.every(p=>!('Introduction' in p)))company['Team heading']='Our Leadership'
 for(const p of company.People){
  const original=defaults.Company.People.find(v=>v.Name===p.Name)
  if(!('Introduction' in p)){
   p.Visible=!!original?.Visible && p.Visible!==false
   p.Introduction=original?.Introduction||''
  }
  p.LinkedIn??=''
  if(/^Pradeep (Kumar )?Raut$/i.test(p.Name.trim())&&/\bfounder\b/i.test(p.Role))p.Website??='https://rautpradeep.com.np/'
 }
 site.Studio??=structuredClone(defaults.Studio)
 if(site.Contact.Email?.trim().toLowerCase()==='solutionspathtechnology@gmail.com')site.Contact.Email='info@solutionspathtechnology.com.np'
 site.Contact.WhatsApp??=''
 for(const item of site.Media.Items)for(const k of ['Followers','Reach','Views','Period','Audience'])item[k]??=''
 for(const v of site.Services.Items)v.Deliverables??=defaults.Services.Items.find(s=>s.Name===v.Name)?.Deliverables||''
 return site
}

// Lists are atomic because their order is editable and items have no stable IDs.
export function reconcile(base,local,remote){
 const draft=structuredClone(remote),conflicts=[]
 for(const section of Object.keys(local)){
  const original=JSON.stringify(base[section]),mine=JSON.stringify(local[section]),latest=JSON.stringify(remote[section])
  if(mine===original||mine===latest)continue
  if(original!==latest)conflicts.push(section)
  draft[section]=structuredClone(local[section])
 }
 return {draft,conflicts}
}
