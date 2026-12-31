
const ART=[
{n:"01",t:"The Arch of Becoming",c:"Traditional",img:"lotus.jpg",s:"Pink lotuses rise inside a deep-blue Rajasthani arch. Look slowly — one person sees devotion, another sees a doorway, another sees themselves blooming."},
{n:"02",t:"A Quiet Sun",c:"Botanical",img:"pink-tulip.jpg",s:"A single tulip under a red sun. Spring, but silent. Hope does not need to shout."},
{n:"03",t:"The Hill That Waits",c:"Abstract",img:"sunset-hills.jpg",s:"Warm hills, one dark plant, one patient sun. Some things grow only when nobody is watching."},
{n:"04",t:"Where the River Learns to Rise",c:"Botanical",img:"blue-leaf.jpg",s:"Blue leaves climbing like water finding its way up — waves that refuse to fall."},
{n:"05",t:"Breathing in Green",c:"Botanical",img:"green-leaf.jpg",s:"A vine that does not hurry. Neither should you."},
{n:"06",t:"Everything I Want, Wants Me More",c:"Abstract",img:"cat-moon.jpg",s:"She is not chasing. She is attracting. The moon, the flowers and the whole sky agree."},
{n:"07",t:"The Orange Door",c:"Abstract",img:"orange-door.jpg",s:"A black-and-white street, and one door that refuses to be ordinary."},
{n:"08",t:"Frames Within Frames",c:"Traditional",img:"frames.jpg",s:"Borders inside borders — every frame changes what the centre means."},
{n:"09",t:"Four Seasons, One Bloom",c:"Abstract",img:"easel-bloom.jpg",s:"One flower holding four weathers at once, on a small easel in evening light."}];
ART.forEach(a=>a.img=(window.ART_IMAGES&&ART_IMAGES[a.img])||('assets/'+a.img));
document.querySelectorAll('[data-art]').forEach(im=>{im.src=(window.ART_IMAGES&&ART_IMAGES[im.dataset.art])||('assets/'+im.dataset.art)});
const SEASONS=[{i:1,k:"Spring"},{i:2,k:"Desert"},{i:3,k:"Sea"},{i:4,k:"Forest"}];
document.getElementById('grid4').innerHTML=SEASONS.map(x=>{const a=ART[x.i];return `<figure class="season"><div class="frame"><img src="${a.img}" alt="${a.t} — full painting"></div><figcaption><span class="num">${x.k}</span><h3>${a.t}</h3><p>${a.s}</p></figcaption></figure>`}).join('');
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]))}
function renderCards(){document.getElementById('cards').innerHTML=ART.map((a,i)=>`<article class="card" data-cat="${esc(a.c)}" data-i="${i}"><div class="frame"><img src="${esc(a.img)}" alt="${esc(a.t)} — full painting" loading="lazy"></div><div class="meta"><span>${esc(a.n)}</span><div><h3>${esc(a.t)}</h3><p>${esc(a.c)}</p></div></div></article>`).join('');bindCards()}
renderCards();
fetch('/api/artworks').then(r=>r.ok?r.json():{artworks:[]}).then(d=>{(d.artworks||[]).forEach((w,i)=>ART.push({n:String(ART.length+1).padStart(2,'0'),t:w.title,c:w.category,img:w.image_url,s:w.story}));if(d.artworks&&d.artworks.length){renderCards();const c=document.querySelector('[data-count="9"]');if(c)c.dataset.count=ART.length;ScrollTrigger.refresh()}}).catch(()=>{});
/* petals */
const cat=document.getElementById('catScene');
for(let i=0;i<16;i++){const p=document.createElement('div');p.className='petal';p.style.left=(4+Math.random()*92)+'%';p.style.top=(Math.random()*70)+'%';p.style.opacity=.35+Math.random()*.55;cat.appendChild(p)}
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
gsap.registerPlugin(ScrollTrigger);
let lenis=null;
if(!reduced && window.Lenis){lenis=new Lenis({duration:1.3,smoothWheel:true});lenis.on('scroll',ScrollTrigger.update);gsap.ticker.add(t=>lenis.raf(t*1000));gsap.ticker.lagSmoothing(0)}
document.querySelectorAll('nav a').forEach(a=>a.addEventListener('click',e=>{const el=document.querySelector(a.getAttribute('href'));if(el&&lenis){e.preventDefault();lenis.scrollTo(el,{offset:-10})}}));
gsap.to('#progress',{width:'100%',ease:'none',scrollTrigger:{scrub:.3,start:0,end:'max'}});
if(reduced){gsap.set('.reveal,.door-cap',{opacity:1,y:0});gsap.set('#doorL',{xPercent:-104});gsap.set('#doorR',{xPercent:104})}
else{
/* hero entrance */
gsap.from('.door-head > *',{y:56,opacity:0,duration:1.15,stagger:.14,ease:'power3.out',delay:.15});
gsap.from('#archWrap',{y:80,opacity:0,duration:1.3,ease:'power3.out',delay:.45});
/* door opens, pinned */
const dtl=gsap.timeline({scrollTrigger:{trigger:'#doorScene',start:'top top',end:'+=130%',scrub:1,pin:true,anticipatePin:1}});
dtl.to('#scrollHint',{opacity:0,duration:.18},0)
   .to('#doorL',{xPercent:-104,rotateY:-14,duration:1,ease:'power2.inOut'},0)
   .to('#doorR',{xPercent:104,rotateY:14,duration:1,ease:'power2.inOut'},0)
   .fromTo('.lotus-reveal img',{scale:1.14},{scale:1,duration:1,ease:'power2.out'},0)
   .to('#glow',{opacity:1,duration:.7},.25)
   .to('#doorCap',{opacity:1,y:0,duration:.45},.62);
/* seasons cover lifts, cards rise */
gsap.from('#cover',{clipPath:'inset(0 0 100% 0)',duration:1.2,ease:'power3.inOut',scrollTrigger:{trigger:'#cover',start:'top 88%'}});gsap.from('.cover-card',{opacity:0,y:26,duration:1,delay:.35,ease:'power3.out',scrollTrigger:{trigger:'#cover',start:'top 88%'}});
gsap.from('.season',{y:110,opacity:0,rotate:1.2,stagger:.16,duration:1.15,ease:'power3.out',scrollTrigger:{trigger:'#grid4',start:'top 84%'}});
document.querySelectorAll('.season .frame img').forEach(img=>gsap.fromTo(img,{scale:1.06},{scale:1,ease:'none',scrollTrigger:{trigger:img,start:'top bottom',end:'bottom top',scrub:1}}));
/* cat theme then reveal */
gsap.from('#moon',{y:130,opacity:0,scale:.82,duration:1.4,ease:'power3.out',scrollTrigger:{trigger:'#catScene',start:'top 72%'}});
gsap.utils.toArray('.petal').forEach((p,i)=>gsap.to(p,{y:-(60+Math.random()*130),x:(Math.random()*90-45),rotation:180+Math.random()*220,duration:5+Math.random()*4,repeat:-1,yoyo:true,ease:'sine.inOut',delay:i*.22}));
gsap.from('#catFrame',{clipPath:'inset(0 50% 0 50%)',scale:.94,duration:1.5,ease:'power3.inOut',scrollTrigger:{trigger:'#catFrame',start:'top 82%'}});
gsap.from('.cat-cap',{y:34,opacity:0,duration:1,scrollTrigger:{trigger:'.cat-cap',start:'top 92%'}});
/* marquee infinite + heading reveals + parallax (UrbanWorks feel) */
gsap.to('#marqueeTrack',{xPercent:-50,duration:22,ease:'none',repeat:-1});
gsap.utils.toArray('.seasons h2,.cat-scene h2,.gallery h2,.about h2').forEach(h=>gsap.from(h,{y:70,opacity:0,clipPath:'inset(0 0 100% 0)',duration:1.25,ease:'power3.out',scrollTrigger:{trigger:h,start:'top 88%'}}));
document.querySelectorAll('.card .frame,.about .frame').forEach(f=>gsap.fromTo(f,{y:36},{y:-36,ease:'none',scrollTrigger:{trigger:f,start:'top bottom',end:'bottom top',scrub:1.2}}));
gsap.from('.filters button',{y:24,opacity:0,stagger:.07,duration:.8,ease:'power3.out',scrollTrigger:{trigger:'.filters',start:'top 90%'}});
/* gallery + about */
gsap.from('.card',{y:90,opacity:0,stagger:.1,duration:1.05,ease:'power3.out',scrollTrigger:{trigger:'#cards',start:'top 86%'}});
gsap.utils.toArray('.reveal').forEach(el=>gsap.to(el,{opacity:1,y:0,duration:1.1,ease:'power3.out',scrollTrigger:{trigger:el,start:'top 88%'}}));
/* philosophy words light up */
const pt=document.getElementById('philText');pt.innerHTML=pt.textContent.trim().split(' ').map(w=>`<span class="w">${w}</span>`).join(' ');
gsap.to('#philText .w',{opacity:1,stagger:.08,ease:'none',scrollTrigger:{trigger:'.philosophy',start:'top 72%',end:'top 28%',scrub:1}});
document.querySelectorAll('[data-count]').forEach(el=>{const end=+el.dataset.count;const o={v:0};gsap.to(o,{v:end,duration:1.6,ease:'power2.out',scrollTrigger:{trigger:el,start:'top 90%'},onUpdate:()=>el.textContent=Math.round(o.v)})});
}
/* filters + modal */
document.querySelectorAll('.filters button').forEach(b=>b.onclick=()=>{document.querySelectorAll('.filters button').forEach(x=>x.classList.remove('on'));b.classList.add('on');
document.querySelectorAll('.card').forEach(c=>{const show=b.dataset.f=='All'||c.dataset.cat==b.dataset.f;c.style.display=show?'':'none';if(show)gsap.fromTo(c,{opacity:0,y:26},{opacity:1,y:0,duration:.6,ease:'power3.out'})});ScrollTrigger.refresh()});
const modal=document.getElementById('modal');
let currentArt=null;
function bindCards(){document.querySelectorAll('.card').forEach(c=>c.onclick=()=>{const a=ART[+c.dataset.i];currentArt=a;document.getElementById('mimg').src=a.img;document.getElementById('mtitle').textContent=a.t;document.getElementById('mstory').textContent=a.s;modal.classList.add('open');gsap.fromTo('.modalbox',{y:44,opacity:0,scale:.97},{y:0,opacity:1,scale:1,duration:.55,ease:'power3.out'});if(lenis)lenis.stop()})}
function closeModal(){modal.classList.remove('open');if(lenis)lenis.start()}
document.getElementById('mclose').onclick=closeModal;modal.onclick=e=>{if(e.target==modal)closeModal()};
addEventListener('keydown',e=>{if(e.key=='Escape')closeModal()});

/* commission inquiry -> backend */
document.getElementById('commission').addEventListener('submit',async e=>{e.preventDefault();const f=e.target,msg=document.getElementById('commissionMsg');msg.textContent='Sending…';
try{const r=await fetch('/api/inquiries',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:f.name.value,email:f.email.value,message:f.message.value,website:f.website.value})});const d=await r.json().catch(()=>({}));
if(!r.ok)throw new Error(d.error||'Could not send. Please try again.');
f.innerHTML='<p class="serif" style="font-size:24px">Thank you. Your inquiry has reached The Artify.</p>'}catch(err){msg.textContent=err.message}});
/* perspective -> backend */
document.getElementById('perspForm').addEventListener('submit',async e=>{e.preventDefault();const msg=document.getElementById('perspMsg');msg.textContent='Saving…';
const pmsg=document.getElementById('ptext').value;try{const r=await fetch('/api/perspectives',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({artwork_title:currentArt?currentArt.t:'',name:document.getElementById('pname').value,message:pmsg,website:document.getElementById('pwebsite').value})});const d=await r.json().catch(()=>({}));
if(!r.ok)throw new Error(d.error||'Could not save. Please try again.');
msg.textContent='Thank you — your perspective is now on the wall.';document.getElementById('ptext').value='';if(window.__addPerspective)window.__addPerspective(d.perspective||{artwork_title:currentArt?currentArt.t:'',message:pmsg,created_at:new Date().toISOString()},true)}catch(err){msg.textContent=err.message}});

/* ===== UrbanWorks-feel: loader unroll, dock heading, paper stack, view-turn, reel, cursor ===== */
(function(){
const EASE='cubic-bezier(.32,.72,.24,1)';
/* preloader: bar fills, paper unrolls upward (rotateX) revealing hero */
const loader=document.getElementById('loader');
if(loader&&!reduced){
  if(lenis)lenis.stop();
  const ltl=gsap.timeline({onComplete:()=>{loader.remove();if(lenis)lenis.start()}});
  ltl.to('.loader-bar i',{width:'100%',duration:1.05,ease:'power2.inOut'},.55)
     .to('.loader-paper',{rotateX:72,yPercent:-30,opacity:0,duration:.62,ease:'power3.in'},1.7)
     .to(loader,{yPercent:-100,duration:.85,ease:'power4.inOut'},1.85);
}else if(loader)loader.remove();
/* nav edge-out stagger */
if(!reduced)gsap.from('nav .logo, nav .links a',{y:-16,opacity:0,duration:.38,stagger:.055,ease:'power3.out',delay:2.15});
/* dock heading: hero title shrinks + docks upward as door scene scrolls (UrbanWorks dock-heading) */
if(!reduced){
  gsap.to('.door-head h1',{scale:.42,y:-120,opacity:.25,ease:'none',transformOrigin:'top center',
    scrollTrigger:{trigger:'#doorScene',start:'top top',end:'+=130%',scrub:1}});
  gsap.to('.door-head .eyebrow,.door-head p',{opacity:0,y:-40,ease:'none',
    scrollTrigger:{trigger:'#doorScene',start:'top top',end:'+=60%',scrub:1}});
  /* paper stack: each section scales/tilts back as next card covers it */
  ['.seasons','.cat-scene','.gallery','.philosophy','.wall'].forEach(sel=>{
    const el=document.querySelector(sel),next=el&&el.nextElementSibling;
    if(!el||!next)return;
    gsap.to(el,{scale:.955,rotateX:2.5,filter:'brightness(.72)',ease:'none',transformPerspective:1200,
      scrollTrigger:{trigger:next,start:'top bottom',end:'top top+=80',scrub:1}});
  });
  /* view-turn: frames 3D-turn as they pass through viewport (UrbanWorks view-turn keyframes) */
  document.querySelectorAll('.card .frame,.season .frame,.cat-frame,.about .frame').forEach(f=>{
    gsap.fromTo(f,{rotateX:-9,rotateY:-4},{rotateX:2,rotateY:4,ease:'none',transformPerspective:850,
      scrollTrigger:{trigger:f,start:'top bottom',end:'bottom top',scrub:1}});
  });
  /* flight-land: season cards fly in from alternating offsets, hard ease */
  document.querySelectorAll('.season').forEach((s,i)=>{
    gsap.from(s,{x:(i%2?160:-160),y:120,scale:.86,opacity:0,duration:1.05,ease:'power4.out',
      scrollTrigger:{trigger:'#grid4',start:'top 80%'},delay:i*.09});
  });
}
/* reel prev/next in modal: .56s slide 104% like UrbanWorks reel */
let reelIdx=0;
function showArt(i,dir){
  reelIdx=(i+ART.length)%ART.length;const a=ART[reelIdx];currentArt=a;
  const box=document.querySelector('.modalbox');
  const apply=()=>{document.getElementById('mimg').src=a.img;document.getElementById('mtitle').textContent=a.t;document.getElementById('mstory').textContent=a.s};
  if(reduced||!dir){apply();return}
  gsap.to(box,{xPercent:dir*-104,duration:.56,ease:'power3.inOut',onComplete:()=>{
    apply();gsap.fromTo(box,{xPercent:dir*104},{xPercent:0,duration:.56,ease:'power3.inOut'});
  }});
}
document.querySelectorAll('.card').forEach(c=>c.addEventListener('click',()=>{reelIdx=+c.dataset.i}));
const mp=document.getElementById('mprev'),mn=document.getElementById('mnext');
if(mp)mp.onclick=()=>showArt(reelIdx-1,-1);
if(mn)mn.onclick=()=>showArt(reelIdx+1,1);
addEventListener('keydown',e=>{if(!modal.classList.contains('open'))return;
  if(e.key=='ArrowRight')showArt(reelIdx+1,1);if(e.key=='ArrowLeft')showArt(reelIdx-1,-1)});
/* custom cursor: dot + lagging ring, grows to "View" over artworks */
if(matchMedia('(pointer:fine)').matches&&!reduced){
  const dot=document.getElementById('cursorDot'),ring=document.getElementById('cursorRing');
  let mx=innerWidth/2,my=innerHeight/2,rx=mx,ry=my;
  addEventListener('mousemove',e=>{mx=e.clientX;my=e.clientY;
    dot.style.transform=`translate(${mx-3}px,${my-3}px)`});
  gsap.ticker.add(()=>{rx+=(mx-rx)*.16;ry+=(my-ry)*.16;
    const s=ring.classList.contains('big')?42:19;
    ring.style.transform=`translate(${rx-s}px,${ry-s}px)`});
  document.querySelectorAll('.card,.season,.frame,a,button').forEach(el=>{
    el.addEventListener('mouseenter',()=>ring.classList.add('big'));
    el.addEventListener('mouseleave',()=>ring.classList.remove('big'));
  });
}
})();

/* ===== Aura colour picker + Perspective wall ===== */
(function(){
const AURAS=[
 {id:'silver',name:'Silver',aura:'#b9c6d1',ink:'#6d2a5f',soft:'rgba(185,198,209,.45)',glow:'rgba(221,227,232,.5)'},
 {id:'lotus',name:'Lotus',aura:'#f2a7bb',ink:'#b23a5e',soft:'rgba(242,167,187,.5)',glow:'rgba(242,167,187,.55)'},
 {id:'marigold',name:'Marigold',aura:'#f4c06a',ink:'#a86a12',soft:'rgba(244,192,106,.5)',glow:'rgba(244,192,106,.55)'},
 {id:'peacock',name:'Peacock',aura:'#5fc6c0',ink:'#14706e',soft:'rgba(95,198,192,.45)',glow:'rgba(95,198,192,.5)'},
 {id:'indigo',name:'Indigo',aura:'#93a5f5',ink:'#37479e',soft:'rgba(147,165,245,.45)',glow:'rgba(147,165,245,.5)'},
 {id:'emerald',name:'Emerald',aura:'#7fd6a8',ink:'#1e7a4c',soft:'rgba(127,214,168,.45)',glow:'rgba(127,214,168,.5)'},
 {id:'coral',name:'Coral',aura:'#ffa08a',ink:'#c24a2e',soft:'rgba(255,160,138,.5)',glow:'rgba(255,160,138,.55)'},
 {id:'lavender',name:'Lavender',aura:'#c3aef0',ink:'#6a4bb0',soft:'rgba(195,174,240,.5)',glow:'rgba(195,174,240,.55)'}];
const root=document.documentElement,sw=document.getElementById('auraSwatches');
function applyAura(a,save){
  root.style.setProperty('--aura',a.aura);root.style.setProperty('--aura-ink',a.ink);
  root.style.setProperty('--aura-soft',a.soft);root.style.setProperty('--aura-glow',a.glow);
  document.querySelectorAll('.aura-swatch').forEach(b=>b.classList.toggle('on',b.dataset.id===a.id));
  if(save)try{localStorage.setItem('artify-aura',a.id)}catch(e){}
}
if(sw){
  sw.innerHTML=AURAS.map(a=>`<button type="button" class="aura-swatch" data-id="${a.id}" aria-label="${a.name} aura"><i style="background:radial-gradient(circle at 35% 30%,#ffffff55,transparent 55%),${a.aura}"></i>${a.name}</button>`).join('');
  sw.querySelectorAll('.aura-swatch').forEach(b=>b.onclick=()=>{const a=AURAS.find(x=>x.id===b.dataset.id);if(a)applyAura(a,true)});
  let saved=null;try{saved=localStorage.getItem('artify-aura')}catch(e){}
  applyAura(AURAS.find(a=>a.id===saved)||AURAS[0],false);
  const panel=document.getElementById('auraPanel'),toggle=document.getElementById('auraToggle');
  toggle.onclick=()=>{const open=panel.hidden;panel.hidden=!open;toggle.setAttribute('aria-expanded',String(open));
    if(open&&!reduced)gsap.fromTo(panel,{opacity:0,y:18,scale:.94,rotateX:8},{opacity:1,y:0,scale:1,rotateX:0,duration:.45,ease:'power3.out'})};
  document.getElementById('auraReset').onclick=()=>{applyAura(AURAS[0],false);try{localStorage.removeItem('artify-aura')}catch(e){}};
  document.addEventListener('click',e=>{if(!panel.hidden&&!document.getElementById('auraPicker').contains(e.target)){panel.hidden=true;toggle.setAttribute('aria-expanded','false')}});
}
/* perspective wall */
const grid=document.getElementById('wallGrid'),empty=document.getElementById('wallEmpty');
function wallCard(p,fresh){
  const d=p.created_at?new Date(p.created_at):null;
  const when=d&&!isNaN(d)?d.toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}):'';
  return `<figure class="wall-card${fresh?' fresh':''}"><blockquote>${esc(p.message)}</blockquote><figcaption><b>${esc(p.artwork_title||'An artwork')}</b><span>${esc(when)}</span></figcaption></figure>`;
}
function syncEmpty(){if(empty)empty.style.display=grid&&grid.children.length?'none':''}
window.__addPerspective=function(p,fresh){
  if(!grid||!p||!p.message)return;
  grid.insertAdjacentHTML('afterbegin',wallCard(p,fresh));syncEmpty();
  const card=grid.firstElementChild;
  if(card&&!reduced)gsap.fromTo(card,{opacity:0,y:-34,rotate:-1.4,scale:.96},{opacity:1,y:0,rotate:0,scale:1,duration:.8,ease:'power3.out'});
  if(window.ScrollTrigger)ScrollTrigger.refresh();
};
if(grid){
  fetch('/api/perspectives').then(r=>r.ok?r.json():{perspectives:[]}).then(d=>{
    grid.innerHTML=(d.perspectives||[]).map(p=>wallCard(p,false)).join('');syncEmpty();
    if(!reduced&&grid.children.length)gsap.from('.wall-card',{y:70,opacity:0,rotate:.8,stagger:.09,duration:1,ease:'power3.out',scrollTrigger:{trigger:'#wallGrid',start:'top 86%'}});
    if(window.ScrollTrigger)ScrollTrigger.refresh();
  }).catch(()=>syncEmpty());
  if(!reduced)gsap.from('.wall h2,.wall .sub',{y:60,opacity:0,stagger:.12,duration:1.15,ease:'power3.out',scrollTrigger:{trigger:'#wall',start:'top 82%'}});
}
})();
