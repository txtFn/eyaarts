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
  const path=new URL(request.url).pathname;
  if(request.method!=='POST'||!['/upload','/cleanup'].includes(path))return reply({error:'Not found.'},404);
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
    if(path==='/cleanup')return await cleanup(request,env,token,reply);
    const type=request.headers.get('Content-Type');if(!Object.hasOwn(TYPES,type))return reply({error:'Only JPEG, PNG and WebP images are supported.'},415);
    let bytes;try{bytes=await boundedBytes(request)}catch(e){return reply({error:e.message},400)}
    if(!matches(bytes,type))return reply({error:'File does not match the selected image type.'},415);
    if(!/^[a-zA-Z0-9_-]+$/.test(env.CLOUDINARY_CLOUD_NAME))return reply({error:'Upload service configuration is invalid.'},503);
    const publicId='eyaarts/'+crypto.randomUUID(), timestamp=String(Math.floor(Date.now()/1000));
    const params={overwrite:'false',public_id:publicId,tags:'eyaarts',timestamp};
    const sign=Object.entries(params).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>`${k}=${v}`).join('&')+env.CLOUDINARY_API_SECRET;
    const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(sign));
    const signature=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
    const form=new FormData();form.append('file',new Blob([bytes],{type}),`artwork.${TYPES[type]}`);for(const [k,v] of Object.entries(params))form.append(k,v);form.append('api_key',env.CLOUDINARY_API_KEY);form.append('signature',signature);
    const upstream=await fetch(`https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/upload`,{method:'POST',body:form});
    if(!upstream.ok)return reply({error:'Image host rejected the upload. Check Cloudinary configuration and quota.'},502);
    const uploaded=await upstream.json();const url=new URL(uploaded.secure_url);if(url.protocol!=='https:'||url.hostname!=='res.cloudinary.com'||!url.pathname.startsWith('/'+env.CLOUDINARY_CLOUD_NAME+'/image/upload/'))return reply({error:'Image host returned an unexpected URL.'},502);
    // Track even uploads that are never attached to a record.
    const id=managedId(url.href,env.CLOUDINARY_CLOUD_NAME);
    if(!id)return reply({error:'Unexpected managed image ID.'},502);
    let cleanupWarning=false;
    try{await fsCall(env,token,'settings/cleanup-'+id,'PATCH',{fields:{imageUrl:{stringValue:url.href},reason:{stringValue:'Unattached upload'},createdAt:{timestampValue:new Date().toISOString()}}});}catch{cleanupWarning=true;}
    return reply({imageUrl:url.href,cleanupWarning});
  }catch{return reply({error:'Upload service could not complete the request.'},502)}
}};

// Only the UUID-shaped public IDs generated by this application can be removed.
function managedId(value,cloud){
  try{const u=new URL(value);if(u.origin!=='https://res.cloudinary.com'||u.username||u.password||u.search||u.hash)return null;
    const parts=u.pathname.split('/');if(parts[1]!==cloud||parts[2]!=='image'||parts[3]!=='upload')return null;
    const match=u.pathname.match(/^\/[^/]+\/image\/upload\/v[0-9]+\/eyaarts\/([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\.(?:jpg|jpeg|png|webp)$/i);
    return match?.[1]??null;
  }catch{return null;}
}
async function fsCall(env,token,path,method='GET',body){
  const base=`https://firestore.googleapis.com/v1/projects/${encodeURIComponent(env.FIREBASE_PROJECT_ID)}/databases/(default)/documents/`;
  const r=await fetch(base+path,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw new Error('Firestore request failed: '+r.status);
  return await r.json();
}
async function referenced(env,token,id){
  for(const collection of ['artworks','services']){
    let next='',pages=0;
    do{
      if(++pages>20)throw new Error('Reference check exceeded safe scan limit.');
      const result=await fsCall(env,token,collection+'?pageSize=100'+(next?'&pageToken='+encodeURIComponent(next):''));
      for(const record of result.documents??[]){
        const value=record.fields?.imageUrl?.stringValue;
        if(typeof value!=='string')throw new Error('An image reference could not be verified.');
        let decoded=value;try{decoded=decodeURIComponent(value)}catch{}
        if(decoded.toLowerCase().includes(id.toLowerCase()))return true;
      }
      next=result.nextPageToken??'';
    }while(next);
  }return false;
}
async function cleanup(request,env,token,reply){
  if(request.headers.get('Content-Type')!=='application/json')return reply({error:'Expected JSON.'},415);
  let id;try{const bytes=await boundedBytes(request);if(bytes.length>2048)throw new Error();id=JSON.parse(new TextDecoder().decode(bytes)).id;}catch{return reply({error:'Invalid cleanup request.'},400)}
  if(typeof id!=='string'||!/^([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i.test(id))return reply({error:'Invalid managed image ID.'},400);
  if(!/^[a-zA-Z0-9_-]+$/.test(env.CLOUDINARY_CLOUD_NAME))return reply({error:'Invalid cloud configuration.'},503);
  // The V2.4 Firestore rules block artwork/service mutations while this lock exists.
  // No auto-expiry: a crashed request must fail closed until the owner verifies it is no longer running.
  let lock;const lockPath='settings/image-cleanup-lock',jobPath='settings/cleanup-'+id;
  try{lock=await fsCall(env,token,'settings?documentId=image-cleanup-lock','POST',{fields:{createdAt:{timestampValue:new Date().toISOString()},operation:{stringValue:id}}});}catch{return reply({error:'Cleanup lock unavailable. Retry later or inspect the lock in Firebase.'},409)}
  let result, status=200;
  try{
    const job=await fsCall(env,token,jobPath);
    if(managedId(job.fields?.imageUrl?.stringValue,env.CLOUDINARY_CLOUD_NAME)!==id)throw new Error('Cleanup entry does not match a managed image.');
    if(await referenced(env,token,id)){
      result={result:'retained',message:'Image is still used by an artwork or service.'};
    }else{
      const params={invalidate:'true',public_id:'eyaarts/'+id,timestamp:String(Math.floor(Date.now()/1000)),type:'upload'};
      const sign=Object.keys(params).sort().map(k=>k+'='+params[k]).join('&')+env.CLOUDINARY_API_SECRET;
      const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(sign));
      const signature=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
      const form=new URLSearchParams({...params,api_key:env.CLOUDINARY_API_KEY,signature});
      const upstream=await fetch(`https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/destroy`,{method:'POST',body:form,signal:AbortSignal.timeout(20000)});
      if(!upstream.ok)throw new Error('Cloudinary rejected deletion.');
      const data=await upstream.json();if(!['ok','not found'].includes(data.result))throw new Error('Cloudinary did not confirm deletion.');
      result={result:'deleted',message:data.result==='ok'?'Hosted image deleted; cache invalidation requested.':'Hosted image already absent.'};
    }
    // Remove the cleanup entry only once the outcome is confirmed.
    await fsCall(env,token,jobPath+'?currentDocument.updateTime='+encodeURIComponent(job.updateTime),'DELETE');
  }catch(e){status=502;result={error:'Cleanup not confirmed. The cleanup entry remains available for retry. '+e.message};}
  finally{try{await fsCall(env,token,lockPath+'?currentDocument.updateTime='+encodeURIComponent(lock.updateTime),'DELETE');}catch{status=503;result={error:'Cleanup lock could not be released. Check the cleanup entry and lock in Firebase before continuing.'};}}
  return reply(result,status);
}
