{ // Built-in CMS + Admin Authentication. Server-side security rules enforce write access.
const V={tab:'things',q:''},cms=$('#cms'),ed=$('#editor');let built=false,edit=null,authMode='';
const slugify=s=>s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const today=()=>{const d=new Date();return new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10)};
const unique=(s,id)=>{let n=s||'icon',i=2;while(S.things.some(t=>t.slug===n&&t.id!==id))n=s+'-'+i++;return n};
const lockSvg='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
const eyeSvg='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>';
const eyeOffSvg='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.9 4.2A10.7 10.7 0 0 1 12 4c6.5 0 10 8 10 8a18.5 18.5 0 0 1-2.2 3.2M6.6 6.6A18.5 18.5 0 0 0 2 12s3.5 8 10 8a10.4 10.4 0 0 0 5.4-1.6M2 2l20 20"/></svg>';

const why=e=>{
 const c=e?.code||'';
 if(c==='quota_exceeded')return 'Penyimpanan penuh.';
 if(c==='unsupported_type'||c==='file_too_large')return e.message;
 if(c==='permission-denied'||c==='storage/unauthorized')return 'Akses ditolak oleh server. Pastikan UID Anda terdaftar di koleksi admins.';
 if(c==='auth/invalid-credential'||c==='auth/wrong-password'||c==='auth/user-not-found')return 'Email atau password salah.';
 if(c==='auth/invalid-email')return 'Format email tidak valid.';
 if(c==='auth/too-many-requests')return 'Terlalu banyak percobaan gagal. Coba lagi beberapa menit lagi.';
 if(c==='auth/network-request-failed')return 'Koneksi internet bermasalah. Periksa jaringan lalu coba lagi.';
 return 'Tidak bisa menyimpan perubahan. Pastikan Anda sudah login sebagai admin dan coba lagi.';
};

function renderSetup(){
 if(authMode==='setup')return;authMode='setup';built=false;
 cms.classList.add('auth-mode');
 cms.innerHTML=`<div class="auth-wrap"><div class="auth-card">
  <div class="auth-icon">${lockSvg}</div>
  <h1>Admin belum dikonfigurasi</h1>
  <p class="auth-sub">Login admin yang aman membutuhkan backend <b>Firebase</b> (Auth, Firestore &amp; Storage) sehingga tidak ada password di kode situs.</p>
  <ol class="auth-steps">
   <li>Buat project di <b>Firebase Console</b> (paket gratis Spark).</li>
   <li>Aktifkan <b>Authentication → Email/Password</b> dan buat akun admin manual di tab Users (jangan aktifkan pendaftaran publik).</li>
   <li>Aktifkan <b>Firestore Database</b> &amp; <b>Storage</b>, lalu tempel aturan dari <code>firestore.rules</code> dan <code>storage.rules</code>.</li>
   <li>Tambahkan dokumen <code>admins/&lt;UID_ADMIN&gt;</code> di Firestore dengan field <code>role: "admin"</code>.</li>
   <li>Isi konfigurasi Web App di <code>firebase-config.js</code> lalu push ke GitHub.</li>
  </ol>
  <div class="auth-actions">
   <button class="black" data-x>Kembali ke situs</button>
  </div>
 </div></div>`;
}

function renderLoading(){
 if(authMode==='loading')return;authMode='loading';built=false;
 cms.classList.add('auth-mode');
 cms.innerHTML=`<div class="auth-wrap"><div class="auth-card auth-center">
  <div class="auth-icon">${lockSvg}</div>
  <h1>Memeriksa sesi…</h1>
  <p class="auth-sub">Mohon tunggu sebentar.</p>
 </div></div>`;
}

function renderDenied(){
 const uid=authUser?.uid||'',email=authUser?.email||'';
 if(authMode==='denied:'+uid)return;authMode='denied:'+uid;built=false;
 cms.classList.add('auth-mode');
 cms.innerHTML=`<div class="auth-wrap"><div class="auth-card">
  <div class="auth-icon warn">${lockSvg}</div>
  <h1>Akses ditolak</h1>
  <p class="auth-sub">Akun <b>${esc(email)}</b> berhasil login, tetapi belum terdaftar sebagai admin di Firestore.</p>
  <div class="uid-box"><span>UID akun Anda</span><div><code>${esc(uid)}</code><button class="ghost btn-sm" id="copyuid" type="button">Salin UID</button></div><small>Tambahkan dokumen <code>admins/${esc(uid)}</code> di Firebase Console dengan field <code>role: "admin"</code>, lalu muat ulang halaman.</small></div>
  <div class="auth-actions">
   <button class="black" id="signout2" type="button">Keluar</button>
   <button class="ghost" data-x type="button">Kembali ke situs</button>
  </div>
 </div></div>`;
 $('#copyuid').onclick=async()=>{try{await navigator.clipboard.writeText(uid);toast('UID disalin')}catch{toast('Gagal menyalin UID')}};
 $('#signout2').onclick=async()=>{await authApi?.signOut();toast('Berhasil keluar')};
}

function renderLogin(){
 if(authMode==='login')return;authMode='login';built=false;
 cms.classList.add('auth-mode');
 cms.innerHTML=`<div class="auth-wrap"><div class="auth-card">
  <div class="auth-icon">${lockSvg}</div>
  <h1>Masuk Admin</h1>
  <p class="auth-sub">Autentikasi untuk mengelola ikon, kategori, dan permintaan di IconContainer CMS.</p>
  <form id="loginf" novalidate>
   <label class="f">Email
    <input id="lemail" type="email" autocomplete="email" placeholder="admin@domain.com" required>
   </label>
   <label class="f">Password
    <div class="pw-wrap">
     <input id="lpass" type="password" autocomplete="current-password" placeholder="Masukkan password" required>
     <button type="button" class="pw-toggle" id="ltoggle" aria-label="Tampilkan password">${eyeSvg}</button>
    </div>
   </label>
   <p class="err" id="lerr" role="alert" hidden></p>
   <p class="okmsg" id="lok" role="status" hidden></p>
   <button class="black auth-submit" id="lbtn" type="submit">Masuk</button>
  </form>
  <div class="auth-links">
   <button type="button" class="link-btn" id="lreset">Lupa password?</button>
   <button type="button" class="link-btn" data-x>← Kembali ke situs</button>
  </div>
 </div></div>`;
 const pw=$('#lpass'),tg=$('#ltoggle'),er=$('#lerr'),ok=$('#lok'),btn=$('#lbtn'),em=$('#lemail');
 tg.onclick=()=>{const show=pw.type==='password';pw.type=show?'text':'password';tg.innerHTML=show?eyeOffSvg:eyeSvg;tg.setAttribute('aria-label',show?'Sembunyikan password':'Tampilkan password')};
 $('#lreset').onclick=async()=>{
  er.hidden=true;ok.hidden=true;
  const mail=em.value.trim();
  if(!mail){er.textContent='Masukkan email admin terlebih dahulu untuk reset password.';er.hidden=false;em.focus();return}
  try{await authApi.resetPassword(mail)}catch{}
  // Pesan netral agar tidak membocorkan apakah email terdaftar di sistem.
  ok.textContent='Jika email tersebut terdaftar, link reset password telah dikirim.';ok.hidden=false;
 };
 $('#loginf').onsubmit=async e=>{
  e.preventDefault();er.hidden=true;ok.hidden=true;
  const mail=em.value.trim(),pass=pw.value;
  if(!mail||!pass){er.textContent='Email dan password wajib diisi.';er.hidden=false;return}
  btn.disabled=true;btn.textContent='Memverifikasi…';
  try{
   await authApi.signIn(mail,pass);
   toast('Login berhasil');
  }catch(err){
   er.textContent=why(err);er.hidden=false;btn.disabled=false;btn.textContent='Masuk';pw.value='';pw.focus();
  }
 };
 setTimeout(()=>em?.focus(),30);
}

window.renderCms=()=>{
 if(cms.hidden)return;
 if(backendMode==='static'){return renderSetup()}
 if(backendMode==='firebase'&&!authReady){return renderLoading()}
 if(!canEdit){
  if(backendMode==='firebase')return authUser?renderDenied():renderLogin();
  cms.classList.remove('auth-mode');
  cms.innerHTML=`<header class="ch"><h1>CMS</h1><button class="ghost" data-x>View site</button></header><div class="pane" style="grid-column:1/-1"><p>Only people with edit access can open the CMS.</p></div>`;built=false;authMode='';return;
 }
 cms.classList.remove('auth-mode');authMode='';
 if(!built){
  built=true;
  const email=backendMode==='firebase'?(authUser?.email||''):'';
  const hdrExtra=backendMode==='firebase'
   ?`${email?`<span class="cms-user" title="${esc(email)}">${esc(email)}</span>`:''}<button class="ghost" id="cmsout" type="button">Keluar</button>`
   :'<claude-share></claude-share>';
  cms.innerHTML=`<header class="ch"><h1>IconContainer CMS</h1><div class="cms-actions">${hdrExtra}<button class="ghost" data-x>Lihat situs</button></div></header><nav class="side" aria-label="Collections"></nav><div class="pane"><div class="bar2"><input class="find" id="cmsq" type="search" aria-label="Search this collection" placeholder="Search"><label class="ghost" id="implab" style="cursor:pointer">Import images<input id="imp" type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden></label><button class="black" data-new></button></div><p id="hint" style="color:var(--mute);margin-bottom:12px"></p><div id="seedbox"></div><div id="tbl"></div></div>`;
  $('#cmsq').oninput=e=>{V.q=e.target.value;table()};
  $('#imp').onchange=e=>{const f=[...e.target.files];e.target.value='';bulk(f)};
  $('#cmsout')?.addEventListener('click',async()=>{await authApi?.signOut();built=false;toast('Berhasil keluar')});
 }
 table();
};

function table(){
 const n={things:S.things.length,categories:S.cats.length,requests:S.requests.filter(r=>!r.done).length},q=V.q.toLowerCase(),has=(...a)=>a.join(' ').toLowerCase().includes(q);
 cms.querySelector('.side').innerHTML=[['things','Icons'],['categories','Categories'],['requests','Requests']].map(([k,l])=>`<button data-tab="${k}" aria-current="${V.tab===k}">${l}<span>${n[k]}</span></button>`).join('');
 const nb=cms.querySelector('[data-new]');nb.hidden=V.tab==='requests';nb.textContent=V.tab==='things'?'New icon':'New category';$('#implab').hidden=V.tab!=='things'||!assets;
 $('#hint').textContent={things:'Import gambar dengan nama sesuai slug (misal: coffee-cup.png) untuk mengganti gambar ikon tersebut. File lain akan menjadi draft baru.',categories:'Kategori yang di-pin tampil sebagai tombol berwarna di kanvas (maksimal 5).',requests:'Permintaan ikon baru dan laporan gambar dari pengunjung.'}[V.tab];
 const sb=$('#seedbox');
 if(sb){
  if(backendMode==='firebase'&&V.tab==='categories'&&S.cats.length===0){
   sb.innerHTML='<div class="seed-box"><span>Belum ada kategori di Firestore.</span><button class="ghost btn-sm" id="seedcats" type="button">Impor kategori awal</button></div>';
   $('#seedcats').onclick=seedCategories;
  }else sb.innerHTML='';
 }
 let h='';
 if(V.tab==='things')h=S.things.length?`<table><thead><tr><th>Image</th><th>Name</th><th class="hm">Slug</th><th class="hm">Categories</th><th class="hm">Date</th><th>Status</th></tr></thead><tbody>${S.things.filter(t=>has(t.name,t.slug,t.tags)).map(t=>`<tr data-id="${esc(t.id)}"><td><img src="${esc(src(t))}" alt="" loading="lazy"></td><td><button class="nm">${esc(t.name)}</button></td><td class="hm">${esc(t.slug)}</td><td class="hm">${esc((t.cats||[]).map(c=>catOf(c)?.name).filter(Boolean).join(', '))}</td><td class="hm">${esc(t.date)}</td><td><span class="st ${t.status==='live'?'':'draft'}">${t.status==='live'?'Live':'Draft'}</span></td></tr>`).join('')}</tbody></table>`:'<p style="color:var(--mute)">Belum ada ikon. Klik <b>New icon</b> atau <b>Import images</b> untuk mulai menambahkan.</p>';
 if(V.tab==='categories')h=S.cats.length?`<table><thead><tr><th>Name</th><th>Button label</th><th>Pinned</th><th>Icons</th></tr></thead><tbody>${S.cats.filter(c=>has(c.name)).map(c=>`<tr data-id="${esc(c.id)}"><td><button class="nm">${esc(c.name)}</button></td><td>${esc(c.pill)}</td><td>${c.pinned?'Yes':'No'}</td><td>${S.things.filter(t=>(t.cats||[]).includes(c.id)).length}</td></tr>`).join('')}</tbody></table>`:'<p style="color:var(--mute)">Belum ada kategori.</p>';
 if(V.tab==='requests')h=S.requests.length?`<table><thead><tr><th>Message</th><th>Type</th><th class="hm">Sent</th><th></th></tr></thead><tbody>${S.requests.filter(r=>has(r.text)).map(r=>`<tr><td>${esc(r.text)}</td><td>${r.kind==='report'?'Report: '+esc(r.icon):'Request'}</td><td class="hm">${esc(String(r.at).slice(0,10))}</td><td class="req-acts"><button class="ghost btn-sm" data-done="${esc(r.id)}">${r.done?'Reopen':'Mark done'}</button>${backendMode==='firebase'?`<button class="del-sm" data-delreq="${esc(r.id)}" aria-label="Hapus permintaan">Hapus</button>`:''}</td></tr>`).join('')}</tbody></table>`:'<p style="color:var(--mute)">Belum ada permintaan atau laporan.</p>';
 $('#tbl').innerHTML=h;
}

async function seedCategories(){
 const btn=$('#seedcats');if(!btn)return;btn.disabled=true;btn.textContent='Mengimpor…';
 try{
  const r=await fetch('content.json');const j=await r.json();
  for(const c of (j.categories||[])){
   await db.collection('categories').doc(slugify(c.id||c.name)).set({name:String(c.name||'').slice(0,80),pill:String(c.pill||'').slice(0,24),pinned:!!c.pinned,order:Number(c.order||0)});
  }
  toast('Kategori awal berhasil diimpor');
 }catch(e){toast(why(e));btn.disabled=false;btn.textContent='Impor kategori awal'}
}

cms.addEventListener('click',async e=>{
 const c=e.target.closest('button,tr');if(!c)return;
 if('x'in c.dataset)return go('');
 if(c.dataset.tab){V.tab=c.dataset.tab;V.q=$('#cmsq').value='';return table()}
 if('new'in c.dataset)return open(null);
 if(c.dataset.done){
  if(backendMode==='firebase'){
   const r=S.requests.find(x=>x.id===c.dataset.done);if(!r)return;
   try{await db.doc('requests/'+r.id).update({done:!r.done})}catch(x){toast(why(x))}
   return;
  }
  const [who,i]=c.dataset.done.split('/');try{const ref=db.doc('requests/'+who),items=(await ref.get()).data().items.map((r,k)=>k==i?{...r,done:!r.done}:r);await ref.update({items})}catch(x){toast(why(x))}return;
 }
 if(c.dataset.delreq){
  try{await db.doc('requests/'+c.dataset.delreq).delete();toast('Permintaan dihapus')}catch(x){toast(why(x))}
  return;
 }
 const id=e.target.closest('tr')?.dataset.id;if(id)open(id);
});

function open(id,saved){
 const isT=V.tab==='things',o=id?(isT?S.things:S.cats).find(x=>x.id===id):null;if(id&&!o)return;
 const v=saved||(isT?{name:o?.name||'',slug:o?.slug||'',description:o?.description||'',tags:(o?.tags||[]).join(', '),date:o?.date||today(),source:o?.source||'',status:o?.status||'draft',cats:o?.cats||[],image:o?.image||'',imagePath:o?.imagePath||''}:{name:o?.name||'',pill:o?.pill||'',pinned:!!o?.pinned});
 edit={id,isT,image:v.image,imagePath:v.imagePath||'',file:null};
 show(ed,head(o?o.name:isT?'New icon':'New category')+`<div class="db"><form id="edf">${isT?`<label class="drop"><img src="${esc(src({image:v.image}))}" alt=""><span><b>${v.image?'Replace image':'Add an image'}</b><br><small>${assets?'PNG, JPG, WebP, atau GIF (maks 5 MB)':'Uploads are not available in this view'}</small></span><input type="file" id="efile" accept="image/png,image/jpeg,image/webp,image/gif" ${assets?'':'disabled'}></label>`:''}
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
  try{await db.doc((isT?'things/':'categories/')+id).delete();if(isT)tidy(o.image,o.imagePath,id);ed.close();toast('Deleted')}catch(x){toast(why(x))}}}
}

const vals=()=>edit.isT?{name:$('#ename').value.trim(),slug:$('#eslug').value,description:$('#edesc').value.trim(),tags:$('#etags').value,date:$('#edate').value,status:$('#estatus').value,source:$('#esrc').value.trim(),cats:[...ed.querySelectorAll('[name=cat]:checked')].map(x=>x.value),image:edit.image,imagePath:edit.imagePath||''}:{name:$('#ename').value.trim(),pill:$('#epill').value.trim(),pinned:$('#epin').checked};
const tidy=(img,imgPath,id)=>{
 if(!assets)return;
 if(backendMode==='firebase'){
  if(imgPath&&!S.things.some(t=>t.id!==id&&t.imagePath===imgPath))assets.delete(imgPath).catch(()=>{});
  return;
 }
 if(img&&!img.startsWith('img/')&&!S.things.some(t=>t.id!==id&&t.image===img))assets.delete(img).catch(()=>{});
};

async function save2(){
 const b=ed.querySelector('.black'),er=ed.querySelector('.err'),v=vals(),old=edit.image,oldPath=edit.imagePath;er.hidden=true;
 const no=m=>{er.textContent=m;er.hidden=false;b.disabled=false;b.textContent='Save';er.scrollIntoView({block:'nearest'})};
 if(!db)return no('The CMS is not connected in this view.');
 if(edit.isT&&v.source&&!/^https:\/\/[^\s"'<>]+$/.test(v.source))return no('Source link harus diawali dengan https://');
 b.disabled=true;b.textContent='Saving…';
 try{
  if(edit.isT){
   v.slug=unique(slugify(v.slug||v.name),edit.id);
   v.tags=[...new Set(v.tags.split(',').map(s=>s.trim().toLowerCase()).filter(Boolean))];
   if(edit.file){const up=await assets.upload(edit.file,v.slug);v.image=up.id;v.imagePath=up.path||''}
   if(v.status==='live'&&!v.image)return no('Tambahkan gambar terlebih dahulu sebelum mengubah status menjadi Live.');
  }else{
   v.order=edit.id?(S.cats.find(x=>x.id===edit.id)?.order??0):Math.max(-1,...S.cats.map(x=>x.order??0))+1;
  }
  const col=db.collection(edit.isT?'things':'categories');
  if(edit.id)await col.doc(edit.id).update(v);
  else{
   if(edit.isT)v.order=Math.min(0,...S.things.map(x=>x.order??0))-1;
   await col.add(v);
  }
  if(edit.isT&&edit.id&&edit.file)tidy(old,oldPath,edit.id);
  ed.close();toast('Saved');
 }catch(x){no(why(x))}
}

async function bulk(files){
 let rep=0,add=0,bad=0,ord=Math.min(0,...S.things.map(x=>x.order??0));
 for(const [i,f] of files.entries()){
  toast(`Importing ${i+1} of ${files.length}`);
  const s=slugify(f.name.replace(/\.\w+$/,''))||'icon',t=S.things.find(x=>x.slug===s);
  try{
   const a=await assets.upload(f,s);
   if(t){const o=t.image,op=t.imagePath;await db.doc('things/'+t.id).update({image:a.id,imagePath:a.path||''});tidy(o,op,t.id);rep++}
   else{const n=s.replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase());await db.collection('things').add({name:n,slug:s,image:a.id,imagePath:a.path||'',cats:[],tags:[],description:'',source:'',date:today(),status:'draft',order:--ord});add++}
  }catch{bad++}
 }
 toast(`${rep} replaced, ${add} new ${add===1?'draft':'drafts'}${bad?`, ${bad} failed`:''}`);
}

// keep an open editor's typing when a new version reloads the page
window.claude?.hot?.snapshot?.(()=>ed.open?{tab:V.tab,id:edit.id,v:vals()}:null);
window.claude?.hot?.ready?.(d=>{if(!d?.v)return;const t=setInterval(()=>{if(!S.ready||!canEdit)return;clearInterval(t);V.tab=d.tab;go('cms');renderCms();open(d.id,d.v)},200);setTimeout(()=>clearInterval(t),15000)});
}
