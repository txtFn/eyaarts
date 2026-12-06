// Deploy as a Cloudflare Worker. Never put Cloudinary credentials in frontend code.
const MAX=5*1024*1024;
const TYPES={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
function claims(token){const parts=token.split('.');if(parts.length!==3)throw new Error('Invalid session');return JSON.parse(atob(parts[1].replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(parts[1].length/4)*4,'=')));}
function matches(bytes,type){return type==='image/jpeg'?bytes[0]===255&&bytes[1]===216&&bytes[2]===255:type==='image/png'?[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v):bytes.length>=12&&String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP';}
async function boundedBytes(request){const length=request.headers.get('content-length');if(length!==null&&Number(length)>MAX)throw new Error('Image exceeds 5 MB.');const reader=request.body?.getReader();if(!reader)throw new Error('No image supplied.');const chunks=[];let total=0;try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>MAX){await reader.cancel();throw new Error('Image exceeds 5 MB.')}chunks.push(value);}}finally{reader.releaseLock();}if(!total)throw new Error('No image supplied.');const data=new Uint8Array(total);let pos=0;for(const c of chunks){data.set(c,pos);pos+=c.byteLength;}return data;}
export default {async fetch(request,env){
  const origin=request.headers.get('Origin')||'';const allowed=(env.ALLOWED_ORIGINS||'').split(',').map(s=>s.trim()).filter(Boolean);const cors=allowed.includes(origin)?{'Access-Control-Allow-Origin':origin,'Vary':'Origin','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Max-Age':'600'}:{};
  const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json','Cache-Control':'no-store'}});
  if(!allowed.includes(origin))return reply({error:'Origin not allowed.'},403);
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
  if(request.method!=='POST'||new URL(request.url).pathname!=='/upload')return reply({error:'Not found.'},404);
  if(!['FIREBASE_PROJECT_ID','FIREBASE_API_KEY','ADMIN_UID','CLOUDINARY_CLOUD_NAME','CLOUDINARY_API_KEY','CLOUDINARY_API_SECRET'].every(k=>env[k]))return reply({error:'Upload service is not configured.'},503);
  const token=request.headers.get('Authorization')?.match(/^Bearer ([^\s]+)$/)?.[1];if(!token||token.length>8192)return reply({error:'Sign in as administrator.'},401);
  let decoded;try{decoded=claims(token)}catch{return reply({error:'Invalid session.'},401)}
  const now=Math.floor(Date.now()/1000);
  // These claims are only preliminary checks. Google's server validates the original token below.
  if(!decoded||decoded.aud!==env.FIREBASE_PROJECT_ID||decoded.iss!==`https://securetoken.google.com/${env.FIREBASE_PROJECT_ID}`||decoded.sub!==env.ADMIN_UID||!Number.isFinite(decoded.exp)||decoded.exp<=now)return reply({error:'Administrator authorization required.'},403);
  try{
    const check=await fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key='+encodeURIComponent(env.FIREBASE_API_KEY),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({idToken:token})});
    if(!check.ok)return reply({error:'Firebase could not validate the session.'},401);
    const account=(await check.json()).users?.[0];
    if(!account||account.localId!==env.ADMIN_UID||account.disabled===true||(account.validSince&&Number(decoded.auth_time)<Number(account.validSince)))return reply({error:'Administrator authorization required.'},403);
    const type=request.headers.get('Content-Type');if(!Object.hasOwn(TYPES,type))return reply({error:'Only JPEG, PNG and WebP images are supported.'},415);
    let bytes;try{bytes=await boundedBytes(request)}catch(e){return reply({error:e.message},400)}
    if(!matches(bytes,type))return reply({error:'File does not match the selected image type.'},415);
    if(!/^[a-zA-Z0-9_-]+$/.test(env.CLOUDINARY_CLOUD_NAME))return reply({error:'Upload service configuration is invalid.'},503);
    const publicId='eyaarts/'+crypto.randomUUID(), timestamp=String(Math.floor(Date.now()/1000));
    const params={overwrite:'false',public_id:publicId,timestamp};
    const sign=Object.entries(params).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>`${k}=${v}`).join('&')+env.CLOUDINARY_API_SECRET;
    const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(sign));
    const signature=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
    const form=new FormData();form.append('file',new Blob([bytes],{type}),`artwork.${TYPES[type]}`);for(const [k,v] of Object.entries(params))form.append(k,v);form.append('api_key',env.CLOUDINARY_API_KEY);form.append('signature',signature);
    const upstream=await fetch(`https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/upload`,{method:'POST',body:form});
    if(!upstream.ok)return reply({error:'Image host rejected the upload. Check Cloudinary configuration and quota.'},502);
    const uploaded=await upstream.json();const url=new URL(uploaded.secure_url);if(url.protocol!=='https:'||url.hostname!=='res.cloudinary.com'||!url.pathname.startsWith('/'+env.CLOUDINARY_CLOUD_NAME+'/image/upload/'))return reply({error:'Image host returned an unexpected URL.'},502);
    return reply({imageUrl:url.href});
  }catch{return reply({error:'Upload service could not complete the request.'},502)}
}};
