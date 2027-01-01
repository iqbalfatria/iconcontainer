const PAGE_URL=''; // kosong = tombol share memakai alamat halaman yang sedang dibuka
const CLOUD_URL='https://gfgzldbpoabjngglyezh.supabase.co',CLOUD_KEY='sb_publishable_2G4F9_fK-EGwz9dKG23RKg_z33rRwK5'; // Project URL dan publishable key Supabase, lihat README. Keduanya memang publik. Kosong = statistik mati
const $=s=>document.querySelector(s), esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const I=Object.fromEntries(Object.entries({
 plus:'<path d="M5 12h14M12 5v14"/>',menu:'<path d="M3 6h18M3 12h18M3 18h18"/>',x:'<path d="M18 6 6 18M6 6l12 12"/>',back:'<path d="m12 19-7-7 7-7M19 12H5"/>',
 dl:'<path d="M12 15V3m-5 7 5 5 5-5M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>',share:'<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
 say:'<path d="M11 5 6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>',flag:'<path d="M4 22V3h15l-3 6 3 6H4"/>',grid:'<path d="M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z"/>',wand:'<path d="m3 21 12-12M15 4V2M15 14v-2M8 9h2M20 9h2M18 12l1 1M18 6l1-1"/>',ext:'<path d="M7 17 17 7M8 7h9v9"/>'
}).map(([k,v])=>[k,`<svg viewBox="0 0 24 24" aria-hidden="true">${v}</svg>`]));
const PIN=['#98FB98','#87CEEB','#DDA0DD','#FF9F9F','#C7E36B'];
const S={things:[],cats:[],requests:[],q:'',cat:'all',list:[],ready:false}; let db=null,user=null,assets=null,downloads=null,canEdit=false,backendMode='static',authApi=null,publisher=null,authUser=null,authReady=false;
const live=()=>S.things.filter(t=>t.status==='live');
const src=t=>/^img\/[\w-]+\.(png|jpe?g|webp|gif)$/.test(t.image||'')?t.image:/^blob:/.test(t.image||'')?t.image:/^[\w-]+$/.test(t.image||'')?'/_blob/'+t.image:'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><rect x="1" y="1" width="7" height="7" rx="1.5" fill="#e4e2dd"/></svg>');
const okUrl=u=>/^https:\/\/[^\s"'<>]+$/.test(u||'')&&URL.canParse(u),readHash=()=>{try{return decodeURIComponent(location.hash.slice(1))}catch{return ''}}; // malformed links count as no link
// small copy for the canvas and lists; ignored when it belongs to an older image
const mini=t=>{const m=/^img\/s\/([\w-]+)\.(png|webp)$/.exec(t.thumb||'');return m&&/^img\/([\w-]+)\.\w+$/.exec(t.image||'')?.[1]===m[1]?t.thumb:src(t)};
const srcUrl=t=>okUrl(t.source)?t.source:'',srcName=t=>new URL(srcUrl(t)).hostname.replace(/^www\./,'');
const own=()=>live().filter(t=>!srcUrl(t)); // icons from another collection carry a credit and are never offered for download
const used=c=>live().some(t=>(t.cats||[]).includes(c.id));
const catOf=id=>S.cats.find(c=>c.id===id);
const cloud=window.initCloud?.(CLOUD_URL,CLOUD_KEY)||null;
// visitor statistics: no cookies, and the admin's own browser is not counted
function track(kind,slug){if(cloud&&!localStorage.getItem('ic_admin_auth_v1')&&!navigator.webdriver&&window===top&&!/^(localhost|127\.)/.test(location.hostname))cloud.track(kind,slug)}
let tt;function toast(m){const e=$('#toast');e.textContent=m;e.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>e.classList.remove('on'),3200)}

/* ---------- endless canvas ---------- */
const C=200,stage=$('#stage'),world=$('#world'),cells=new Map();let ox=0,oy=0,vx=0,vy=0,raf=0;
// closest zoom reads 90% and shows three icons across the screen; the canvas opens at normal size, or at the limit on narrow screens
let ZMAX,ZMIN,ZHOME;const limits=()=>{ZMAX=innerWidth/3/C;ZMIN=Math.min(.4,ZMAX*.35);ZHOME=Math.min(1,ZMAX)};limits();
let z=ZHOME,zt=z,zx=0,zy=0,zraf=0,zlast=0;
const mod=(a,n)=>((a%n)+n)%n, gcd=(a,b)=>b?gcd(b,a%b):a;
let stride=1;const spiral=new Map();
function layout(){ // unfiltered: repeat forever. filtered: each result once, spiralling out from the centre
 const n=S.list.length;stride=Math.max(1,Math.round(n*.382));while(n>1&&gcd(stride,n)>1)stride++;
 spiral.clear();let x=0,y=0,dx=1,dy=0,leg=1,step=0,turn=0;
 for(let i=0;i<n;i++){spiral.set(x+','+y,i);x+=dx;y+=dy;if(++step===leg){step=0;[dx,dy]=[-dy,dx];if(++turn%2===0)leg++}}
 cells.forEach(e=>e.remove());cells.clear();draw()}
const filtered=()=>S.cat!=='all'||!!S.q.trim();
const at=(x,y)=>{const n=S.list.length;if(!n)return null;if(filtered()){const i=spiral.get(x+','+y);return i===undefined?null:S.list[i]}return S.list[mod(x+y*stride,n)]};
function draw(){const w=innerWidth,h=innerHeight,cx=w/2+ox,cy=h/2+oy;world.style.transform=`translate3d(${cx}px,${cy}px,0) scale(${z})`;
 const x0=Math.floor((-cx/z-100)/C),x1=Math.ceil(((w-cx)/z+100)/C),y0=Math.floor((-cy/z-100)/C),y1=Math.ceil(((h-cy)/z+100)/C),keep=new Set();
 for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const k=x+','+y,t=at(x,y);if(!t)continue;keep.add(k);if(cells.has(k))continue;
  const b=document.createElement('button');b.className='cell';b.dataset.slug=t.slug;b.setAttribute('aria-label',t.name);b.style.transform=`translate(${x*C-100}px,${y*C-100}px)`;
  const i=new Image(),f=src(t),s=t.thumb||!/^img\//.test(f)?mini(t):f.replace(/^img\/(.+)\.\w+$/,'img/s/$1.webp');if(s!==f){i.dataset.full=f;i.onerror=()=>{i.onerror=null;i.src=f}}i.src=s;i.alt='';i.draggable=false;b.append(i);world.append(b);cells.set(k,b)}
 const sharp=z*160*devicePixelRatio>440; // zoomed in: the small copy would look soft
 cells.forEach((e,k)=>{if(!keep.has(k)){e.remove();cells.delete(k);return}
  const i=e.firstChild,f=i.dataset.full;if(sharp&&f){delete i.dataset.full;const n=new Image();n.onload=()=>{i.onerror=null;i.src=f};n.src=f}})}
const calm=matchMedia('(prefers-reduced-motion:reduce)');
let last=0;function glide(t){const dt=Math.min(40,t-last||16);last=t;const f=Math.pow(.9,dt/16.7);ox+=vx*dt;oy+=vy*dt;vx*=f;vy*=f;draw();if(Math.hypot(vx,vy)>.01)raf=requestAnimationFrame(glide);else raf=0}
function fling(){if(calm.matches)return;cancelAnimationFrame(raf);last=performance.now();raf=requestAnimationFrame(glide)}
const halt=()=>{cancelAnimationFrame(raf);cancelAnimationFrame(zraf);raf=zraf=0;zt=z;vx=vy=0};

/* zoom: keeps the point under the cursor or between the fingers in place */
function zoomTo(n,x,y){n=Math.min(ZMAX,Math.max(ZMIN,n));const px=x-innerWidth/2,py=y-innerHeight/2,k=n/z;ox=px-(px-ox)*k;oy=py-(py-oy)*k;z=n;draw();
 $('#zpct').textContent=Math.round(z/ZMAX*90)+'%';$('#zout').disabled=z<=ZMIN+.001;$('#zin').disabled=z>=ZMAX-.001}
function zoomBy(f,x=innerWidth/2,y=innerHeight/2){cancelAnimationFrame(raf);raf=0;vx=vy=0;zt=Math.min(ZMAX,Math.max(ZMIN,(zraf?zt:z)*f));zx=x;zy=y;if(calm.matches)return zoomTo(zt,x,y);if(!zraf){zlast=performance.now();zraf=requestAnimationFrame(zoomStep)}}
function zoomStep(t){const dt=Math.min(40,Math.max(1,t-zlast));zlast=t;const r=Math.log(zt/z);if(Math.abs(r)<.002){zraf=0;return zoomTo(zt,zx,zy)}zoomTo(z*Math.exp(r*(1-Math.pow(.78,dt/16.7))),zx,zy);zraf=requestAnimationFrame(zoomStep)}
$('#zin').onclick=()=>zoomBy(1.35);$('#zout').onclick=()=>zoomBy(1/1.35);$('#zpct').onclick=()=>zoomBy(ZHOME/(zraf?zt:z));
addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey||e.target.closest('input,textarea,select,dialog')||!$('#detail').hidden||!$('#cms').hidden)return;const f={'+':1.35,'=':1.35,'-':1/1.35,'_':1/1.35,'0':ZHOME/(zraf?zt:z)}[e.key];if(f){e.preventDefault();zoomBy(f)}});
let gs=1;stage.addEventListener('gesturestart',e=>{e.preventDefault();halt();gs=z});stage.addEventListener('gesturechange',e=>{e.preventDefault();if(!fingers.size)zoomTo(gs*e.scale,e.clientX,e.clientY)}); // Safari trackpads
const fingers=new Map();let pinch=null;
const span=()=>{const [a,b]=[...fingers.values()];return{d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),x:(a.x+b.x)/2,y:(a.y+b.y)/2}};
stage.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch'||fingers.size>1)return;fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(fingers.size===2){halt();pinch=span();p=null;moved=true;for(const id of fingers.keys())stage.setPointerCapture(id)}});
stage.addEventListener('pointermove',e=>{const f=fingers.get(e.pointerId);if(!f)return;f.x=e.clientX;f.y=e.clientY;if(!pinch)return;const s=span();ox+=s.x-pinch.x;oy+=s.y-pinch.y;zoomTo(z*s.d/pinch.d,s.x,s.y);pinch=s});
const lift=e=>{if(!fingers.delete(e.pointerId)||!pinch)return;pinch=null;for(const [id,f] of fingers)p={id,x:f.x,y:f.y,sx:f.x,sy:f.y,t:e.timeStamp}}; // the finger that stays keeps dragging
stage.addEventListener('pointerup',lift);stage.addEventListener('pointercancel',lift);
let p=null,moved=false;
stage.addEventListener('pointerdown',e=>{if(e.button||p||pinch)return;halt();moved=false;p={id:e.pointerId,x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,t:e.timeStamp}});
stage.addEventListener('pointermove',e=>{if(!p||e.pointerId!==p.id)return;if(!moved){if(Math.hypot(e.clientX-p.sx,e.clientY-p.sy)<5)return;moved=true;stage.setPointerCapture(p.id);stage.classList.add('drag')}
 const dx=e.clientX-p.x,dy=e.clientY-p.y,dt=Math.max(1,e.timeStamp-p.t);ox+=dx;oy+=dy;const k=Math.min(1,dt/30);vx+=(dx/dt-vx)*k;vy+=(dy/dt-vy)*k;p.x=e.clientX;p.y=e.clientY;p.t=e.timeStamp;if(!raf)raf=requestAnimationFrame(()=>{raf=0;draw()})});
const up=e=>{if(!p||e.pointerId!==p.id)return;const idle=e.timeStamp-p.t>80;p=null;stage.classList.remove('drag');if(moved&&!idle)fling();else vx=vy=0};
stage.addEventListener('pointerup',up);stage.addEventListener('pointercancel',up);
stage.addEventListener('click',e=>{const b=e.target.closest('.cell');if(moved&&e.detail){moved=false;return}if(b)go('icon-'+b.dataset.slug)});
stage.addEventListener('wheel',e=>{e.preventDefault();if(e.ctrlKey||e.metaKey){const d=Math.max(-40,Math.min(40,e.deltaY*(e.deltaMode?16:1)));return zoomBy(Math.exp(-d*.01),e.clientX,e.clientY)}halt();const m=e.deltaMode?16:1;ox-=(e.shiftKey&&!e.deltaX?e.deltaY:e.deltaX)*m;oy-=(e.shiftKey&&!e.deltaX?0:e.deltaY)*m;draw()},{passive:false});
stage.addEventListener('keydown',e=>{const d={ArrowLeft:[1,0],ArrowRight:[-1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}[e.key];if(!d)return;e.preventDefault();halt();ox+=d[0]*C/2;oy+=d[1]*C/2;draw()});
stage.addEventListener('focusin',e=>{const b=e.target.closest?.('.cell');if(!b||!b.matches(':focus-visible'))return;const r=b.getBoundingClientRect();ox+=Math.max(0,-r.left)-Math.max(0,r.right-innerWidth);oy+=Math.max(0,-r.top)-Math.max(0,r.bottom-innerHeight);draw()});
addEventListener('resize',()=>{const home=Math.abs(z-ZHOME)<.001;halt();limits();zoomTo(home?ZHOME:z,innerWidth/2,innerHeight/2)});

/* ---------- search and categories ---------- */
function apply(recentre=true){const q=S.q.trim().toLowerCase();let l=live();
 if(S.cat==='latest')l=[...l].sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,12);
 else if(S.cat!=='all')l=l.filter(t=>(t.cats||[]).includes(S.cat));
 else if(q)l=l.filter(t=>[t.name,...(t.tags||[]),...(t.cats||[]).map(c=>catOf(c)?.name)].join(' ').toLowerCase().includes(q));
 S.list=l;if(recentre){halt();ox=oy=0}layout();const f=filtered();
 $('#q').placeholder=`Search ${live().length||''} icons`.replace('  ',' ');
 $('#request').hidden=f;$('#results').hidden=!f;$('#results').textContent=`${l.length} ${l.length===1?'result':'results'} • Clear`;
 $('#dlall').hidden=!(downloads&&own().length);credits();$('#shareq').hidden=!f;$('#empty').hidden=!(S.ready&&!l.length);pills()}
function credits(){const m=new Map();live().filter(srcUrl).forEach(t=>m.set(srcName(t),new URL(srcUrl(t)).origin));$('#credit').hidden=!m.size;$('#credit').innerHTML='Icons by '+[...m].map(([n,u])=>`<a href="${esc(u)}" target="_blank" rel="noopener">${esc(n)}</a>`).join(', ')}
function setCat(id,label){S.cat=id;S.q=id==='all'?'':label;$('#q').value=S.q;if(location.hash)history.replaceState(null,'',location.pathname+location.search),route();apply()}
function pills(){const l=[['all','all','#FF8500'],['latest','latest','#FFD700'],...S.cats.filter(c=>c.pinned&&used(c)).slice(0,5).map((c,i)=>[c.id,c.pill||c.name.toLowerCase(),PIN[i]])];
 $('#pills').innerHTML=l.map(([i,n,c])=>`<button class="pill" data-c="${esc(i)}" aria-pressed="${S.cat===i&&(i!=='all'||!S.q)}" style="background:${c}">${esc(n)}</button>`).join('')+`<button class="pill" data-more style="background:#9CA3AF">more</button>`}
$('#pills').onclick=e=>{const b=e.target.closest('button');if(!b)return;'more'in b.dataset?allCats():setCat(b.dataset.c,b.textContent)};
$('#q').oninput=e=>{S.q=e.target.value;S.cat='all';apply()};
$('#q').onkeydown=e=>{if(e.key==='Escape')setCat('all')};
$('#results').onclick=()=>setCat('all');

/* ---------- dialogs ---------- */
const head=t=>`<div class="dh"><h2>${esc(t)}</h2><button class="x" data-close aria-label="Close">${I.x}</button></div>`;
document.querySelectorAll('dialog').forEach(d=>d.addEventListener('click',e=>{if(e.target===d&&d.id!=='editor'||e.target.closest('[data-close]'))d.close()}));
const show=(d,html)=>{d.innerHTML=html;d.open||d.showModal()};
function allCats(){show($('#modal'),head('All Categories')+`<div class="db"><div class="cats">${S.cats.filter(used).map(c=>`<button data-c="${esc(c.id)}">${esc(c.name)}</button>`).join('')}</div></div>`);
 $('#modal .cats').onclick=e=>{const b=e.target.closest('button');if(b){$('#modal').close();setCat(b.dataset.c,catOf(b.dataset.c).name)}}}
function discover(){const n=live().length,mob=innerWidth<=1000;show($('#sheet'),head('What is IconContainer?')+`<div class="db"><p>An endless canvas of 3D icons to browse, with ${n} in it right now.${own().length<n?' Icons credited to another collection belong to their makers and are shown for personal, non-commercial use.':''}</p>
 <button class="bar" data-a="cats" style="background:#FF8500">${I.grid}Browse categories</button><button class="bar" data-a="latest" style="background:#FFD700">${I.wand}See the latest icons</button><button class="bar" data-a="req" style="background:#98FB98">${I.plus}Request an icon</button>
 ${downloads&&own().length?`<button class="bar" data-a="dl" style="background:#87CEEB">${I.dl}Download the collection</button>`:''}${canEdit?`<button class="bar" data-a="cms" style="background:#DDA0DD">${I.menu}Open the CMS</button>`:''}</div>
 <div class="df">Made by <a href="https://portfolio-iqbal-fatria.framer.website" target="_blank" rel="noopener">Iqbal Fatria</a></div>`);
 $('#sheet .db').onclick=e=>{const a=e.target.closest('[data-a]')?.dataset.a;if(!a)return;$('#sheet').close();({cats:allCats,latest:()=>setCat('latest','latest'),req:()=>ask('request'),dl:zip,cms:()=>go('cms')})[a]()}}
function ask(kind,t){const rep=kind==='report';show($('#modal'),head(rep?'Report this image':'Request an icon')+`<div class="db"><form><label class="f">${rep?`What is wrong with “${esc(t.name)}”?`:'What should the icon show?'}<textarea id="reqtext" maxlength="500" required>${rep?'':esc(S.cat==='all'?S.q:'')}</textarea></label><p class="err" hidden></p><div><button class="black">Send</button></div></form></div>`);
 $('#modal form').onsubmit=async e=>{e.preventDefault();const v=$('#reqtext').value.trim(),b=e.target.querySelector('.black'),er=$('#modal .err');if(!v)return;b.disabled=true;er.hidden=true;
  try{if(cloud&&backendMode==='local')await cloud.sendRequest(kind,v,t?.slug||'');
   else{if(!db)throw 0;
   if(backendMode==='local'){await db.collection('requests').add({kind,text:v,icon:t?.slug||'',at:new Date().toISOString(),done:false})}
   else{const uid=await user?.id?.();if(!uid)throw 0;const ref=db.doc('requests/'+uid),was=(await ref.get()).data()?.items||[]; // one document per person; only editors read them all
    await ref.set({items:[...was.slice(-199),{kind,text:v,icon:t?.slug||'',at:new Date().toISOString(),done:false}]})}}
   $('#modal').close();toast(rep?'Report sent':'Request sent')}
  catch{er.textContent=backendMode==='local'?'This could not be sent. Please try again later.':'This could not be sent. Your account may only have view access to this page.';er.hidden=false;b.disabled=false}}}
$('#request').innerHTML=I.plus+'Request';$('#burger').innerHTML=I.menu;$('#shareq').innerHTML=I.share;
$('#request').onclick=$('#emptyreq').onclick=()=>ask('request');$('#burger').onclick=$('#discover').onclick=discover;$('#cmsbtn').onclick=()=>go('cms');
async function copy(hash){try{await navigator.clipboard.writeText((PAGE_URL||location.href.split('#')[0])+(hash?'#'+hash:''));toast('Link copied')}catch{toast('Copying is blocked in this view')}}
$('#shareq').onclick=()=>copy(S.cat!=='all'?'category-'+S.cat:'');

/* ---------- downloads ---------- */
// outside claude.ai there is no downloads service, so the browser saves the file itself
const browserSave={save:async({filename,data})=>{const a=document.createElement('a');a.href=URL.createObjectURL(data);a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),10000)}};
const bytes=async t=>{const r=await fetch(src(t));if(!r.ok)throw Error('image');return r.blob()}, ext=b=>({'image/jpeg':'jpg','image/webp':'webp','image/svg+xml':'svg','image/gif':'gif'})[b.type]||'png';
async function save(filename,data){try{await downloads.save({filename,data});toast('Saved');return true}catch(e){if(e?.code!=='declined')toast('The download did not go through')}}
async function one(t){try{const b=await bytes(t);if(await save(t.slug+'.'+ext(b),b))track('download',t.slug)}catch{toast('The image could not be loaded')}}
const lib=()=>window.JSZip?Promise.resolve():new Promise((r,j)=>{const s=document.createElement('script');s.src='jszip.min.js';s.onload=r;s.onerror=j;document.head.append(s)});
async function zip(){const b=$('#dlall');if(b.disabled)return;b.disabled=true;try{await lib();const z=new JSZip(),l=own();let n=0;for(const t of l){const d=await bytes(t);z.file(t.slug+'.'+ext(d),d);b.textContent=`${++n} of ${l.length}`}
 if(await save('iconcontainer.zip',await z.generateAsync({type:'blob'})))track('zip')}catch{toast('The collection could not be packed')}b.textContent='download all';b.disabled=false}
$('#dlall').onclick=zip;

/* ---------- detail ---------- */
function detail(slug){const t=live().find(x=>x.slug===slug),d=$('#detail');if(!t){if(S.ready){toast('That icon is not in the collection');go('')}return}
 const c=catOf(t.cats?.[0]),rel=live().filter(x=>x!==t).map(x=>[x,(x.cats||[]).filter(k=>(t.cats||[]).includes(k)).length*2+(x.tags||[]).filter(k=>(t.tags||[]).includes(k)).length*3]).filter(x=>x[1]).sort((a,b)=>b[1]-a[1]).slice(0,12).map(x=>x[0]);
 const small=innerWidth<=760;
 d.innerHTML=`<div class="tools">${window.speechSynthesis?`<button class="round" data-a="say" aria-label="Read aloud">${I.say}</button>`:''}<button class="round" data-a="share" aria-label="Copy link">${I.share}</button><button class="round" data-a="flag" aria-label="Report this image">${I.flag}</button><button class="round" data-a="back" aria-label="Close">${I.x}</button></div>
 <div class="hero"><img src="${esc(src(t))}" alt="${esc(t.name)}"><div class="info"><div class="tags">${(t.cats||[]).slice(0,1).map(k=>catOf(k)).filter(Boolean).map(k=>`<button class="tag" data-c="${esc(k.id)}">${esc(k.name.toLowerCase())}</button>`).join('')}${(t.tags||[]).map(g=>`<button class="tag" data-t="${esc(g)}">${esc(g)}</button>`).join('')}</div>
 <h1>${esc(t.name)}</h1><p>${esc(t.description)}</p>${srcUrl(t)?`<p class="by">Icon by <a href="${esc(srcUrl(t))}" target="_blank" rel="noopener">${esc(srcName(t))}</a></p>`:''}<div class="row"><button class="black" data-a="back">${I.back}${small?'Back':'Back to Grid'}</button>${downloads&&!srcUrl(t)?`<button class="black" data-a="dl">${I.dl}${small?'Download':'Download Image'}</button>`:''}</div></div></div>
 ${rel.length?`<div class="rel"><h2>Related Icons</h2><div class="grid">${rel.map(r=>`<a href="#icon-${esc(r.slug)}"><img src="${esc(mini(r))}" alt="" loading="lazy">${esc(r.name)}</a>`).join('')}</div>${c?`<button class="more" data-c="${esc(c.id)}">More ${esc(c.name)} icons →</button>`:''}</div>`:''}`;
 d.onclick=e=>{const b=e.target.closest('button');if(!b)return;const a=b.dataset.a;if(b.dataset.c)setCat(b.dataset.c,catOf(b.dataset.c).name);else if(b.dataset.t){S.cat='all';S.q=$('#q').value=b.dataset.t;go('');apply()}
  else({back:()=>go(''),share:()=>copy('icon-'+t.slug),flag:()=>ask('report',t),dl:()=>one(t),say:()=>{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(t.name+'. '+t.description);u.lang='en';speechSynthesis.speak(u)}})[a]?.()};
 if(d.hidden||d.dataset.slug!==slug){track('view',slug);d.hidden=false;d.scrollTop=0;d.tabIndex=-1;d.focus({preventScroll:true})}d.dataset.slug=slug}

/* ---------- routes ---------- */
function go(h){if(h)location.hash=h;else{history.replaceState(null,'',location.pathname+location.search);route()}}
function route(){const h=readHash(),inCms=h==='cms'||h==='admin';if(!h.startsWith('icon-')){$('#detail').hidden=true;window.speechSynthesis?.cancel()}
 $('#cms').hidden=!inCms;if(h.startsWith('icon-'))detail(h.slice(5));else if(inCms)window.renderCms?.();
 else if(h.startsWith('category-')&&S.ready){const id=h.slice(9),c=catOf(id);if(c||id==='latest')setCat(id,c?.name||id)}}
addEventListener('hashchange',route);
addEventListener('keydown',e=>{if(e.key==='Escape'&&!document.querySelector('dialog[open]')&&!$('#detail').hidden)go('')});

/* ---------- data ---------- */
const rows=s=>s.docs.map(d=>({...d.data(),id:d.id})).sort((a,b)=>(a.order??1e9)-(b.order??1e9)||String(a.name).localeCompare(b.name));
let first=true,unsubThings=null,unsubCats=null,unsubReqs=null;function refresh(){if(!S.ready)return;apply(first);first=false;route()}
async function bundled(){const r=await fetch('content.json');const j=await r.json();S.things=j.things;S.cats=j.categories;S.ready=true;refresh()}
function stopReqs(){if(unsubReqs){unsubReqs();unsubReqs=null}wr=false;S.requests=[]}
function watchThingsLocal(ok,bad){if(unsubThings){unsubThings();unsubThings=null}
 const q=canEdit?db.collection('things').limit(1000):db.collection('things').where('status','==','live').limit(1000);
 unsubThings=q.onSnapshot(s=>ok('things',s),bad)}
async function start(){pills();track('visit');zoomTo(ZHOME,innerWidth/2,innerHeight/2);
 const use=n=>window.claude?.use?window.claude.use(n).catch(()=>null):Promise.resolve(null);
 use('downloads').then(d=>{downloads=d||(window.claude?.use?null:browserSave);$('#dlall').hidden=!(d&&own().length);if(!$('#detail').hidden)route()});
 use('assets').then(a=>{if(a)assets=a});
 const claudeDb=await use('db');
 if(!claudeDb&&window.initLocalBackend){
  const loc=await window.initLocalBackend().catch(()=>null);
  if(loc){backendMode='local';db=loc.db;assets=loc.assets;user=loc.user;authApi=loc.auth;publisher=loc.publisher;
   loc.onUpdate(n=>{if(n&&$('#cms').hidden)toast(n===1?'1 new icon added':n+' new icons added')});
   const got={};
   const ok=(k,s)=>{S[k]=rows(s);got[k]=true;if(got.things&&got.cats){note('');S.ready=true}refresh()};
   const bad=()=>{if(!S.ready)bundled().catch(()=>note('The icons could not be loaded.'))};
   unsubCats=db.collection('categories').onSnapshot(s=>ok('cats',s),bad);
   watchThingsLocal(ok,bad);
   authApi.onAuthStateChanged(async u=>{authUser=u;canEdit=u?await authApi.isAdmin(u):false;authReady=true;
    $('#cmsbtn').hidden=!canEdit;watchThingsLocal(ok,bad);
    if(canEdit)watchRequests();else stopReqs();
    const h=readHash();if(h==='cms'||h==='admin')window.renderCms?.()});
   route();return}
 }
 use('user').then(async u=>{user=u;canEdit=!!(await u?.canEdit?.());authReady=true;$('#cmsbtn').hidden=!canEdit;if(canEdit)watchRequests();route()});
 db=claudeDb;if(db)backendMode='claude';if(!db){authReady=true;return bundled().catch(()=>note('The icons could not be loaded.'))}
 const timer=setTimeout(()=>{if(!S.ready)note('The collection is taking longer than usual to load.')},10000);const got={};
 const ok=(k,s)=>{S[k]=rows(s);got[k]=true;if(got.things&&got.cats&&(S.things.length||!s.metadata.fromCache)){clearTimeout(timer);note('');S.ready=true}refresh()};
 const bad=()=>{clearTimeout(timer);if(!S.ready)bundled().catch(()=>note('The icons could not be loaded.'));else note('Live updates have stopped. Reopen the page to see new changes.')};
 db.collection('things').limit(1000).onSnapshot(s=>ok('things',s),bad);db.collection('categories').onSnapshot(s=>ok('cats',s),bad);watchRequests()}
let wr=false;function watchRequests(){if(wr||!db||!canEdit)return;wr=true;
 if(backendMode==='local'&&cloud){window.loadRequests?.();return}
 if(backendMode==='local'){unsubReqs=db.collection('requests').limit(500).onSnapshot(s=>{S.requests=s.docs.map(d=>({...d.data(),id:d.id})).sort((a,b)=>String(b.at).localeCompare(String(a.at)));window.renderCms?.()},()=>{});return}
 db.collection('requests').limit(1000).onSnapshot(s=>{S.requests=s.docs.flatMap(d=>(d.data().items||[]).map((r,i)=>({...r,id:d.id+'/'+i}))).sort((a,b)=>String(b.at).localeCompare(String(a.at)));window.renderCms?.()},()=>{})}
function note(m){$('#note').textContent=m;$('#note').hidden=!m}
document.addEventListener('DOMContentLoaded',start);
