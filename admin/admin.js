import { auth, db, adminUid } from '../firebase-config.js';
import { uploadEndpoint } from './upload-config.js';
import { artworks } from '../data.js';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut, setPersistence, browserSessionPersistence } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import { collection, doc, getDocs, getDocsFromServer, getDoc, addDoc, updateDoc, deleteDoc, setDoc, runTransaction, serverTimestamp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
const $=id=>document.getElementById(id), form=$('editForm'), field=n=>form.elements.namedItem(n);
const marker=doc(db,'settings','original-import-v1');
let reorderRows=null, reorderBase=null, draggedId=null, localPreview=null;
const editor=$('editor');
let pendingUploads=new Map(), uploadFailed=false;
let records={artworks:[],services:[]}, active='artworks', editing=null, busy=false, generation=0, migrated=false;
const authorized=()=>auth.currentUser?.uid===adminUid;
function notice(message,error=false){$('notice').textContent=message;$('notice').dataset.error=String(error);if(editor.open){$('editorStatus').textContent=message;$('editorStatus').dataset.error=String(error)}}
function verify(){if(!authorized())throw new Error('Administrator authorization required.');}
function imagePath(value){const s=String(value??'').trim();if(/^\.\/(Arts|Clays|images)\/[\w .-]+\.(png|jpe?g|webp|gif|avif)$/i.test(s)&&!s.includes('..'))return s;const u=new URL(s);if(u.protocol!=='https:'||u.username||u.password)throw new Error('Enter a repository image path or HTTPS image URL.');return u.href;}
function imageSrc(value){const path=imagePath(value);return path.startsWith('./')?new URL('../'+path.slice(2),import.meta.url).href:path;}
function clearLocalPreview(){if(localPreview){URL.revokeObjectURL(localPreview);localPreview=null;}}
function preview(){clearLocalPreview();const img=$('preview');img.hidden=true;$('previewError').hidden=true;try{img.src=imageSrc(field('imageUrl').value);img.hidden=false}catch{img.removeAttribute('src')}}
$('preview').addEventListener('error',()=>{$('preview').hidden=true;$('previewError').hidden=false});field('imageUrl').addEventListener('change',()=>{uploadFailed=false;preview();$('uploadStatus').textContent='Image URL updated. Save to apply.'});
async function task(fn){if(busy)return;busy=true;const buttons=[...document.querySelectorAll('button')], controls=[...form.querySelectorAll('input,textarea,select')].filter(c=>!c.disabled);buttons.forEach(b=>b.disabled=true);controls.forEach(c=>c.disabled=true);try{await fn()}catch(e){notice(e.message||String(e),true)}finally{busy=false;buttons.forEach(b=>b.disabled=false);controls.forEach(c=>c.disabled=false);$('importOriginal').disabled=migrated;syncOrderUI();}}
function el(tag,text,cls){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;}
function render(){const list=$('records');list.replaceChildren();const query=$('search').value.toLowerCase();const rows=records[active].filter(r=>`${r.title} ${r.description}`.toLowerCase().includes(query));$('total').textContent=records.artworks.length;$('published').textContent=records.artworks.filter(r=>r.published===true).length;$('drafts').textContent=records.artworks.filter(r=>r.published!==true).length;$('migrationState').textContent=migrated?'Original import completed.':'Original import not yet completed.';$('importOriginal').disabled=migrated||busy;if(!rows.length)list.append(el('p','No matching records.'));for(const r of rows){const item=el('article',null,'record'),img=el('img'),copy=el('div'),actions=el('div',null,'actions');img.alt='';img.loading='lazy';try{img.src=imageSrc(r.imageUrl)}catch{}copy.append(el('h3',r.title),el('p',`${r.published?'Published':'Draft'} · ${active==='services'?'₱'+Number(r.price).toFixed(2):r.category+(r.featured?' · Featured':'')}`));const edit=el('button','Edit','secondary'),remove=el('button','Delete','secondary');edit.onclick=()=>openEditor(r);remove.onclick=()=>removeRecord(active,r);actions.append(edit,remove);item.append(img,copy,actions);list.append(item)}}
async function refresh(){verify();const g=generation;const [a,s,m]=await Promise.all([getDocs(collection(db,'artworks')),getDocs(collection(db,'services')),getDoc(marker)]);if(!authorized()||g!==generation)return;const map=snap=>snap.docs.map(d=>({...d.data(),id:d.id})).sort((a,b)=>(a.sortOrder??0)-(b.sortOrder??0)||String(a.title).localeCompare(String(b.title))||a.id.localeCompare(b.id));records={artworks:map(a),services:map(s)};migrated=m.exists();render();}
function switchTab(name){if(editor.open)return;exitOrder();active=name;$('reorder').hidden=name!=='artworks';editing=null;if(editor.open)editor.close();$('search').value='';$('listHeading').textContent=name==='artworks'?'Artworks':'Services';$('add').textContent=name==='artworks'?'Add artwork':'Add service';for(const [id,match] of [['artTab','artworks'],['serviceTab','services']]){$(id).setAttribute('aria-pressed',String(name===match));$(id).classList.toggle('secondary',name!==match)}render()}
function openEditor(r=null){if(busy||reorderRows||editor.open)return;verify();editing=r?.id??null;pendingUploads=new Map();uploadFailed=false;form.reset();$('editorStatus').textContent='';$('editorStatus').dataset.error='false';$('uploadStatus').textContent=uploadEndpoint?'Choose an image to upload automatically, then save the record.':'Image upload is not configured yet. Existing paths and URLs still work.';const art=active==='artworks';$('editHeading').textContent=(r?'Edit ':'Add ')+(art?'artwork':'service');for(const id of ['categoryField','orderField','featuredField'])$(id).hidden=!art;$('priceField').hidden=art;field('price').required=!art;field('price').disabled=art;field('category').disabled=!art;field('sortOrder').disabled=!art;field('featured').disabled=!art;for(const n of ['title','description','imageUrl','category','sortOrder','price'])if(r?.[n]!=null)field(n).value=r[n];if(!r&&art)field('sortOrder').value=String(Math.max(0,...records.artworks.map(x=>Number(x.sortOrder)||0))+1);field('published').checked=r?.published===true;field('featured').checked=r?.featured===true;editor.showModal();preview();field('title').focus();}
$('artTab').onclick=()=>{if(!busy)switchTab('artworks')};$('serviceTab').onclick=()=>{if(!busy)switchTab('services')};$('add').onclick=()=>openEditor();$('cancel').onclick=cancelEditor;$('closeEditor').onclick=cancelEditor;editor.addEventListener('cancel',e=>{e.preventDefault();cancelEditor()});$('search').oninput=render;
form.onsubmit=e=>{e.preventDefault();task(async()=>{verify();if(uploadFailed||$('imageFile').files.length)throw new Error('Choose an image again or enter a valid image URL before saving.');const title=field('title').value.trim(),description=field('description').value.trim();if(!title||!description)throw new Error('Title and description are required.');const data={title,description,imageUrl:imagePath(field('imageUrl').value),published:field('published').checked,updatedAt:serverTimestamp()};if(active==='artworks'){Object.assign(data,{category:field('category').value,featured:field('featured').checked,sortOrder:Number(field('sortOrder').value)});}else{data.price=Number(field('price').value);if(!Number.isFinite(data.price)||data.price<0)throw new Error('Enter a valid price.');}const old=await saveWithCleanup(active,editing,data);const linked=managedImageId(data.imageUrl);if(linked)pendingUploads.delete(linked);if(old)pendingUploads.set(old.id,old.url);const failures=await cleanTemporaryUploads();closeEditor();await refresh();await refreshCleanup();notice(failures.length?'Record saved. Some image cleanup could not be confirmed; see Image cleanup recovery. '+failures.join(' '):'Record saved. Unused replaced images cleaned up.',failures.length>0);})};
const originalServices=[
{id:'digital-portrait',title:'Digital Portrait',price:200,imageUrl:'./Arts/18.png',description:'A portrait commission cropped around the neck or shoulders, depending on the character.'},
{id:'digital-chibi',title:'Digital Chibi',price:150,imageUrl:'./images/clays.png',description:'A digital chibi portrait of your chosen character.'},
{id:'clay-chibi',title:'Clay Chibi',price:400,imageUrl:'./images/clays.png',description:'A real-life version of a chibi character sculpted from air-dry clay.'},
{id:'cat-clay-magnets',title:'Cat Clay Magnets',price:25,imageUrl:'./Clays/cats-1.png',description:'Stylized cat clay magnets, priced per piece.'}];
$('importOriginal').onclick=()=>{if(!confirm('Import the original 20 digital artwork records and 4 service records?'))return;task(async()=>{verify();if(artworks.length!==20)throw new Error('Expected 20 original artworks; import stopped to protect your data.');const entries=artworks.map((a,i)=>({ref:doc(db,'artworks',`original-art-${String(i+1).padStart(2,'0')}`),data:{title:a.title,description:a.description,imageUrl:imagePath(a.link),category:'digital',sortOrder:i+1,published:true,featured:i<4}}));for(const {id,...service} of originalServices)entries.push({ref:doc(db,'services',id),data:{...service,published:true}});const result=await runTransaction(db,async tx=>{const existing=await tx.get(marker);if(existing.exists())return null;const snapshots=await Promise.all(entries.map(e=>tx.get(e.ref)));let count=0;entries.forEach((e,i)=>{if(!snapshots[i].exists()){tx.set(e.ref,{...e.data,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});count++}});tx.set(marker,{completedAt:serverTimestamp(),imported:count,skipped:entries.length-count});return count;});await refresh();notice(result===null?'Already imported.':`Import complete: ${result} records added, ${24-result} skipped.`);})};
$('export').onclick=()=>task(async()=>{verify();await refresh();const blob=new Blob([JSON.stringify({schemaVersion:1,exportedAt:new Date().toISOString(),...records},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='eyaarts-metadata-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);notice('Metadata export prepared.');});
$('refresh').onclick=()=>task(async()=>{await refresh();notice('Records refreshed.');});
$('loginForm').onsubmit=e=>{e.preventDefault();const f=e.currentTarget;task(async()=>{await setPersistence(auth,browserSessionPersistence);try{await signInWithEmailAndPassword(auth,f.elements.email.value.trim(),f.elements.password.value)}finally{f.elements.password.value=''}})};
$('logout').onclick=()=>task(async()=>{await signOut(auth);notice('Signed out.');});
onAuthStateChanged(auth,async user=>{const g=++generation;records={artworks:[],services:[]};migrated=false;editing=null;pendingUploads.clear();uploadFailed=false;exitOrder();clearLocalPreview();form.reset();if(editor.open)editor.close();$('records').replaceChildren();$('dashboard').hidden=true;$('logout').hidden=true;$('login').hidden=!!user;if(!user){notice('Sign in to manage your collection.');return}if(user.uid!==adminUid){try{await signOut(auth)}finally{notice('This account is not authorized to administer Eya Arts.',true)}return}try{await refresh();if(g!==generation||!authorized())return;$('dashboard').hidden=false;$('logout').hidden=false;notice('Signed in as authorized administrator.');await refreshCleanup();}catch(e){$('logout').hidden=false;notice('Database connection failed: '+e.message,true)}});

// Reorder the entire collection, not a filtered view. Preserve all non-order fields.
function syncOrderUI(){const on=!!reorderRows;$('records').hidden=on;$('orderPanel').hidden=!on;$('search').disabled=on||busy;$('reorder').disabled=on||busy;$('add').disabled=on||busy;$('artTab').disabled=on||busy;$('serviceTab').disabled=on||busy;$('refresh').disabled=on||busy;$('importOriginal').disabled=on||busy||migrated;$('export').disabled=on||busy;if(on)drawOrder();}
function exitOrder(){reorderRows=null;reorderBase=null;draggedId=null;syncOrderUI();}
function drawOrder(){const list=$('orderList');list.replaceChildren();for(const [i,r] of reorderRows.entries()){const row=el('article',null,'order-row');row.draggable=!busy;row.dataset.id=r.id;const grip=el('span','⠿','grip');grip.setAttribute('aria-hidden','true');const img=el('img');img.alt='';try{img.src=imageSrc(r.imageUrl)}catch{}const label=el('span',`${i+1}. ${r.title}`);const actions=el('div',null,'actions');for(const [delta,title] of [[-1,'Move up'],[1,'Move down']]){const b=el('button',delta<0?'↑':'↓','secondary');b.type='button';b.setAttribute('aria-label',`${title}: ${r.title}`);b.disabled=busy||i+delta<0||i+delta>=reorderRows.length;b.onclick=()=>{moveOrder(i,i+delta);};actions.append(b)}row.append(grip,img,label,actions);row.ondragstart=e=>{draggedId=r.id;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',r.id)};row.ondragover=e=>{if(draggedId){e.preventDefault();e.dataTransfer.dropEffect='move';row.classList.add('drag-target')}};row.ondragleave=()=>row.classList.remove('drag-target');row.ondragend=()=>{draggedId=null;row.classList.remove('drag-target')};row.ondrop=e=>{e.preventDefault();row.classList.remove('drag-target');const from=reorderRows.findIndex(x=>x.id===draggedId);draggedId=null;if(from>=0)moveOrder(from,i)};list.append(row)}}
function moveOrder(from,to){if(busy||!reorderRows||from===to)return;const [r]=reorderRows.splice(from,1);reorderRows.splice(to,0,r);drawOrder()}
$('reorder').onclick=()=>{if(busy||editor.open||active!=='artworks')return;verify();if(records.artworks.length>450){notice('Reordering supports up to 450 artworks in one operation.',true);return}editing=null;if(editor.open)editor.close();clearLocalPreview();$('search').value='';reorderRows=[...records.artworks];reorderBase=new Map(reorderRows.map(r=>[r.id,r.sortOrder??null]));syncOrderUI()};
$('cancelOrder').onclick=()=>{if(!busy){exitOrder();render()}};
$('saveOrder').onclick=()=>task(async()=>{verify();if(!reorderRows)return;const rows=[...reorderRows],base=new Map(reorderBase);const fresh=await getDocsFromServer(collection(db,'artworks'));if(fresh.size!==rows.length||fresh.docs.some(d=>!base.has(d.id)))throw new Error('Collection changed in another session. Cancel and refresh before reordering.');await runTransaction(db,async tx=>{const refs=rows.map(r=>doc(db,'artworks',r.id));const snapshots=await Promise.all(refs.map(ref=>tx.get(ref)));for(const [i,snap] of snapshots.entries()){if(!snap.exists()||(snap.data().sortOrder??null)!==base.get(rows[i].id))throw new Error('Order changed in another session. Cancel and refresh before retrying.')}for(const [i,snap] of snapshots.entries())if(snap.data().sortOrder!==i+1)tx.update(refs[i],{sortOrder:i+1,updatedAt:serverTimestamp()})});exitOrder();await refresh();notice('Artwork order saved. Refresh the public gallery to see the changes.')});
const maxUploadBytes=5*1024*1024;
function validateFile(file){if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size===0||file.size>maxUploadBytes)throw new Error('Choose a JPEG, PNG or WebP image of 5 MB or less.')}
// The file picker starts a secure upload automatically. Wait for completion before saving or cancelling.
$('imageFile').onchange=()=>{
  const file=$('imageFile').files[0];if(!file||busy||!editor.open)return;
  task(async()=>{
    verify();uploadFailed=true;const g=generation;
    try{
      validateFile(file);if(!uploadEndpoint)throw new Error('Upload service is not configured.');
      const endpoint=new URL(uploadEndpoint);if(endpoint.protocol!=='https:')throw new Error('Upload requires HTTPS.');
      clearLocalPreview();localPreview=URL.createObjectURL(file);$('preview').src=localPreview;$('preview').hidden=false;$('previewError').hidden=true;
      $('uploadStatus').textContent='Uploading… Please wait before saving or cancelling.';
      notice('Uploading selected image…');const token=await auth.currentUser.getIdToken();
      const res=await fetch(endpoint,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':file.type},body:file,signal:AbortSignal.timeout(60000)});
      const json=await res.json();if(!res.ok)throw new Error(json.error||'Image upload failed.');
      if(g!==generation||!authorized()||!editor.open)throw new Error('Session changed. Check cleanup recovery after signing in.');
      const url=imagePath(json.imageUrl),id=managedImageId(url);if(!id)throw new Error('Unexpected managed image URL.');
      pendingUploads.set(id,url);field('imageUrl').value=url;$('imageFile').value='';uploadFailed=false;preview();
      // If a second image is selected, immediately remove the earlier temporary uploads, never the saved original.
      const failures=await cleanTemporaryUploads(id);
      $('uploadStatus').textContent='Upload complete. Image URL filled automatically.';
      notice(failures.length?'Image uploaded. Earlier temporary image cleanup needs retry.':json.cleanupWarning?'Image uploaded; tracking warning. Cancel will retry cleanup registration.':'Image uploaded. Save changes to link it.',failures.length>0||!!json.cleanupWarning);
    }catch(e){$('imageFile').value='';preview();$('uploadStatus').textContent='Upload failed or unconfirmed. Choose an image again or enter a URL. '+e.message;throw e;}
  });
};
function closeEditor(){if(editor.open)editor.close();editing=null;clearLocalPreview();form.reset();pendingUploads.clear();uploadFailed=false;}
function cancelEditor(){if(busy||!editor.open)return;task(async()=>{
  notice('Cancelling and removing any newly uploaded images…');
  const failures=await cleanTemporaryUploads();closeEditor();await refreshCleanup();
  notice(failures.length?'Editor closed. Image removal could not be confirmed; retry in Image cleanup recovery. '+failures.join(' '):'Cancelled. Any unused temporary uploads were removed.',failures.length>0);
});}
async function cleanTemporaryUploads(except=null){const failures=[];for(const [id,url] of [...pendingUploads]){if(id===except)continue;try{verify();await setDoc(cleanupRef(id),cleanupJob(url,'Automatic temporary or replaced image cleanup'));await requestCleanup(id);pendingUploads.delete(id);}catch(e){failures.push(id+': '+e.message);}}return failures;}

// Image cleanup is a recoverable operation separate from the Firestore record.
function managedImageId(value){
  try{const u=new URL(value);if(u.origin!=='https://res.cloudinary.com'||u.username||u.password||u.search||u.hash)return null;
    const match=u.pathname.match(/^\/tiry8ici\/image\/upload\/v[0-9]+\/eyaarts\/([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\.(?:jpg|jpeg|png|webp)$/i);return match?.[1]??null;
  }catch{return null;}
}
const cleanupRef=id=>doc(db,'settings','cleanup-'+id);
const cleanupJob=(imageUrl,reason)=>({imageUrl,reason,createdAt:serverTimestamp()});
async function refreshCleanup(){
  verify();const g=generation;const snap=await getDocsFromServer(collection(db,'settings'));if(g!==generation||!authorized())return;
  const list=$('cleanupList');list.replaceChildren();
  const jobs=snap.docs.filter(d=>d.id.startsWith('cleanup-')&&managedImageId(d.data().imageUrl)===d.id.slice(8));
  $('cleanupPanel').open=jobs.length>0; if(!jobs.length)list.append(el('p','No pending image cleanup.'));
  for(const job of jobs){const data=job.data(),id=job.id.slice(8),row=el('article',null,'record'),img=el('img'),copy=el('div'),actions=el('div',null,'actions');img.alt='';img.loading='lazy';img.src=data.imageUrl;copy.append(el('h3',data.reason||'Pending cleanup'),el('p',id));const clean=el('button','Retry deletion if unused','secondary');clean.onclick=()=>{if(confirm('Permanently delete this hosted image if no artwork or service uses it? Close any other admin tabs first.'))task(async()=>{const msg=await requestCleanup(id);await refreshCleanup();notice(msg)})};actions.append(clean);row.append(img,copy,actions);list.append(row)}
}
async function requestCleanup(id){verify();if(!uploadEndpoint)throw new Error('Cleanup endpoint not configured.');const endpoint=new URL('/cleanup',uploadEndpoint);if(endpoint.protocol!=='https:')throw new Error('Cleanup requires HTTPS.');const token=await auth.currentUser.getIdToken();const res=await fetch(endpoint,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({id}),signal:AbortSignal.timeout(120000)});const data=await res.json();if(!res.ok||!['deleted','retained'].includes(data.result))throw new Error(data.error||'Image cleanup not confirmed.');return data.message;}
function removeRecord(kind,r){
  if(busy||editor.open)return;const id=managedImageId(r.imageUrl);
  if(!confirm(id?`Delete “${r.title}” and permanently remove its hosted image if unused? Images shared with other records will be retained.`:`Delete “${r.title}”? Original repository and external image files will not be removed.`))return;
  task(async()=>{verify();const ref=doc(db,kind,r.id);await runTransaction(db,async tx=>{const fresh=await tx.get(ref);if(!fresh.exists()||fresh.data().imageUrl!==r.imageUrl)throw new Error('Record changed. Refresh before deleting.');if(id)tx.set(cleanupRef(id),cleanupJob(r.imageUrl,'Deleted '+kind+' record'));tx.delete(ref);});
    let msg='Record deleted. Original or external image preserved.',failed=false;
    if(id){try{msg='Record deleted. '+await requestCleanup(id)}catch(e){failed=true;msg='Record deleted. Image deletion not confirmed; retry in Image cleanup recovery. '+e.message;}}
    await refresh();await refreshCleanup();notice(msg,failed);
  });
}
async function saveWithCleanup(kind,id,data){
  const ref=id?doc(db,kind,id):doc(collection(db,kind));const before=id?records[kind].find(x=>x.id===id):null;
  const previous=before?.imageUrl, oldId=managedImageId(previous), newId=managedImageId(data.imageUrl);
  const queue=oldId&&oldId!==newId;
  await runTransaction(db,async tx=>{if(id){const fresh=await tx.get(ref);if(!fresh.exists()||fresh.data().imageUrl!==previous)throw new Error('Record changed. Refresh before saving.');}if(id)tx.update(ref,data);else tx.set(ref,{...data,createdAt:serverTimestamp()});if(newId)tx.delete(cleanupRef(newId));if(queue)tx.set(cleanupRef(oldId),cleanupJob(previous,'Replaced image'));});
  return queue?{id:oldId,url:previous}:null;
}
$('refreshCleanup').onclick=()=>task(async()=>{await refreshCleanup();notice('Cleanup list refreshed.')});
$('queueOldImage').onclick=()=>task(async()=>{verify();const url=$('oldImageUrl').value.trim(),id=managedImageId(url);if(!id)throw new Error('Use the original Eya Arts Cloudinary delivery URL.');await setDoc(cleanupRef(id),cleanupJob(url,'Manually queued image'));$('oldImageUrl').value='';await refreshCleanup();notice('Image queued for review; nothing deleted.');});
