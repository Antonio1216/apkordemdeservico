/* Formulário independente de OS local; não interfere no formulário legado. */
(() => {
 'use strict';
 const make=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;return e};
 function mount(container) {
  if(container.querySelector('#acr-local-orders'))return;
  const section=make('section');section.id='acr-local-orders';
  section.style.cssText='margin-top:18px;padding-top:12px;border-top:1px solid #b7c6d8';
  section.append(make('h3','Ordens de serviço locais'));
  section.append(make('p','Cadastro experimental separado das ordens do aplicativo antigo.'));
  const form=make('form'),fields={};
  for(const [key,label] of [['title','Título'],['client','Cliente'],['description','Descrição']]){
   const wrap=make('label',label),input=make(key==='description'?'textarea':'input');
   input.name=key;input.required=key!=='description';input.style.cssText='display:block;width:100%;box-sizing:border-box;padding:8px;margin:5px 0 12px';
   wrap.style.display='block';wrap.append(input);form.append(wrap);fields[key]=input;
  }
  const statusLabel=make('label','Status'),status=make('select');
  for(const [value,label] of [['aberta','Aberta'],['em_andamento','Em andamento'],['concluida','Concluída']]){
   const option=make('option',label);option.value=value;status.append(option);
  }
  statusLabel.append(status);form.append(statusLabel);
  const submit=make('button','Salvar OS local');submit.type='submit';form.append(submit);
  const cancel=make('button','Cancelar edição');cancel.type='button';cancel.hidden=true;form.append(cancel);
  const refresh=make('button','Atualizar lista');refresh.type='button';
  const message=make('p');message.setAttribute('role','status');message.setAttribute('aria-live','polite');
  const list=make('ul');let editing=null;

  // Evidências vinculadas à OS: no máximo quatro imagens, cada uma com GPS e horário.
  const evidence=make('section');evidence.hidden=true;
  evidence.append(make('h4','Fotos da OS (até 4)'));
  const photoInput=make('input');photoInput.type='file';photoInput.accept='image/*';photoInput.setAttribute('aria-label','Adicionar foto da OS');
  const cameraInput=make('input');cameraInput.type='file';cameraInput.accept='image/*';cameraInput.setAttribute('capture','environment');cameraInput.hidden=true;
  const cameraButton=make('button','Tirar foto com câmera');cameraButton.type='button';cameraButton.addEventListener('click',()=>cameraInput.click());
  const galleryButton=make('button','Escolher da galeria');galleryButton.type='button';galleryButton.addEventListener('click',()=>photoInput.click());
  photoInput.hidden=true;
  const photoMessage=make('p');photoMessage.setAttribute('role','status');
  const gallery=make('div');evidence.append(cameraButton,galleryButton,cameraInput,photoInput,photoMessage,gallery);
  const dbOpen=()=>new Promise((resolve,reject)=>{const req=indexedDB.open('acr-os-evidencias',1);req.onupgradeneeded=()=>req.result.createObjectStore('fotos',{keyPath:'id'});req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});
  async function photos(){const db=await dbOpen();return new Promise((resolve,reject)=>{const tx=db.transaction('fotos','readonly');const req=tx.objectStore('fotos').getAll();req.onsuccess=()=>{db.close();resolve(req.result.filter(p=>p.os===editing))};req.onerror=()=>{db.close();reject(req.error)}})}
  async function storePhoto(record,remove=false){const db=await dbOpen();return new Promise((resolve,reject)=>{const tx=db.transaction('fotos','readwrite');tx.objectStore('fotos')[remove?'delete':'put'](remove?record.id:record);tx.oncomplete=()=>{db.close();resolve()};tx.onerror=()=>{db.close();reject(tx.error)}})}
  let gpsError='';
  async function position(){
   gpsError='';
   if(!navigator.geolocation){gpsError='Localização não suportada pelo aplicativo';return null}
   const attempt=high=>new Promise(resolve=>navigator.geolocation.getCurrentPosition(p=>resolve({latitude:p.coords.latitude,longitude:p.coords.longitude,accuracy:p.coords.accuracy,capturedAt:new Date(p.timestamp).toISOString()}),e=>resolve({error:e.code}),{enableHighAccuracy:high,timeout:high?25000:15000,maximumAge:0}));
   let p=await attempt(true);
   if(p.error&&p.error!==1)p=await attempt(false);
   if(p.error){gpsError=p.error===1?'Permissão de localização negada':p.error===3?'Tempo de espera do GPS excedido':'Localização indisponível; verifique o GPS';return null}
   return p;
  }
  function resize(file){return new Promise((resolve,reject)=>{const url=URL.createObjectURL(file),img=new Image();img.onload=()=>{const canvas=document.createElement('canvas'),scale=Math.min(1,1200/Math.max(img.width,img.height));canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);URL.revokeObjectURL(url);resolve(canvas.toDataURL('image/jpeg',0.7))};img.onerror=()=>{URL.revokeObjectURL(url);reject(Error('Foto inválida'))};img.src=url})}
  async function showPhotos(){gallery.replaceChildren();if(!editing)return;const items=await photos();photoInput.disabled=items.length>=4;cameraInput.disabled=items.length>=4;cameraButton.disabled=items.length>=4;galleryButton.disabled=items.length>=4;photoMessage.textContent=items.length+'/4 fotos';for(const p of items){const wrap=make('div'),img=make('img');img.src=p.image;img.alt='Foto da ordem de serviço';img.style.cssText='max-width:160px;display:block';const gps=p.gps?p.gps.latitude.toFixed(6)+', '+p.gps.longitude.toFixed(6):(p.gpsError||'GPS indisponível');const details=make('p',new Date(p.date).toLocaleString('pt-BR')+' | '+gps);const del=make('button','Excluir foto');del.type='button';del.onclick=async()=>{await storePhoto(p,true);await showPhotos()};wrap.append(img,details,del);gallery.append(wrap)}}
  async function addSelectedPhoto(input){const file=input.files?.[0];input.value='';if(!file||!editing)return;try{if(!file.type.startsWith('image/'))throw Error('Arquivo não é uma imagem');if((await photos()).length>=4)throw Error('Limite de 4 fotos');photoMessage.textContent='Salvando foto...';const image=await resize(file),gps=await position();await storePhoto({id:crypto.randomUUID(),os:editing,image,gps,gpsError,date:new Date().toISOString()});await showPhotos()}catch(error){photoMessage.textContent=error.message||'Falha ao salvar foto'}}
  photoInput.addEventListener('change',()=>addSelectedPhoto(photoInput));
  cameraInput.addEventListener('change',()=>addSelectedPhoto(cameraInput));
  const sig=make('section');sig.hidden=true;sig.append(make('h4','Assinatura do responsável'));
  const signer=make('input');signer.placeholder='Nome do responsável';signer.setAttribute('aria-label','Nome do responsável');
  const city=make('input');city.placeholder='Cidade / UF (informar se necessário)';city.setAttribute('aria-label','Cidade e estado');
  const pad=make('canvas');pad.width=640;pad.height=220;pad.style.cssText='display:block;width:100%;max-width:640px;background:white;border:1px solid #8795a5;touch-action:none';
  const ctx=pad.getContext('2d');ctx.strokeStyle='#172b45';ctx.lineWidth=3;ctx.lineCap='round';
  let drawing=false,ink=false;
  function point(e){const r=pad.getBoundingClientRect();return [(e.clientX-r.left)*pad.width/r.width,(e.clientY-r.top)*pad.height/r.height]}
  pad.onpointerdown=e=>{if(drawing)return;pad.setPointerCapture(e.pointerId);drawing=true;ctx.beginPath();ctx.moveTo(...point(e))};
  pad.onpointermove=e=>{if(!drawing)return;ctx.lineTo(...point(e));ctx.stroke();ink=true};
  pad.onpointerup=pad.onpointercancel=()=>{drawing=false};
  const clear=make('button','Limpar assinatura'),save=make('button','Salvar assinatura'),sigStatus=make('p'),saved=make('div');
  clear.type=save.type='button';sigStatus.setAttribute('role','status');
  function clearPad(){ctx.clearRect(0,0,pad.width,pad.height);ink=false;drawing=false}
  clear.onclick=clearPad;
  const sigDb=()=>new Promise((resolve,reject)=>{const req=indexedDB.open('acr-os-assinaturas',1);req.onupgradeneeded=()=>req.result.createObjectStore('assinaturas',{keyPath:'os'});req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});
  async function signatureRecord(id,record){const db=await sigDb();return new Promise((resolve,reject)=>{const tx=db.transaction('assinaturas',record?'readwrite':'readonly');const store=tx.objectStore('assinaturas');const req=record?store.put(record):store.get(id);tx.oncomplete=()=>{db.close();resolve(req.result)};tx.onabort=tx.onerror=()=>{db.close();reject(tx.error||Error('Falha no armazenamento'))}})}
  async function showSignature(id){const record=await signatureRecord(id);if(editing!==id)return;saved.replaceChildren();if(!record)return;const img=make('img');img.src=record.image;img.alt='Assinatura salva';img.style.maxWidth='100%';saved.append(img,make('p',record.name+' | '+new Date(record.date).toLocaleString('pt-BR')+' | '+(record.city||'Cidade não identificada')),make('p',record.gps?record.gps.latitude.toFixed(6)+', '+record.gps.longitude.toFixed(6)+' | Precisão: '+Math.round(record.gps.accuracy)+' m':record.gpsError));}
  async function resolveCity(gps){
   if(!gps)return '';
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
   try{
    const url=new URL('https://api.bigdatacloud.net/data/reverse-geocode-client');
    url.search=new URLSearchParams({latitude:String(gps.latitude),longitude:String(gps.longitude),localityLanguage:'pt'});
    const response=await fetch(url,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'});
    if(!response.ok)return '';
    const data=await response.json();
    const town=data.city||data.locality||'';
    return town?[town,data.principalSubdivision].filter(Boolean).join(' - '):'';
   }catch{return ''}finally{clearTimeout(timer)}
  }
  const lookupConsent=make('input');lookupConsent.type='checkbox';
  const lookupLabel=make('label','Consultar cidade automaticamente pela internet (envia coordenadas ao serviço de localização)');lookupLabel.prepend(lookupConsent);
  save.onclick=async()=>{const id=editing,name=signer.value.trim(),cityValue=city.value.trim();if(!id||!name||!ink){sigStatus.textContent='Informe o nome e desenhe a assinatura.';return}const image=pad.toDataURL('image/png'),date=new Date().toISOString();save.disabled=true;sigStatus.textContent='Obtendo localização...';try{const gps=await position(),locationError=gpsError;const resolvedCity=cityValue||(lookupConsent.checked?await resolveCity(gps):'');if(editing!==id||!globalThis.ACRLocalSession?.hasPermission('ordens'))throw Error('Operação cancelada');await signatureRecord(id,{os:id,name,city:resolvedCity,image,date,gps,gpsError:locationError});clearPad();await showSignature(id);sigStatus.textContent=resolvedCity?'Assinatura salva.':'Assinatura salva; cidade não identificada.'}catch(e){sigStatus.textContent=e.message||'Falha ao salvar assinatura'}finally{save.disabled=false}};
  sig.append(signer,city,lookupLabel,pad,clear,save,sigStatus,saved);
  section.append(form,evidence,sig,refresh,message,list);container.append(section);
  const api=globalThis.ACRLocalOrders;
  const values=()=>({title:fields.title.value,client:fields.client.value,description:fields.description.value,status:status.value});
  function reset(){editing=null;form.reset();submit.textContent='Salvar OS local';cancel.hidden=true;evidence.hidden=true;sig.hidden=true;clearPad();saved.replaceChildren();signer.value=city.value=sigStatus.textContent=''}
  cancel.addEventListener('click',reset);
  async function reload(){
   const records=await api.list();list.replaceChildren();
   for(const record of records){
    const item=make('li',record.title+' — '+record.client+' — '+record.status+' ');
    const edit=make('button','Editar');edit.type='button';
    edit.addEventListener('click',()=>{
     editing=record.id;for(const key of ['title','client','description'])fields[key].value=record[key]||'';
     status.value=record.status;submit.textContent='Atualizar OS local';cancel.hidden=false;evidence.hidden=false;sig.hidden=false;clearPad();saved.replaceChildren();signer.value=city.value=sigStatus.textContent='';showSignature(record.id).catch(e=>{sigStatus.textContent=e.message});showPhotos().catch(e=>{photoMessage.textContent=e.message});fields.title.focus();
    });
    item.append(edit);list.append(item);
   }
   message.textContent=records.length+' ordem(ns) local(is).';
  }
  form.addEventListener('submit',async event=>{
   event.preventDefault();submit.disabled=true;
   try{
    if(editing)await api.update(editing,values());else await api.create(values());
    reset();await reload();
   }catch(error){message.textContent=error?.message||'Falha ao salvar OS.'}
   finally{submit.disabled=false}
  });
  refresh.addEventListener('click',()=>reload().catch(error=>{message.textContent=error?.message||'Falha na consulta'}));
  reload().catch(error=>{message.textContent=error?.message||'Falha na consulta'});
 }
 function unmount(){document.getElementById('acr-local-orders')?.remove()}
 Object.defineProperty(globalThis,'ACRLocalOrdersUI',{value:Object.freeze({mount,unmount}),writable:false,configurable:false});
})();
