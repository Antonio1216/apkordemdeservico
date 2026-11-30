/* Financeiro local independente das ordens de serviço. */
(() => {
 'use strict';
 const el=(tag,text)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;return x};
 const money=n=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(n/100);
 const cents=value=>{const n=Number(value);if(!Number.isFinite(n)||n<=0||Math.round(n*100)!==n*100&&Math.abs(Math.round(n*100)-n*100)>1e-7)throw Error('Informe valor positivo com até duas casas decimais.');return Math.round(n*100)};
 const validCnpj=value=>{const d=String(value||'').replace(/\D/g,'');if(d.length!==14||/^(\d)\1+$/.test(d))return false;const digit=s=>{let sum=0,w=2;for(let i=s.length-1;i>=0;i--){sum+=Number(s[i])*w;w=w===9?2:w+1}return sum%11<2?0:11-sum%11};return digit(d.slice(0,12))===Number(d[12])&&digit(d.slice(0,13))===Number(d[13])};
 const safeDate=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&!Number.isNaN(Date.parse(d+'T12:00:00'));
 const api=()=>globalThis.ACRLocalModules;
 async function read(){const w=await api().read('workspace');return {w,items:Array.isArray(w.finance)?w.finance:[]}}
 async function write(change){for(let attempt=0;attempt<3;attempt++){const {w,items}=await read();const next=change(items);try{await api().save('workspace',{...w,finance:next},w.revision);return}catch(e){if(e.status!==409||attempt===2)throw e}}}

 const escapeHtml=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const localStamp=iso=>new Date(iso).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'medium'});
 function locationNow(){return new Promise(resolve=>{
  if(!navigator.geolocation){resolve(null);return}
  navigator.geolocation.getCurrentPosition(p=>resolve({latitude:p.coords.latitude,longitude:p.coords.longitude,accuracy:p.coords.accuracy}),()=>resolve(null),{enableHighAccuracy:true,timeout:12000,maximumAge:0});
 })}
 function receiptHtml(record){
  const r=record.receipt,where=r.location
   ?r.location.latitude.toFixed(6)+', '+r.location.longitude.toFixed(6)+' (precisão aproximada: '+Math.round(r.location.accuracy)+' m)'
   :'Localização indisponível ou não autorizada';
  const row=(label,value)=>'<p><strong>'+label+':</strong> '+escapeHtml(value)+'</p>';
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Comprovante de recebimento</title><style>body{font:16px system-ui,Arial;max-width:720px;margin:36px auto;padding:24px;color:#18334b}h1{color:#145d9d;border-bottom:3px solid #145d9d;padding-bottom:12px}p{line-height:1.5}small{color:#526b80}@media print{body{margin:0;padding:12mm}}</style></head><body><h1>ACR OS Pro — Comprovante de recebimento</h1>'
  +row('Identificador',record.id)+row('Descrição',record.description)+row('Categoria',record.category||'Não informada')
  +row('Valor recebido',money(record.cents))+row('Data do lançamento',record.date.split('-').reverse().join('/'))
  +row('Data e hora do comprovante',localStamp(r.createdAt))+row('Localização (GPS)',where)
  +'<p><strong>Situação:</strong> Recebido</p><small>Comprovante gerado pelo aplicativo a partir de lançamento registrado localmente. Data e hora dependem do relógio do dispositivo; coordenadas dependem da permissão de localização. Não equivale a comprovante bancário ou fiscal.</small></body></html>';
 }


 function pixPayload(record){
  const ascii=(s,max)=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9 .-]/g,'').trim().slice(0,max);
  const tlv=(id,v)=>{if(v.length>99)throw Error('Campo PIX muito longo');return id+String(v.length).padStart(2,'0')+v};
  const key=record.pixKey.replace(/\D/g,'');
  const name=ascii(record.beneficiary,25),city=ascii(record.pixCity,15);
  if(!validCnpj(key)||!name||!city)throw Error('Informe CNPJ, beneficiário e cidade válidos.');
  const txid=String(record.id).replace(/[^a-zA-Z0-9]/g,'').slice(0,25)||'***';
  const body=tlv('00','01')+tlv('26',tlv('00','br.gov.bcb.pix')+tlv('01',key))+tlv('52','0000')+tlv('53','986')+tlv('54',(record.cents/100).toFixed(2))+tlv('58','BR')+tlv('59',name)+tlv('60',city)+tlv('62',tlv('05',txid))+'6304';
  let crc=65535;for(const ch of body){crc^=ch.charCodeAt(0)<<8;for(let i=0;i<8;i++)crc=((crc&32768)?(crc<<1)^4129:crc<<1)&65535}
  return body+crc.toString(16).toUpperCase().padStart(4,'0');
 }

 let pdfLogo=null;
 async function loadPdfLogo(){
  const img=[...document.images].find(i=>/acr.*logo|logo.*acr/i.test(i.src+' '+i.alt))||[...document.images].find(i=>/logo/i.test(i.src+' '+i.alt));
  if(!img)return;
  try{const u=new URL(img.src,location.href);if(u.protocol!=='data:'&&u.origin!==location.origin)return;await img.decode();if(!img.naturalWidth)return;const cv=document.createElement('canvas');cv.width=320;cv.height=Math.max(1,Math.round(320*img.naturalHeight/img.naturalWidth));const ctx=cv.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,cv.width,cv.height);ctx.drawImage(img,0,0,cv.width,cv.height);pdfLogo={w:cv.width,h:cv.height,hex:Array.from(atob(cv.toDataURL('image/jpeg',0.9).split(',')[1]),x=>x.charCodeAt(0).toString(16).padStart(2,'0')).join('')+'>'};}catch(e){console.warn('Logo PDF indisponível',e)}
 }
 function pdfDocument(title,lines){
  const clean=s=>String(s??'').replace(/[^\x20-\x7e\u00a0-\u00ff]/g,'-');
  const esc=s=>clean(s).replace(/([\\()])/g,'\\$1');
  const rows=lines.flatMap(line=>{const words=clean(line).split(/\s+/),out=[];let row='';for(const w of words){if((row+' '+w).length>76&&row){out.push(row);row=''}while(w.length>76){break}row+=(row?' ':'')+w}if(row)out.push(row);return out.flatMap(x=>x.match(/.{1,76}/g)||[''])});
  const payload=lines.find(s=>s.startsWith('PIX Copia e Cola: '))?.slice('PIX Copia e Cola: '.length); const qr=payload?globalThis.qrcode(0,'M'):null;if(qr){qr.addData(payload);qr.make()}
  const pages=[];for(let i=0;i<Math.max(1,rows.length);i+=30)pages.push(rows.slice(i,i+30));
  if(qr){pages.splice(0,pages.length,[]);}
  const objects=['<< /Type /Catalog /Pages 2 0 R >>','', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'];
  const logo=qr?pdfLogo:null;const logoId=logo?objects.push('<< /Type /XObject /Subtype /Image /Width '+logo.w+' /Height '+logo.h+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter [/ASCIIHexDecode /DCTDecode] /Length '+logo.hex.length+' >>\nstream\n'+logo.hex+'\nendstream'):0;
  const kids=[];
  for(const page of pages){
   const n=objects.length+1;kids.push(n+' 0 R');
   let stream='0.05 0.24 0.42 rg 0 735 595 107 re f\n1 1 1 rg BT /F1 23 Tf 42 793 Td (ACR Suporte em T.I.) Tj ET\nBT /F1 16 Tf 42 760 Td ('+esc(title)+') Tj ET\n0.1 0.2 0.3 rg\n'+page.map((s,i)=>'BT /F1 12 Tf 42 '+(705-i*20)+' Td ('+esc(s)+') Tj ET').join('\n')+'\n';
   if(qr){
    if(logo){const h=Math.min(70,110*logo.h/logo.w),w=h*logo.w/logo.h;stream+='q '+w+' 0 0 '+h+' '+(545-w)+' '+(788-h/2)+' cm /Logo Do Q\n';}
    const t=(s,x,y,size=12)=>'BT /F1 '+size+' Tf '+x+' '+y+' Td ('+esc(s)+') Tj ET\n';
    const field=p=>lines.find(s=>s.startsWith(p))||'';
    stream+='0.96 0.97 0.99 rg 42 610 511 100 re f\n0.08 0.23 0.39 rg\n'+t('VALOR DA COBRANÇA',60,682,12)+t(field('Valor: ').slice(7),60,644,30)+t(field('Vencimento: '),310,644,13);
    let y=588;for(const prefix of ['Beneficiário: ','Cliente: ','Descrição: ']){const v=field(prefix);for(const row of v.match(/.{1,76}/g)||[]){stream+=t(row,42,y);y-=17;}if(y<510)break;}
    const n=qr.getModuleCount(),u=220/(n+8),x=187.5+4*u,qy=245+4*u;
    stream+='0 0 0 rg\n'+t('Escaneie para pagar com PIX',183,480,15);
    for(let r=0;r<n;r++)for(let col=0;col<n;col++)if(qr.isDark(r,col))stream+=(x+col*u).toFixed(4)+' '+(qy+(n-1-r)*u).toFixed(4)+' '+u.toFixed(4)+' '+u.toFixed(4)+' re f\n';
    stream+=t(field('Chave PIX: '),175,225,13)+t('PIX Copia e Cola',42,195,12);
    let py=178;for(const row of payload.match(/.{1,88}/g)||[]){stream+=t(row,42,py,9);py-=13;}
    stream+='0.95 0.48 0.12 rg 42 78 511 3 re f\n0.08 0.23 0.39 rg\n'+t('Aguardando pagamento',42,58,12)+t('Este documento não comprova pagamento.',42,40,10);
   }
   objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> '+(logo?' /XObject << /Logo '+logoId+' 0 R >>':'')+' >> /Contents '+(n+1)+' 0 R >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream');
  }
  objects[1]='<< /Type /Pages /Count '+kids.length+' /Kids ['+kids.join(' ')+'] >>';
  let pdf='%PDF-1.4\n',offsets=[0];objects.forEach((o,i)=>{offsets.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+o+'\nendobj\n'});const xref=pdf.length;pdf+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
  return new Uint8Array(Array.from(pdf,ch=>ch.charCodeAt(0)&255));
 }
 function pdfButton(title,lines,filename){
  const button=el('button','Salvar / compartilhar PDF');button.type='button';
  button.onclick=async()=>{try{
   pdfLogo=null;await loadPdfLogo();
   const bytes=pdfDocument(title,lines),file=new File([bytes],filename,{type:'application/pdf'});
   if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title});return}
   const url=URL.createObjectURL(file),a=el('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
   alert('Solicitado download do PDF. Confira a pasta Downloads; se não aparecer, o Android precisa de integração nativa.');
  }catch(e){if(e.name!=='AbortError')alert('Não foi possível exportar: '+e.message)}};
  return button;
 }

 function downloadReceipt(record){
  // Show receipt inside the current WebView; blob downloads and new windows
  // are often blocked by Android app containers.
  const host=document.getElementById('acr-local-finance');
  if(!host)throw Error('Tela financeira indisponível.');
  host.querySelector('[data-acr-receipt-preview]')?.remove();
  const panel=el('section');panel.dataset.acrReceiptPreview='true';
  panel.style.cssText='margin:16px 0;padding:12px;border:1px solid #b7c7d4;border-radius:8px;background:white';
  const heading=el('h4','Comprovante de recebimento');
  const note=el('p','Pré-visualização no aplicativo. Para obter PDF, use Imprimir e escolha Salvar como PDF, se disponível.');
  const frame=el('iframe');
  frame.title='Visualização do comprovante';
  frame.style.cssText='display:block;width:100%;height:520px;border:1px solid #ccd6df;background:white';
  frame.srcdoc=receiptHtml(record);
  const close=el('button','Fechar comprovante');close.type='button';close.onclick=()=>panel.remove();
  panel.append(heading,note,frame,pdfButton('Recibo de recebimento',['Identificador: '+record.id,'Cliente: '+(record.customer||'Não informado'),'Descrição: '+record.description,'Valor recebido: '+money(record.cents),'Data e hora: '+localStamp(record.receipt.createdAt),'GPS: '+(record.receipt.location?record.receipt.location.latitude+', '+record.receipt.location.longitude:'Indisponível'),'Responsável: '+(record.responsible||'Não informado'),'Assinatura: __________________________________','Situação: Recebido','Registro local; não equivale a comprovante bancário.'],'recibo-'+record.id+'.pdf'),close);host.append(panel);
  panel.scrollIntoView({behavior:'smooth',block:'start'});
 }
 function mount(parent){
  if(document.getElementById('acr-local-finance'))return;
  const section=el('section');section.id='acr-local-finance';section.append(el('h3','Financeiro independente'));
  section.append(el('p','Receitas e despesas locais, sem vínculo com ordens de serviço.'));
  const history=el('section');history.append(el('h4','Histórico de recebimentos'));const historyList=el('ul');history.append(historyList);
  const summary=el('p'),form=el('form'),fields={};
  const definitions=[['date','Data','date'],['type','Tipo','select'],['description','Descrição','text'],['category','Categoria','text'],['amount','Valor (R$)','number'],['status','Situação','select'],['pixKey','Chave PIX (CNPJ)','text'],['pixCity','Cidade do beneficiário','text'],['beneficiary','Beneficiário','text'],['customer','Cliente / pagador','text'],['responsible','Responsável pelo recibo','text'],['dueDate','Vencimento','date']];
  for(const [name,label,type] of definitions){
   const wrap=el('label',label),input=el(type==='select'?'select':'input');input.name=name;
   if(type!=='select')input.type=type;
   if(name==='date')input.value=new Date().toISOString().slice(0,10);
   if(name==='amount'){input.min='0.01';input.step='0.01'}
   if(name==='description'||name==='amount'||name==='date')input.required=true;
   if(name==='type')for(const [v,t] of [['receita','Receita'],['despesa','Despesa']]){const o=el('option',t);o.value=v;input.append(o)}
   if(name==='status')for(const [v,t] of [['pendente','Pendente'],['pago','Pago/recebido']]){const o=el('option',t);o.value=v;input.append(o)}
   input.style.cssText='display:block;width:100%;box-sizing:border-box;margin:5px 0 12px';
   wrap.style.display='block';wrap.append(input);form.append(wrap);fields[name]=input;
  }
  const save=el('button','Salvar lançamento'),cancel=el('button','Cancelar edição'),message=el('p'),list=el('ul'),refresh=el('button','Atualizar'),exportCsv=el('button','Exportar CSV');
  save.type='submit';cancel.type='button';cancel.hidden=true;refresh.type='button';exportCsv.type='button';
  message.setAttribute('role','status');message.setAttribute('aria-live','polite');
  form.append(save,cancel);section.append(summary,form,refresh,exportCsv,message,list,history);parent.append(section);
  let editing=null;
  function reset(){editing=null;form.reset();fields.date.value=new Date().toISOString().slice(0,10);save.textContent='Salvar lançamento';cancel.hidden=true}
  cancel.addEventListener('click',reset);
  async function reload(){
   const {items}=await read();list.replaceChildren();historyList.replaceChildren();
   for(const x of items.filter(x=>x.type==='receita'&&x.status==='pago').sort((a,b)=>(b.payment?.confirmedAt||b.date).localeCompare(a.payment?.confirmedAt||a.date))){const item=el('li');item.append(el('strong',money(x.cents)+' — '+(x.customer||x.description)),el('p','Data: '+(x.payment?.confirmedAt?localStamp(x.payment.confirmedAt):x.date+' (hora não registrada)')),el('p','Confirmação: '+(x.payment?.source==='c6-api'?'C6 Bank':'Manual')+' | Transação: '+(x.payment?.transactionId||'Não informada')));historyList.append(item)}
   if(!historyList.children.length)historyList.append(el('li','Nenhum recebimento registrado.'));
   const paid=items.filter(x=>x.status==='pago'),income=paid.filter(x=>x.type==='receita').reduce((s,x)=>s+x.cents,0),expense=paid.filter(x=>x.type==='despesa').reduce((s,x)=>s+x.cents,0);
   summary.textContent='Recebido: '+money(income)+' | Pago: '+money(expense)+' | Saldo realizado: '+money(income-expense)+' | Pendentes: '+items.filter(x=>x.status==='pendente').length;
   for(const record of [...items].sort((a,b)=>b.date.localeCompare(a.date))){
    const li=el('li',record.date.split('-').reverse().join('/')+' • '+record.type+' • '+record.description+' • '+money(record.cents)+' • '+record.status+' ');
    const edit=el('button','Editar'),remove=el('button','Excluir');edit.type=remove.type='button';
    edit.onclick=()=>{editing=record.id;for(const k of ['date','type','description','category','status','pixKey','pixCity','beneficiary','dueDate','customer','responsible'])fields[k].value=record[k]||'';fields.amount.value=(record.cents/100).toFixed(2);save.textContent='Atualizar lançamento';cancel.hidden=false;fields.description.focus()};
    remove.onclick=async()=>{if(!confirm('Excluir este lançamento?'))return;try{await write(a=>a.filter(x=>x.id!==record.id));await reload()}catch(e){message.textContent=e.message}};
    li.append(edit,remove);
    if(record.type==='receita'&&record.status==='pendente'){
     const bank=el('p','C6 Bank: integração pendente de autorização. PIX local disponível; pagamento sujeito à conferência manual.');bank.style.cssText='font-size:13px;color:#526b80';li.append(bank);
     const charge=el('button','Gerar cobrança PIX');charge.type='button';
     charge.onclick=()=>{try{
      li.querySelector('[data-pix-feedback]')?.remove();const feedback=el('p','Preparando cobrança PIX…');feedback.dataset.pixFeedback='true';feedback.setAttribute('role','status');li.append(feedback);
      const missing=[];if(!validCnpj(record.pixKey))missing.push('CNPJ válido (14 dígitos)');if(!record.beneficiary?.trim())missing.push('Beneficiário');if(!record.pixCity?.trim())missing.push('Cidade do beneficiário');if(!safeDate(record.dueDate||''))missing.push('Vencimento');if(missing.length){feedback.textContent='Preencha: '+missing.join(', ');alert('Para gerar a cobrança, preencha: '+missing.join(', '));edit.click();form.scrollIntoView({block:'start'});return;}
      const payload=pixPayload(record);
      section.querySelector('[data-pix-preview]')?.remove();
      const panel=el('section');panel.dataset.pixPreview='true';
      const body=['ACR OS Pro — Cobrança PIX','Beneficiário: '+record.beneficiary,'Cliente: '+(record.customer||'Não informado'),'Descrição: '+record.description,'Valor: '+money(record.cents),'Vencimento: '+record.dueDate.split('-').reverse().join('/'),'Chave PIX: '+record.pixKey,'PIX Copia e Cola: '+payload].join('\n');
      const area=el('textarea');area.value=body;area.readOnly=true;area.rows=8;area.style.width='100%';
      const share=el('button','Compartilhar cobrança');share.type='button';share.onclick=async()=>{try{if(navigator.share)await navigator.share({text:body});else if(navigator.clipboard)await navigator.clipboard.writeText(body);else{area.select();message.textContent='Selecione e copie o texto da cobrança.'}}catch(e){message.textContent='Copie o texto da cobrança manualmente.'}};
      const close=el('button','Fechar');close.type='button';close.onclick=()=>panel.remove();
      panel.append(el('h4','Cobrança PIX'),area,share,pdfButton('Cobrança para pagamento PIX',[...body.split('\n').slice(1),'Situação: Aguardando pagamento','Este documento não comprova pagamento.'],'cobranca-'+record.id+'.pdf'),close);li.append(panel);feedback.textContent='Cobrança gerada. Toque em Salvar / compartilhar PDF.';panel.scrollIntoView({block:'nearest'});
     }catch(e){const error=el('p','Erro ao gerar cobrança: '+e.message);error.setAttribute('role','alert');li.append(error);alert(error.textContent);}};li.append(charge);
    }
    if(record.type==='receita'&&record.status==='pago'){
     const receipt=el('button',record.receipt?'Baixar comprovante':'Gerar comprovante');receipt.type='button';
     receipt.onclick=async()=>{receipt.disabled=true;message.textContent='Preparando comprovante e consultando GPS…';try{
      let saved=record;
      if(!record.receipt){
       const createdAt=new Date().toISOString(),location=await locationNow();
       await write(items=>items.map(x=>x.id===record.id&&x.type==='receita'&&x.status==='pago'?{...x,receipt:x.receipt||{createdAt,location}}:x));
       const fresh=await read();saved=fresh.items.find(x=>x.id===record.id);
      }
      if(!saved?.receipt)throw Error('Recebimento não disponível para comprovante.');
      downloadReceipt(saved);await reload();
     }catch(e){message.textContent=e.message||'Falha ao gerar comprovante.'}finally{receipt.disabled=false}};
     li.append(receipt);
    }
    list.append(li);
   }
   message.textContent=items.length+' lançamento(s) registrado(s).';
  }
  form.onsubmit=async event=>{event.preventDefault();save.disabled=true;try{
   const record={id:editing||crypto.randomUUID(),date:fields.date.value,type:fields.type.value,description:fields.description.value.trim(),category:fields.category.value.trim(),cents:cents(fields.amount.value),status:fields.status.value,pixKey:fields.pixKey.value.trim(),pixCity:fields.pixCity.value.trim(),beneficiary:fields.beneficiary.value.trim(),dueDate:fields.dueDate.value,customer:fields.customer.value.trim(),responsible:fields.responsible.value.trim()};
   if(record.type==='receita')record.paymentProvider='pix-local';
   if(editing){const old=(await read()).items.find(x=>x.id===editing);if(old?.receipt&&old.type==='receita'&&old.status==='pago'&&record.type==='receita'&&record.status==='pago')record.receipt=old.receipt;}
   if(record.type==='receita'&&record.status==='pago'){const previous=editing?(await read()).items.find(x=>x.id===editing):null;record.payment=previous?.status==='pago'?previous.payment||{source:'manual',confirmedAt:null,transactionId:null}:{source:'manual',confirmedAt:new Date().toISOString(),transactionId:null};}
   if(!safeDate(record.date)||!record.description)throw Error('Preencha data e descrição válidas.');
   await write(items=>editing?items.map(x=>x.id===editing?record:x):[...items,record]);reset();await reload();
  }catch(e){message.textContent=e.message||'Falha ao salvar.'}finally{save.disabled=false}};
  refresh.onclick=()=>reload().catch(e=>{message.textContent=e.message});
  exportCsv.onclick=async()=>{try{const {items}=await read();const quote=s=>'"'+String(s??'').replaceAll('"','""')+'"';const rows=[['Data','Tipo','Descrição','Categoria','Valor (R$)','Situação'],...items.map(x=>[x.date,x.type,x.description,x.category,(x.cents/100).toFixed(2).replace('.',','),x.status])];const csv='\uFEFF'+rows.map(row=>row.map(quote).join(';')).join('\r\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=el('a');a.href=url;a.download='financeiro-acr-local.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}catch(e){message.textContent=e.message}};
  reload().catch(e=>{message.textContent=e.message});
 }
 function unmount(){document.getElementById('acr-local-finance')?.remove()}
 Object.defineProperty(globalThis,'ACRLocalFinanceUI',{value:Object.freeze({mount,unmount}),configurable:false,writable:false});
})();