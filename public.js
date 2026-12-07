// Motion is optional; an unavailable enhancement must not block the gallery.
import('./motion.js').then(m=>m.initMotion('public')).catch(()=>{});
// Public pages use Firestore only. Never fall back to the old data.js records.
const $ = id => document.getElementById(id);
const menu = document.querySelector('.menu'), nav = $('navigation');
menu?.addEventListener('click', () => { const open = menu.getAttribute('aria-expanded') !== 'true'; menu.setAttribute('aria-expanded', String(open)); nav.classList.toggle('open', open); });
nav?.addEventListener('click', e => { if(e.target.closest('a')) {menu.setAttribute('aria-expanded','false');nav.classList.remove('open');} });
if($('year')) $('year').textContent = new Date().getFullYear();
const el = (tag, text, cls) => { const node = document.createElement(tag); if(text != null)node.textContent=String(text); if(cls)node.className=cls; return node; };
const page = document.body.dataset.page;
const money = new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP',minimumFractionDigits:0,maximumFractionDigits:2});
const contact = 'https://www.facebook.com/eyadigiarts';
function imageURL(value) {
  const s=String(value??'').trim();
  if(/^\.\/(Arts|Clays|images)\/[\w .-]+\.(png|jpe?g|webp|gif|avif)$/i.test(s)&&!s.includes('..'))return new URL(s,import.meta.url).href;
  const u=new URL(s);if(u.protocol!=='https:'||u.username||u.password)throw new Error('Unsupported image URL');return u.href;
}
const optionalText=value=>String(value??'').trim();
function imageNode(record, cls='') {
  const img=el('img',null,cls);img.alt=optionalText(record.title)||'Artwork';img.loading='lazy';img.decoding='async';
  const fallback=()=>{const msg=el('span','Image unavailable','missing-image');img.replaceWith(msg);};
  img.addEventListener('error',fallback,{once:true});
  try{img.src=imageURL(record.imageUrl);}catch{return el('span','Image unavailable','missing-image');}return img;
}
function state(target,message,retry){const p=el('p',message,'load-state');if(retry){const b=el('button','Retry','button outline');b.type='button';b.onclick=retry;p.append(' ',b);}target.replaceChildren(p);}
let dialog;
function preview(record){
  if(!dialog){dialog=el('dialog');dialog.setAttribute('aria-label','Artwork preview');document.body.append(dialog);dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});}
  const close=el('button','Close','close');close.type='button';close.onclick=()=>dialog.close();
  dialog.replaceChildren(close,imageNode(record));const title=optionalText(record.title),description=optionalText(record.description);if(title)dialog.append(el('h3',title));if(description)dialog.append(el('p',description));dialog.showModal();close.focus();
}
function artworkCard(record,details){const f=el('figure'),b=el('button'),c=el('figcaption');const title=optionalText(record.title),description=optionalText(record.description);b.type='button';b.setAttribute('aria-label',title?`View ${title}`:'View artwork');b.append(imageNode(record));b.onclick=()=>preview(record);if(title)c.append(el('h3',title));if(details&&description)c.append(el('p',description));f.append(b);if(c.childElementCount)f.append(c);return f;}
let allArt=[], category='all';
function renderGallery(){const target=$('full-gallery');if(!target)return;const term=$('gallery-search').value.trim().toLowerCase();const rows=allArt.filter(r=>(category==='all'||r.category===category)&&`${optionalText(r.title)} ${optionalText(r.description)}`.toLowerCase().includes(term));$('gallery-count').textContent=`${rows.length} artwork${rows.length===1?'':'s'}`;if(!rows.length){state(target,'No artworks match your selection.');return;}target.replaceChildren(...rows.map(r=>artworkCard(r,true)));}
let apiPromise;
async function published(name){
  // Dynamically import so CDN/network failures can display a retry message.
  apiPromise ??= Promise.all([import('./firebase-config.js'),import('https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js')]);
  let config, sdk;
  try{[config,sdk]=await apiPromise;}catch(err){apiPromise=null;throw err;}
  const q=sdk.query(sdk.collection(config.db,name),sdk.where('published','==',true));
  const snapshot=await sdk.getDocsFromServer(q);
  return snapshot.docs.map(d=>({...d.data(),id:d.id})).filter(r=>r.published===true);
}
const orderArt=(a,b)=>(Number.isFinite(a.sortOrder)?a.sortOrder:0)-(Number.isFinite(b.sortOrder)?b.sortOrder:0)||String(a.title).localeCompare(String(b.title))||a.id.localeCompare(b.id);
const serviceOrder=['digital-portrait','digital-chibi','clay-chibi','cat-clay-magnets'];
const rank=id=>serviceOrder.includes(id)?serviceOrder.indexOf(id):serviceOrder.length;
function serviceCard(r){const a=el('article');if(page==='services')a.append(imageNode(r,'service-image'));a.append(el('h3',r.title));const price=el('p',typeof r.price==='number'&&Number.isFinite(r.price)&&r.price>=0?money.format(r.price):'Request a quote','price');if(r.id==='cat-clay-magnets'&&typeof r.price==='number'&&Number.isFinite(r.price)&&r.price>=0)price.append(' ',el('small','each'));a.append(price,el('p',r.description));const link=el('a',page==='home'?'View service details':'Ask about this commission','button outline');link.href=page==='home'?'./services.html':contact;if(page!=='home'){link.target='_blank';link.rel='noopener noreferrer';}a.append(link);return a;}
async function loadArt(){const target=$('featured-gallery')||$('full-gallery');if(!target)return;state(target,'Loading artworks…');try{allArt=(await published('artworks')).sort(orderArt);if(page==='home'){const rows=allArt.filter(r=>r.featured===true).slice(0,4);if(!rows.length)state(target,'Explore the full gallery for available artwork.');else target.replaceChildren(...rows.map(r=>artworkCard(r,false)));}else renderGallery();}catch(e){allArt=[];if($('gallery-count'))$('gallery-count').textContent='';state(target,'Unable to load the live gallery. Please try again.',loadArt);console.warn('Gallery load failed:',e.code||e.message);}}
async function loadServices(){const target=$('service-list');if(!target)return;state(target,'Loading commission services…');try{const rows=(await published('services')).sort((a,b)=>rank(a.id)-rank(b.id)||String(a.title).localeCompare(String(b.title)));if(!rows.length)state(target,'No commission services are currently listed. Contact Eya Arts to ask about availability.');else target.replaceChildren(...rows.map(serviceCard));}catch(e){state(target,'Unable to load current services and prices. Please try again.',loadServices);console.warn('Service load failed:',e.code||e.message);}}
for(const b of document.querySelectorAll('[data-category]'))b.addEventListener('click',()=>{category=b.dataset.category;document.querySelectorAll('[data-category]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));if($('full-gallery')?.querySelector('.load-state button'))return;renderGallery();});
$('gallery-search')?.addEventListener('input',()=>{if(!$('full-gallery')?.querySelector('.load-state button'))renderGallery();});
loadArt();loadServices();
