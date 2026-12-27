{ // Built-in CMS: icons, categories, requests. Only editors can save; the database rules enforce that too.
const V={tab:'things',q:''},cms=$('#cms'),ed=$('#editor');let built=false,edit=null;
const slugify=s=>s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const today=()=>{const d=new Date();return new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10)};
const unique=(s,id)=>{let n=s||'icon',i=2;while(S.things.some(t=>t.slug===n&&t.id!==id))n=s+'-'+i++;return n};
const why=e=>e?.code==='quota_exceeded'?'The storage for this page is full.':e?.code==='unsupported_type'?e.message:'That could not be saved. Check that you have edit access and try again.';
window.renderCms=()=>{if(cms.hidden)return;
 if(!canEdit){cms.innerHTML=`<header class="ch"><h1>CMS</h1><button class="ghost" data-x>View site</button></header><div class="pane" style="grid-column:1/-1"><p>Only people with edit access can open the CMS.</p></div>`;built=false;return}
 if(!built){built=true;cms.innerHTML=`<header class="ch"><h1>IconContainer CMS</h1><claude-share></claude-share><button class="ghost" data-x>View site</button></header><nav class="side" aria-label="Collections"></nav><div class="pane"><div class="bar2"><input class="find" id="cmsq" type="search" aria-label="Search this collection" placeholder="Search"><label class="ghost" id="implab" style="cursor:pointer">Import images<input id="imp" type="file" accept="image/*" multiple hidden></label><button class="black" data-new></button></div><p id="hint" style="color:var(--mute);margin-bottom:12px"></p><div id="tbl"></div></div>`;
  $('#cmsq').oninput=e=>{V.q=e.target.value;table()};$('#imp').onchange=e=>{const f=[...e.target.files];e.target.value='';bulk(f)}}
 table()};
function table(){const n={things:S.things.length,categories:S.cats.length,requests:S.requests.filter(r=>!r.done).length},q=V.q.toLowerCase(),has=(...a)=>a.join(' ').toLowerCase().includes(q);
 cms.querySelector('.side').innerHTML=[['things','Icons'],['categories','Categories'],['requests','Requests']].map(([k,l])=>`<button data-tab="${k}" aria-current="${V.tab===k}">${l}<span>${n[k]}</span></button>`).join('');
 const nb=cms.querySelector('[data-new]');nb.hidden=V.tab==='requests';nb.textContent=V.tab==='things'?'New icon':'New category';$('#implab').hidden=V.tab!=='things'||!assets;
 $('#hint').textContent={things:'Import images named like the slug, such as coffee-cup.png, to replace the picture of that icon. Other file names become new drafts.',categories:'Pinned categories show as coloured buttons on the canvas, up to five.',requests:'Requests and image reports sent from the site.'}[V.tab];
 let h='';
 if(V.tab==='things')h=`<table><thead><tr><th>Image</th><th>Name</th><th class="hm">Slug</th><th class="hm">Categories</th><th class="hm">Date</th><th>Status</th></tr></thead><tbody>${S.things.filter(t=>has(t.name,t.slug,t.tags)).map(t=>`<tr data-id="${esc(t.id)}"><td><img src="${esc(src(t))}" alt="" loading="lazy"></td><td><button class="nm">${esc(t.name)}</button></td><td class="hm">${esc(t.slug)}</td><td class="hm">${esc((t.cats||[]).map(c=>catOf(c)?.name).filter(Boolean).join(', '))}</td><td class="hm">${esc(t.date)}</td><td><span class="st ${t.status==='live'?'':'draft'}">${t.status==='live'?'Live':'Draft'}</span></td></tr>`).join('')}</tbody></table>`;
 if(V.tab==='categories')h=`<table><thead><tr><th>Name</th><th>Button label</th><th>Pinned</th><th>Icons</th></tr></thead><tbody>${S.cats.filter(c=>has(c.name)).map(c=>`<tr data-id="${esc(c.id)}"><td><button class="nm">${esc(c.name)}</button></td><td>${esc(c.pill)}</td><td>${c.pinned?'Yes':'No'}</td><td>${S.things.filter(t=>(t.cats||[]).includes(c.id)).length}</td></tr>`).join('')}</tbody></table>`;
 if(V.tab==='requests')h=S.requests.length?`<table><thead><tr><th>Message</th><th>Type</th><th class="hm">Sent</th><th></th></tr></thead><tbody>${S.requests.filter(r=>has(r.text)).map(r=>`<tr><td>${esc(r.text)}</td><td>${r.kind==='report'?'Report: '+esc(r.icon):'Request'}</td><td class="hm">${esc(String(r.at).slice(0,10))}</td><td><button class="ghost" data-done="${esc(r.id)}">${r.done?'Reopen':'Mark done'}</button></td></tr>`).join('')}</tbody></table>`:'<p>No requests yet.</p>';
 $('#tbl').innerHTML=h}
cms.addEventListener('click',async e=>{const c=e.target.closest('button,tr');if(!c)return;if('x'in c.dataset)return go('');if(c.dataset.tab){V.tab=c.dataset.tab;V.q=$('#cmsq').value='';return table()}
 if('new'in c.dataset)return open(null);if(c.dataset.done){const [who,i]=c.dataset.done.split('/');try{const ref=db.doc('requests/'+who),items=(await ref.get()).data().items.map((r,k)=>k==i?{...r,done:!r.done}:r);await ref.update({items})}catch(x){toast(why(x))}return}
 const id=e.target.closest('tr')?.dataset.id;if(id)open(id)});

function open(id,saved){const isT=V.tab==='things',o=id?(isT?S.things:S.cats).find(x=>x.id===id):null;if(id&&!o)return;
 const v=saved||(isT?{name:o?.name||'',slug:o?.slug||'',description:o?.description||'',tags:(o?.tags||[]).join(', '),date:o?.date||today(),source:o?.source||'',status:o?.status||'draft',cats:o?.cats||[],image:o?.image||''}:{name:o?.name||'',pill:o?.pill||'',pinned:!!o?.pinned});
 edit={id,isT,image:v.image,file:null};
 show(ed,head(o?o.name:isT?'New icon':'New category')+`<div class="db"><form id="edf">${isT?`<label class="drop"><img src="${esc(src({image:v.image}))}" alt=""><span><b>${v.image?'Replace image':'Add an image'}</b><br><small>${assets?'PNG with a transparent background, 1024 px or larger':'Uploads are not available in this view'}</small></span><input type="file" id="efile" accept="image/*" ${assets?'':'disabled'}></label>`:''}
 <label class="f">Name<input id="ename" required maxlength="80" value="${esc(v.name)}"></label>${isT?`<label class="f">Slug<input id="eslug" maxlength="80" value="${esc(v.slug)}"><small>The end of the icon’s link: #icon-${esc(v.slug||'name')}</small></label>
 <label class="f">Description<textarea id="edesc" maxlength="600">${esc(v.description)}</textarea></label><div class="f" role="group" aria-label="Categories">Categories<div class="chk">${S.cats.map(c=>`<label><input type="checkbox" name="cat" value="${esc(c.id)}" ${v.cats.includes(c.id)?'checked':''}>${esc(c.name)}</label>`).join('')}</div></div>
 <label class="f">Tags<input id="etags" value="${esc(v.tags)}"><small>Separate tags with commas</small></label><label class="f">Date<input id="edate" type="date" value="${esc(v.date)}"></label><label class="f">Source link<input id="esrc" type="url" value="${esc(v.source)}" placeholder="https://"><small>For icons made by someone else. Shows a credit and removes the download button.</small></label><label class="f">Status<select id="estatus"><option value="draft">Draft</option><option value="live" ${v.status==='live'?'selected':''}>Live</option></select></label>`
 :`<label class="f">Button label<input id="epill" maxlength="24" value="${esc(v.pill)}"><small>Short, lowercase</small></label><div class="chk"><label><input type="checkbox" id="epin" ${v.pinned?'checked':''}>Pin to the canvas</label></div>`}<p class="err" hidden></p></form></div>
 <div class="df">${o?'<button class="del" id="edel">Delete</button>':'<span style="flex:1"></span>'}<button class="ghost" data-close>Cancel</button><button class="black" form="edf" style="height:44px">Save</button></div>`);
 if(isT){let touched=!!id;$('#eslug').oninput=()=>touched=true;$('#ename').oninput=e=>{if(!touched)$('#eslug').value=slugify(e.target.value)};
  const drop=ed.querySelector('.drop'),take=f=>{if(!f?.type.startsWith('image/'))return;edit.file=f;drop.querySelector('img').src=URL.createObjectURL(f)};
  $('#efile').onchange=e=>take(e.target.files[0]);drop.ondragover=e=>{e.preventDefault();drop.classList.add('over')};drop.ondragleave=()=>drop.classList.remove('over');drop.ondrop=e=>{e.preventDefault();drop.classList.remove('over');if(assets)take(e.dataTransfer.files[0])}}
 $('#edf').onsubmit=e=>{e.preventDefault();save2()};
 if(o){let armed=false;$('#edel').onclick=async e=>{if(!armed){armed=true;e.target.textContent='Delete for good?';setTimeout(()=>{armed=false;if(e.target.isConnected)e.target.textContent='Delete'},4000);return}
  try{await db.doc((isT?'things/':'categories/')+id).delete();if(isT)tidy(o.image,id);ed.close();toast('Deleted')}catch(x){toast(why(x))}}}}
const vals=()=>edit.isT?{name:$('#ename').value.trim(),slug:$('#eslug').value,description:$('#edesc').value.trim(),tags:$('#etags').value,date:$('#edate').value,status:$('#estatus').value,source:$('#esrc').value.trim(),cats:[...ed.querySelectorAll('[name=cat]:checked')].map(x=>x.value),image:edit.image}:{name:$('#ename').value.trim(),pill:$('#epill').value.trim(),pinned:$('#epin').checked};
const tidy=(img,id)=>{if(assets&&img&&!img.startsWith('img/')&&!S.things.some(t=>t.id!==id&&t.image===img))assets.delete(img).catch(()=>{})};
async function save2(){const b=ed.querySelector('.black'),er=ed.querySelector('.err'),v=vals(),old=edit.image;er.hidden=true;const no=m=>{er.textContent=m;er.hidden=false;b.disabled=false;b.textContent='Save';er.scrollIntoView({block:'nearest'})};
 if(!db)return no('The CMS is not connected in this view.');b.disabled=true;b.textContent='Saving…';
 try{if(edit.isT){v.slug=unique(slugify(v.slug||v.name),edit.id);v.tags=[...new Set(v.tags.split(',').map(s=>s.trim().toLowerCase()).filter(Boolean))];
   if(edit.file)v.image=(await assets.upload(edit.file)).id;if(v.status==='live'&&!v.image)return no('Add an image before setting this icon live.')}
  const col=db.collection(edit.isT?'things':'categories');
  if(edit.id)await col.doc(edit.id).update(v);else{const l=edit.isT?S.things:S.cats;v.order=edit.isT?Math.min(0,...l.map(x=>x.order??0))-1:Math.max(-1,...l.map(x=>x.order??0))+1;await col.add(v)}
  if(edit.isT&&edit.id&&edit.file)tidy(old,edit.id);ed.close();toast('Saved')}catch(x){no(why(x))}}
async function bulk(files){let rep=0,add=0,bad=0,ord=Math.min(0,...S.things.map(x=>x.order??0));
 for(const [i,f] of files.entries()){toast(`Importing ${i+1} of ${files.length}`);const s=slugify(f.name.replace(/\.\w+$/,''))||'icon',t=S.things.find(x=>x.slug===s);
  try{const a=await assets.upload(f);if(t){const o=t.image;await db.doc('things/'+t.id).update({image:a.id});tidy(o,t.id);rep++}
   else{const n=s.replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase());await db.collection('things').add({name:n,slug:s,image:a.id,cats:[],tags:[],description:'',date:today(),status:'draft',order:--ord});add++}}catch{bad++}}
 toast(`${rep} replaced, ${add} new ${add===1?'draft':'drafts'}${bad?`, ${bad} failed`:''}`)}
// keep an open editor's typing when a new version reloads the page
window.claude?.hot?.snapshot?.(()=>ed.open?{tab:V.tab,id:edit.id,v:vals()}:null);
window.claude?.hot?.ready?.(d=>{if(!d?.v)return;const t=setInterval(()=>{if(!S.ready||!canEdit)return;clearInterval(t);V.tab=d.tab;go('cms');renderCms();open(d.id,d.v)},200);setTimeout(()=>clearInterval(t),15000)});
}
