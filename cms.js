{ // Built-in CMS + Local Username/Password Authentication (no Firebase).
const V={tab:'things',q:''},cms=$('#cms'),ed=$('#editor');let built=false,edit=null,authMode='';
const slugify=s=>s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const size=n=>n<1048576?Math.max(1,Math.round(n/1024))+' KB':(n/1048576).toFixed(1)+' MB',shrunk=(a,b)=>b<a?`gambar dikompres ${size(a)} → ${size(b)}`:'';
const titled=s=>slugify(s).replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
const today=()=>{const d=new Date();return new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10)};
const unique=(s,id)=>{let n=s||'icon',i=2;while(S.things.some(t=>t.slug===n&&t.id!==id))n=s+'-'+i++;return n};
const lockSvg='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
const eyeSvg='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>';
const eyeOffSvg='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.9 4.2A10.7 10.7 0 0 1 12 4c6.5 0 10 8 10 8a18.5 18.5 0 0 1-2.2 3.2M6.6 6.6A18.5 18.5 0 0 0 2 12s3.5 8 10 8a10.4 10.4 0 0 0 5.4-1.6M2 2l20 20"/></svg>';

const why=e=>{
 const c=e?.code||'';
 if(c==='quota_exceeded')return 'Penyimpanan browser penuh.';
 if(c==='unsupported_type'||c==='file_too_large'||c==='auth/invalid-username'||c==='auth/weak-password'||c==='auth/too-many-requests'||c==='auth/wrong-password'||c==='github'||c==='cloud'||c==='auth/invalid-credential')return e.message;
 return 'Tidak bisa menyimpan perubahan. Coba lagi.';
};

function bindPwToggle(input,btn){
 btn.onclick=()=>{const show=input.type==='password';input.type=show?'text':'password';btn.innerHTML=show?eyeOffSvg:eyeSvg;btn.setAttribute('aria-label',show?'Sembunyikan password':'Tampilkan password')};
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

function renderSetupAccount(){
 if(authMode==='setup')return;authMode='setup';built=false;
 cms.classList.add('auth-mode');
 cms.innerHTML=`<div class="auth-wrap"><div class="auth-card">
  <div class="auth-icon">${lockSvg}</div>
  <h1>Buat Akun Admin</h1>
  <p class="auth-sub">Atur <b>username</b> dan <b>password</b> admin untuk browser ini. Password disimpan dalam bentuk hash PBKDF2-SHA256 (tidak ada password di kode publik).</p>
  <form id="setupf" novalidate>
   <label class="f">Username admin
    <input id="suser" type="text" autocomplete="username" minlength="3" maxlength="40" placeholder="misal: admin" required>
   </label>
   <label class="f">Password
    <div class="pw-wrap">
     <input id="spass" type="password" autocomplete="new-password" minlength="8" placeholder="Minimal 8 karakter" required>
     <button type="button" class="pw-toggle" id="stoggle1" aria-label="Tampilkan password">${eyeSvg}</button>
    </div>
   </label>
   <label class="f">Konfirmasi password
    <div class="pw-wrap">
     <input id="spass2" type="password" autocomplete="new-password" minlength="8" placeholder="Ulangi password" required>
     <button type="button" class="pw-toggle" id="stoggle2" aria-label="Tampilkan password">${eyeSvg}</button>
    </div>
   </label>
   <p class="err" id="serr" role="alert" hidden></p>
   <button class="black auth-submit" id="sbtn" type="submit">Buat &amp; Masuk CMS</button>
  </form>
  <p class="auth-note">Catatan: Mode lokal tanpa server — perubahan tersimpan di browser ini. Gunakan tombol <b>Export ZIP</b> di CMS untuk mengunduh <code>content.json</code> &amp; folder <code>img/</code> agar bisa dipublikasikan ke semua pengunjung.</p>
  <div class="auth-links">
   <span></span>
   <button type="button" class="link-btn" data-x>← Kembali ke situs</button>
  </div>
 </div></div>`;
 bindPwToggle($('#spass'),$('#stoggle1'));
 bindPwToggle($('#spass2'),$('#stoggle2'));
 const er=$('#serr'),btn=$('#sbtn'),un=$('#suser'),p1=$('#spass'),p2=$('#spass2');
 $('#setupf').onsubmit=async e=>{
  e.preventDefault();er.hidden=true;
  const u=un.value.trim(),a=p1.value,b=p2.value;
  if(u.length<3){er.textContent='Username minimal 3 karakter.';er.hidden=false;un.focus();return}
  if(a.length<8){er.textContent='Password minimal 8 karakter.';er.hidden=false;p1.focus();return}
  if(a!==b){er.textContent='Konfirmasi password tidak sama.';er.hidden=false;p2.focus();return}
  btn.disabled=true;btn.textContent='Menyimpan…';
  try{
   await authApi.setupAccount(u,a);
   toast('Akun admin berhasil dibuat');
  }catch(err){
   er.textContent=why(err);er.hidden=false;btn.disabled=false;btn.textContent='Buat & Masuk CMS';
  }
 };
 setTimeout(()=>un?.focus(),30);
}

function renderLogin(){
 if(authMode==='login')return;authMode='login';built=false;
 cms.classList.add('auth-mode');
 cms.innerHTML=`<div class="auth-wrap"><div class="auth-card">
  <div class="auth-icon">${lockSvg}</div>
  <h1>Masuk Admin</h1>
  <p class="auth-sub">Masukkan username dan password admin untuk mengelola ikon, kategori, dan permintaan di IconContainer CMS.</p>
  <form id="loginf" novalidate>
   <label class="f">Username
    <input id="luser" type="text" autocomplete="username" placeholder="Masukkan username" required>
   </label>
   <label class="f">Password
    <div class="pw-wrap">
     <input id="lpass" type="password" autocomplete="current-password" placeholder="Masukkan password" required>
     <button type="button" class="pw-toggle" id="ltoggle" aria-label="Tampilkan password">${eyeSvg}</button>
    </div>
   </label>
   <p class="err" id="lerr" role="alert" hidden></p>
   <button class="black auth-submit" id="lbtn" type="submit">Masuk</button>
  </form>
  <p class="auth-note">Mode lokal (tanpa server): perubahan tersimpan di browser ini. Untuk keamanan server-side penuh antar perangkat, diperlukan backend.</p>
  <div class="auth-links">
   <span></span>
   <button type="button" class="link-btn" data-x>← Kembali ke situs</button>
  </div>
 </div></div>`;
 bindPwToggle($('#lpass'),$('#ltoggle'));
 const pw=$('#lpass'),er=$('#lerr'),btn=$('#lbtn'),un=$('#luser');
 $('#loginf').onsubmit=async e=>{
  e.preventDefault();er.hidden=true;
  const u=un.value.trim(),p=pw.value;
  if(!u||!p){er.textContent='Username dan password wajib diisi.';er.hidden=false;return}
  btn.disabled=true;btn.textContent='Memverifikasi…';
  try{
   await authApi.signIn(u,p);
   toast('Login berhasil');
  }catch(err){
   er.textContent=why(err);er.hidden=false;btn.disabled=false;btn.textContent='Masuk';pw.value='';pw.focus();
  }
 };
 setTimeout(()=>un?.focus(),30);
}

/* analytics and requests: both come from Supabase, see cloud.js */
const ST={days:30,data:null,err:'',busy:false},num=n=>n.toLocaleString('id-ID');
async function loadStats(){const days=ST.days;ST.busy=true;ST.err='';statsPane();try{const from=new Date();from.setHours(0,0,0,0);from.setDate(from.getDate()-days+1);const d=await cloud.stats(from);if(days!==ST.days)return;ST.data=d}catch(e){if(days!==ST.days)return;ST.data=null;ST.err=why(e)}ST.busy=false;cloud.connected()?statsPane():table()}
window.loadRequests=async()=>{if(!cloud?.connected()||!canEdit)return;try{S.requests=(await cloud.requests()).map(r=>({...r,id:String(r.id)}))}catch(e){toast(why(e))}if(!cms.hidden&&built)table()};
function cloudLogin(){if($('#clf'))return; // keep what is being typed
 $('#tbl').innerHTML=`<form id="clf" novalidate style="max-width:420px"><p>Masuk dengan akun admin Supabase untuk melihat statistik dan permintaan pengunjung.</p><label class="f">Email<input id="clmail" type="email" autocomplete="email" required></label><label class="f">Password Supabase<input id="clpw" type="password" autocomplete="off" required></label><p class="err" id="clerr" role="alert" hidden></p><div><button class="black" style="height:44px">Masuk</button></div></form>`;
 $('#clf').onsubmit=async e=>{e.preventDefault();const er=$('#clerr'),b=$('#clf .black');er.hidden=true;b.disabled=true;try{await cloud.signIn($('#clmail').value.trim(),$('#clpw').value);ST.data=null;ST.err='';loadRequests();table()}catch(x){er.textContent=why(x);er.hidden=false;b.disabled=false}}}
function statsPane(){if(V.tab!=='stats'||cms.hidden)return;const box=$('#tbl');
 if(!ST.data&&!ST.busy&&!ST.err)return loadStats();
 const d=ST.data||[],known=new Map(S.things.map(t=>[t.slug,t])),by=new Map(),total=k=>d.find(x=>x.kind===k)?.n||0;
 for(const {kind,slug,n} of d){if(kind!=='view'&&kind!=='download')continue;const o=by.get(slug)||{view:0,download:0};o[kind]+=n;by.set(slug,o)}
 for(const t of live())if(!by.has(t.slug))by.set(t.slug,{view:0,download:0});
 const list=[...by].map(([s,o])=>({s,t:known.get(s),...o})).sort((a,b)=>b.download-a.download||b.view-a.view||a.s.localeCompare(b.s)),sum=k=>list.reduce((n,x)=>n+x[k],0);
 box.innerHTML=`<div class="sthead"><div role="group" aria-label="Periode">${[7,30,90].map(n=>`<button class="ghost" data-days="${n}" aria-pressed="${ST.days===n}">${n} hari</button>`).join('')}</div><button class="ghost" data-reload ${ST.busy?'disabled':''}>${ST.busy?'Memuat…':'Muat ulang'}</button></div>
 ${ST.err?`<p class="err" role="alert">${esc(ST.err)}</p>`:`<dl class="tiles" ${ST.busy?'aria-busy="true"':''}>${[['Kunjungan situs',total('visit')],['Ikon dilihat',sum('view')],['Ikon diunduh',sum('download')],['Unduh semua (ZIP)',total('zip')]].map(([l,v])=>`<div><dt>${l}</dt><dd>${ST.data?num(v):'–'}</dd></div>`).join('')}</dl>
 ${ST.data?`<table><thead><tr><th>Image</th><th>Ikon</th><th class="n">Dilihat</th><th class="n">Diunduh</th></tr></thead><tbody>${list.map(x=>`<tr><td>${x.t?`<img src="${esc(mini(x.t))}" alt="" loading="lazy">`:''}</td><td>${esc(x.t?.name||x.s)}${x.t?'':' <span class="st draft">Sudah dihapus</span>'}</td><td class="n">${num(x.view)}</td><td class="n">${num(x.download)}</td></tr>`).join('')}</tbody></table>`:''}`}
 <p class="stfoot"><button type="button" class="link-btn" data-stoff>Putuskan</button></p>`}

/* publish to GitHub: every saved change goes out by itself a few seconds later */
let pubT=0,pubBusy=false,pubAgain=false,pubMsg='';
function pubUi(m){if(m!==undefined)pubMsg=m;const b=$('#cmspub'),s=$('#pubstate');if(!b||!s)return;const on=publisher.connected();b.textContent=on?'Publikasikan':'Hubungkan GitHub';b.disabled=pubBusy;
 s.textContent=on?(pubMsg||'Terhubung ke GitHub. Perubahan ikon Live terpublikasi otomatis.'):'Mode Lokal: perubahan hanya ada di browser ini. Hubungkan GitHub supaya ikon Live otomatis terlihat semua pengunjung, atau pakai Export ZIP. Ikon Draft tidak ikut dipublikasikan.';$('#cmsdis').hidden=!on}
function queuePublish(){if(!publisher?.connected())return;clearTimeout(pubT);pubT=setTimeout(publishNow,4000);pubUi('Perubahan akan dipublikasikan sebentar lagi…')}
async function publishNow(){clearTimeout(pubT);pubT=0;if(pubBusy){pubAgain=true;return}pubBusy=true;pubUi('Mempublikasikan ke GitHub…');let m;
 try{const r=await publisher.publish();m=(r.changed?'Terkirim ke GitHub. Pengunjung melihatnya dalam sekitar 1–2 menit.':'Semua ikon Live sudah terpublikasi.')+(r.skipped?` ${r.skipped} gambar dari thiings.co tidak dikirim karena lisensinya. Kalau itu gambarmu sendiri, kosongkan Source link ikonnya.`:'')}
 catch(e){m='Belum terpublikasi: '+(e?.code==='github'?e.message:'terjadi kesalahan. Klik Publikasikan untuk mencoba lagi.')}
 pubBusy=false;pubUi(m);if(pubAgain){pubAgain=false;queuePublish()}}
addEventListener('beforeunload',e=>{if(pubT||pubBusy)e.preventDefault()});
function openGithubDialog(){
 show($('#modal'),head('Hubungkan GitHub')+`<div class="db"><form id="ghf" novalidate>
  <p>Setelah terhubung, semua ikon <b>Live</b> di browser ini langsung dipublikasikan, begitu juga setiap perubahan berikutnya.</p>
  <ol style="margin:12px 0 12px 20px"><li>Buka <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">halaman token GitHub</a>.</li><li>Repository access: <b>Only select repositories</b>, pilih <b>iconcontainer</b> saja.</li><li>Permissions: <b>Contents</b>, pilih <b>Read and write</b>.</li><li>Beri masa berlaku, buat tokennya, lalu tempel di bawah.</li></ol>
  <label class="f">Token GitHub<input id="ghtok" type="password" autocomplete="off" placeholder="github_pat_…" required></label>
  <label class="f">Password admin<input id="ghpw" type="password" autocomplete="current-password" required><small>Dipakai untuk mengenkripsi token di browser ini.</small></label>
  <p class="err" id="gherr" role="alert" hidden></p>
  <div class="auth-actions"><button class="black" type="submit">Hubungkan</button><button class="ghost" type="button" data-close>Batal</button></div></form></div>`);
 $('#ghf').onsubmit=async e=>{e.preventDefault();const er=$('#gherr'),b=$('#ghf .black'),t=$('#ghtok').value.trim();er.hidden=true;
  if(!t){er.textContent='Tempel token GitHub dulu.';er.hidden=false;return}
  b.disabled=true;try{await publisher.connect(t,$('#ghpw').value);$('#modal').close();publishNow()}catch(x){er.textContent=why(x);er.hidden=false;b.disabled=false}};
}

function openAccountDialog(){
 const curName=authUser?.username||authUser?.email||'';
 show($('#modal'),head('Pengaturan Akun Admin')+`<div class="db"><form id="accf" novalidate>
  <label class="f">Password saat ini<div class="pw-wrap"><input id="acur" type="password" autocomplete="current-password" required><button type="button" class="pw-toggle" id="atog0" aria-label="Tampilkan password">${eyeSvg}</button></div></label>
  <label class="f">Username baru<input id="anewu" type="text" minlength="3" maxlength="40" value="${esc(curName)}" required></label>
  <label class="f">Password baru (opsional)<div class="pw-wrap"><input id="anewp" type="password" autocomplete="new-password" minlength="8" placeholder="Kosongkan jika tidak ingin mengganti"><button type="button" class="pw-toggle" id="atog1" aria-label="Tampilkan password">${eyeSvg}</button></div></label>
  <p class="err" id="aerr" role="alert" hidden></p>
  <div class="auth-actions"><button class="black" type="submit">Simpan perubahan</button><button class="ghost" type="button" data-close>Batal</button></div>
 </form></div>`);
 bindPwToggle($('#acur'),$('#atog0'));
 bindPwToggle($('#anewp'),$('#atog1'));
 $('#accf').onsubmit=async e=>{
  e.preventDefault();const er=$('#aerr');er.hidden=true;
  const cur=$('#acur').value,nu=$('#anewu').value.trim(),np=$('#anewp').value;
  if(!cur){er.textContent='Masukkan password saat ini.';er.hidden=false;return}
  try{
   await authApi.changeCredentials(cur,nu,np);
   $('#modal').close();built=false;renderCms();toast('Akun admin diperbarui');
  }catch(err){er.textContent=why(err);er.hidden=false}
 };
}

window.renderCms=()=>{
 if(cms.hidden)return;
 if(backendMode==='local'&&!authReady){return renderLoading()}
 if(!canEdit){
  if(backendMode==='local')return authApi?.hasAccount()?renderLogin():renderSetupAccount();
  cms.classList.remove('auth-mode');
  cms.innerHTML=`<header class="ch"><h1>CMS</h1><button class="ghost" data-x>View site</button></header><div class="pane" style="grid-column:1/-1"><p>Only people with edit access can open the CMS.</p></div>`;built=false;authMode='';return;
 }
 cms.classList.remove('auth-mode');authMode='';
 if(!built){
  built=true;
  const uname=backendMode==='local'?(authUser?.username||authUser?.email||''):'';
  const hdrExtra=backendMode==='local'
   ?`${uname?`<span class="cms-user" title="${esc(uname)}">${esc(uname)}</span>`:''}<button class="black" id="cmspub" type="button" style="height:40px"></button><button class="ghost" id="cmsexp" type="button">Export ZIP</button><button class="ghost" id="cmsacc" type="button">Akun</button><button class="ghost" id="cmsout" type="button">Keluar</button>`
   :'<claude-share></claude-share>';
  cms.innerHTML=`<header class="ch"><h1>IconContainer CMS</h1><div class="cms-actions">${hdrExtra}<button class="ghost" data-x>Lihat situs</button></div></header><nav class="side" aria-label="Collections"></nav><div class="pane">${backendMode==='local'?'<div class="local-banner"><span id="pubstate" role="status"></span> <button type="button" class="link-btn" id="cmsdis" hidden>Putuskan</button></div>':''}<div class="bar2"><input class="find" id="cmsq" type="search" aria-label="Search this collection" placeholder="Search"><label class="ghost" id="implab" style="cursor:pointer">Import images<input id="imp" type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden></label><button class="black" data-new></button></div><p id="hint" style="color:var(--mute);margin-bottom:12px"></p><div id="tbl"></div></div>`;
  $('#cmsq').oninput=e=>{V.q=e.target.value;table()};
  $('#imp').onchange=e=>{const f=[...e.target.files];e.target.value='';bulk(f)};
  $('#cmsout')?.addEventListener('click',async()=>{await authApi?.signOut();built=false;toast('Berhasil keluar')});
  $('#cmsacc')?.addEventListener('click',openAccountDialog);
  if(backendMode==='local'){$('#cmspub').onclick=()=>publisher.connected()?publishNow():openGithubDialog();$('#cmsdis').onclick=()=>{clearTimeout(pubT);pubT=0;publisher.disconnect();pubUi('');toast('GitHub diputuskan')};pubUi()}
  $('#cmsexp')?.addEventListener('click',async e=>{
   const b=e.currentTarget;b.disabled=true;b.textContent='Menyiapkan…';
   try{
    const {blob,drafts}=await assets.exportZip();
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='iconcontainer-export.zip';a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),5000);toast(drafts?`ZIP berhasil diunduh, tanpa ${drafts} draft`:'ZIP berhasil diunduh');
   }catch{toast('Gagal membuat file ZIP')}
   b.disabled=false;b.textContent='Export ZIP';
  });
 }
 table();
};

function table(){
 const gate=backendMode==='local'&&cloud&&!cloud.connected()&&(V.tab==='stats'||V.tab==='requests');cms.querySelector('.bar2').hidden=V.tab==='stats'||gate;
 const n={things:S.things.length,categories:S.cats.length,requests:S.requests.filter(r=>!r.done).length},q=V.q.toLowerCase(),has=(...a)=>a.join(' ').toLowerCase().includes(q);
 cms.querySelector('.side').innerHTML=[['things','Icons'],['categories','Categories'],['requests','Requests'],...(backendMode==='local'&&cloud?[['stats','Analytics']]:[])].map(([k,l])=>`<button data-tab="${k}" aria-current="${V.tab===k}">${l}<span>${n[k]??''}</span></button>`).join('');
 const nb=cms.querySelector('[data-new]');nb.hidden=V.tab==='requests';nb.textContent=V.tab==='things'?'New icon':'New category';$('#implab').hidden=V.tab!=='things'||!assets;
 $('#hint').textContent={things:'Import gambar dengan nama sesuai slug (misal: coffee-cup.png) untuk mengganti gambar ikon tersebut. Atau langsung paste gambar di halaman ini. File lain akan menjadi ikon baru yang langsung tampil di kanvas. Ikon berstatus Draft tidak tampil.',categories:'Kategori yang di-pin tampil sebagai tombol berwarna di kanvas (maksimal 5).',requests:'Permintaan ikon baru dan laporan gambar.',stats:'Satu orang dihitung sekali untuk tiap ikon dalam 8 jam. Kunjungan dari browser admin ini tidak dihitung.'}[V.tab];
 if(gate)return cloudLogin();if(V.tab==='stats')return statsPane();
 let h='';
 if(V.tab==='things')h=S.things.length?`<table><thead><tr><th>Image</th><th>Name</th><th class="hm">Slug</th><th class="hm">Categories</th><th class="hm">Date</th><th>Status</th></tr></thead><tbody>${S.things.filter(t=>has(t.name,t.slug,t.tags)).map(t=>`<tr data-id="${esc(t.id)}"><td><img src="${esc(mini(t))}" alt="" loading="lazy"></td><td><button class="nm">${esc(t.name)}</button></td><td class="hm">${esc(t.slug)}</td><td class="hm">${esc((t.cats||[]).map(c=>catOf(c)?.name).filter(Boolean).join(', '))}</td><td class="hm">${esc(t.date)}</td><td><span class="st ${t.status==='live'?'':'draft'}">${t.status==='live'?'Live':'Draft'}</span></td></tr>`).join('')}</tbody></table>`:'<p style="color:var(--mute)">Belum ada ikon. Klik <b>New icon</b> atau <b>Import images</b> untuk mulai menambahkan.</p>';
 if(V.tab==='categories')h=S.cats.length?`<table><thead><tr><th>Name</th><th>Button label</th><th>Pinned</th><th>Icons</th></tr></thead><tbody>${S.cats.filter(c=>has(c.name)).map(c=>`<tr data-id="${esc(c.id)}"><td><button class="nm">${esc(c.name)}</button></td><td>${esc(c.pill)}</td><td>${c.pinned?'Yes':'No'}</td><td>${S.things.filter(t=>(t.cats||[]).includes(c.id)).length}</td></tr>`).join('')}</tbody></table>`:'<p style="color:var(--mute)">Belum ada kategori.</p>';
 if(V.tab==='requests')h=S.requests.length?`<table><thead><tr><th>Message</th><th>Type</th><th class="hm">Sent</th><th></th></tr></thead><tbody>${S.requests.filter(r=>has(r.text)).map(r=>`<tr><td>${esc(r.text)}</td><td>${r.kind==='report'?'Report: '+esc(r.icon):'Request'}</td><td class="hm">${esc(String(r.at).slice(0,10))}</td><td class="req-acts"><button class="ghost btn-sm" data-done="${esc(r.id)}">${r.done?'Reopen':'Mark done'}</button>${backendMode==='local'?`<button class="del-sm" data-delreq="${esc(r.id)}" aria-label="Hapus permintaan">Hapus</button>`:''}</td></tr>`).join('')}</tbody></table>`:'<p style="color:var(--mute)">Belum ada permintaan atau laporan.</p>';
 $('#tbl').innerHTML=h;
}

cms.addEventListener('click',async e=>{
 const c=e.target.closest('button,tr');if(!c)return;
 if('x'in c.dataset)return go('');
 if(c.dataset.tab){V.tab=c.dataset.tab;V.q=$('#cmsq').value='';if(V.tab==='requests')loadRequests();return table()}
 if('new'in c.dataset)return open(null);
 if(c.dataset.days){ST.days=+c.dataset.days;return loadStats()}
 if('reload'in c.dataset)return loadStats();
 if('stoff'in c.dataset){cloud.signOut();ST.data=null;S.requests=[];return table()}
 if(c.dataset.done){
  if(backendMode==='local'){
   const r=S.requests.find(x=>x.id===c.dataset.done);if(!r)return;
   try{if(cloud){await cloud.setDone(r.id,!r.done);await loadRequests()}else await db.doc('requests/'+r.id).update({done:!r.done})}catch(x){toast(why(x))}
   return;
  }
  const [who,i]=c.dataset.done.split('/');try{const ref=db.doc('requests/'+who),items=(await ref.get()).data().items.map((r,k)=>k==i?{...r,done:!r.done}:r);await ref.update({items})}catch(x){toast(why(x))}return;
 }
 if(c.dataset.delreq){
  try{if(cloud){await cloud.removeRequest(c.dataset.delreq);await loadRequests()}else await db.doc('requests/'+c.dataset.delreq).delete();toast('Permintaan dihapus')}catch(x){toast(why(x))}
  return;
 }
 const id=e.target.closest('tr')?.dataset.id;if(id)open(id);
});

function open(id,saved){
 const isT=V.tab==='things',o=id?(isT?S.things:S.cats).find(x=>x.id===id):null;if(id&&!o)return;
 const v=saved||(isT?{name:o?.name||'',slug:o?.slug||'',description:o?.description||'',tags:(o?.tags||[]).join(', '),date:o?.date||today(),source:o?.source||'',status:o?.status||'live',cats:o?.cats||[],image:o?.image||'',imagePath:o?.imagePath||''}:{name:o?.name||'',pill:o?.pill||'',pinned:!!o?.pinned});
 edit={id,isT,image:v.image,imagePath:v.imagePath||'',file:null};
 show(ed,head(o?o.name:isT?'New icon':'New category')+`<div class="db"><form id="edf">${isT?`<label class="drop"><img src="${esc(src({image:v.image}))}" alt=""><span><b>${v.image?'Replace image':'Add an image'}</b><br><small>${assets?'Klik, seret, atau paste (Ctrl+V / Cmd+V). ':''}${assets?(backendMode==='local'?'PNG, JPG, WebP, atau GIF (maks 20 MB), dikompres otomatis':'PNG, JPG, WebP, atau GIF (maks 5 MB)'):'Uploads are not available in this view'}</small></span><input type="file" id="efile" accept="image/png,image/jpeg,image/webp,image/gif" ${assets?'':'disabled'}></label>`:''}
 <label class="f">Name<input id="ename" required maxlength="80" value="${esc(v.name)}"></label>${isT?`<label class="f">Slug<input id="eslug" maxlength="80" value="${esc(v.slug)}"><small>The end of the icon’s link: #icon-${esc(v.slug||'name')}</small></label>
 <label class="f">Description<textarea id="edesc" maxlength="600">${esc(v.description)}</textarea></label><div class="f" role="group" aria-label="Categories">Categories<div class="chk">${S.cats.map(c=>`<label><input type="checkbox" name="cat" value="${esc(c.id)}" ${v.cats.includes(c.id)?'checked':''}>${esc(c.name)}</label>`).join('')}</div></div>
 <label class="f">Tags<input id="etags" value="${esc(v.tags)}"><small>Separate tags with commas</small></label><label class="f">Date<input id="edate" type="date" value="${esc(v.date)}"></label><label class="f">Source link<input id="esrc" type="url" value="${esc(v.source)}" placeholder="https://"><small>For icons made by someone else. Shows a credit and removes the download button.</small></label><label class="f">Status<select id="estatus"><option value="draft">Draft</option><option value="live" ${v.status==='live'?'selected':''}>Live</option></select></label>`
 :`<label class="f">Button label<input id="epill" maxlength="24" value="${esc(v.pill)}"><small>Short, lowercase</small></label><div class="chk"><label><input type="checkbox" id="epin" ${v.pinned?'checked':''}>Pin to the canvas</label></div>`}<p class="err" hidden></p></form></div>
 <div class="df">${o?'<button class="del" id="edel">Delete</button>':'<span style="flex:1"></span>'}<button class="ghost" data-close>Cancel</button><button class="black" form="edf" style="height:44px">Save</button></div>`);
 if(isT){let touched=!!id;$('#eslug').oninput=()=>touched=true;$('#ename').oninput=e=>{if(!touched)$('#eslug').value=slugify(e.target.value)};
  const drop=ed.querySelector('.drop'),take=f=>{if(!f?.type.startsWith('image/'))return;edit.file=f;drop.querySelector('img').src=URL.createObjectURL(f);
   const n=f.name.replace(/\.\w+$/,'');if(!$('#ename').value.trim()&&!/^(image|unknown|blob|clipboard.*)?$/i.test(n)){$('#ename').value=titled(n);$('#ename').oninput({target:$('#ename')})}};edit.take=take;
  $('#efile').onchange=e=>take(e.target.files[0]);drop.ondragover=e=>{e.preventDefault();drop.classList.add('over')};drop.ondragleave=()=>drop.classList.remove('over');drop.ondrop=e=>{e.preventDefault();drop.classList.remove('over');if(assets)take(e.dataTransfer.files[0])}}
 $('#edf').onsubmit=e=>{e.preventDefault();save2()};
 if(o){let armed=false;$('#edel').onclick=async e=>{if(!armed){armed=true;e.target.textContent='Delete for good?';setTimeout(()=>{armed=false;if(e.target.isConnected)e.target.textContent='Delete'},4000);return}
  try{await db.doc((isT?'things/':'categories/')+id).delete();if(isT)tidy(o.image,o.imagePath,id);ed.close();toast('Deleted');queuePublish()}catch(x){toast(why(x))}}}
}

const vals=()=>edit.isT?{name:$('#ename').value.trim(),slug:$('#eslug').value,description:$('#edesc').value.trim(),tags:$('#etags').value,date:$('#edate').value,status:$('#estatus').value,source:$('#esrc').value.trim(),cats:[...ed.querySelectorAll('[name=cat]:checked')].map(x=>x.value),image:edit.image,imagePath:edit.imagePath||''}:{name:$('#ename').value.trim(),pill:$('#epill').value.trim(),pinned:$('#epin').checked};
const tidy=(img,imgPath,id)=>{
 if(!assets)return;
 if(backendMode==='local'){
  if(imgPath&&!S.things.some(t=>t.id!==id&&t.imagePath===imgPath))assets.delete(imgPath).catch(()=>{});
  return;
 }
 if(img&&!img.startsWith('img/')&&!S.things.some(t=>t.id!==id&&t.image===img))assets.delete(img).catch(()=>{});
};

async function save2(){
 const b=ed.querySelector('.black'),er=ed.querySelector('.err'),v=vals(),old=edit.image,oldPath=edit.imagePath;er.hidden=true;
 const no=m=>{er.textContent=m;er.hidden=false;b.disabled=false;b.textContent='Save';er.scrollIntoView({block:'nearest'})};
 if(!db)return no('The CMS is not connected in this view.');
 if(edit.isT&&v.source&&!okUrl(v.source))return no('Source link harus berupa alamat lengkap yang diawali https://');
 b.disabled=true;b.textContent='Saving…';let saving='';
 try{
  if(edit.isT){
   v.slug=unique(slugify(v.slug||v.name),edit.id);
   v.tags=[...new Set(v.tags.split(',').map(s=>s.trim().toLowerCase()).filter(Boolean))];
   if(edit.file){const up=await assets.upload(edit.file,v.slug);v.image=up.id;v.imagePath=up.path||'';saving=shrunk(up.before,up.after)}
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
  ed.close();toast(saving?'Saved, '+saving:'Saved');queuePublish();
 }catch(x){no(why(x))}
}

/* paste: into the open form, or on the icon list to start a new icon */
document.addEventListener('paste',e=>{
 if(cms.hidden||!canEdit||!assets||V.tab!=='things'||$('#modal').open)return;
 const f=[...(e.clipboardData?.files||[])].filter(x=>x.type.startsWith('image/'));if(!f.length)return;
 if(e.target.closest?.('input,textarea')&&e.clipboardData.getData('text/plain'))return; // text with a picture of itself, as Word and Excel copy it
 e.preventDefault();
 if(ed.open){if(edit?.isT){edit.take(f[0]);toast('Gambar ditempel')}return}
 if(f.length>1)return bulk(f);
 open(null);edit.take(f[0]);$('#ename').focus();
});

async function bulk(files){
 let rep=0,add=0,bad=0,before=0,after=0,ord=Math.min(0,...S.things.map(x=>x.order??0));
 for(const [i,f] of files.entries()){
  toast(`Importing ${i+1} of ${files.length}`);
  const s=slugify(f.name.replace(/\.\w+$/,''))||'icon',t=S.things.find(x=>x.slug===s);
  try{
   const a=await assets.upload(f,s);before+=a.before||0;after+=a.after||0;
   if(t){const o=t.image,op=t.imagePath;await db.doc('things/'+t.id).update({image:a.id,imagePath:a.path||''});tidy(o,op,t.id);rep++}
   else{const n=s.replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase());await db.collection('things').add({name:n,slug:s,image:a.id,imagePath:a.path||'',cats:[],tags:[],description:'',source:'',date:today(),status:'live',order:--ord});add++}
  }catch{bad++}
 }
 toast(`${rep} replaced, ${add} new ${add===1?'icon':'icons'}${bad?`, ${bad} failed`:''}${after<before?', '+shrunk(before,after):''}`);if(rep+add)queuePublish();
}

// keep an open editor's typing when a new version reloads the page
window.claude?.hot?.snapshot?.(()=>ed.open?{tab:V.tab,id:edit.id,v:vals()}:null);
window.claude?.hot?.ready?.(d=>{if(!d?.v)return;const t=setInterval(()=>{if(!S.ready||!canEdit)return;clearInterval(t);V.tab=d.tab;go('cms');renderCms();open(d.id,d.v)},200);setTimeout(()=>clearInterval(t),15000)});
}
