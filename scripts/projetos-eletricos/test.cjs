'use strict';
const assert=require('node:assert/strict'), vm=require('node:vm'), fs=require('node:fs'), crypto=require('node:crypto');
const path='ospro-eletrica-software/app/src/main/assets/';
class E {
  constructor(tag){this.tag=tag;this.children=[];this.style={};this.value='';this.textContent=''}
  append(...nodes){for(const n of nodes){n.parent=this;this.children.push(n)}}
  replaceChildren(...nodes){this.children=[];this.append(...nodes)}
  remove(){this.parent.children=this.parent.children.filter(n=>n!==this)}
  setAttribute(){}
  getContext(){return new Proxy({}, {get:(o,k)=>o[k]??(()=>{})})}
  getBoundingClientRect(){return {left:0,top:0,width:420,height:850}}
  setPointerCapture(){}
}
const host=new E('main');
const walk=(e)=>[e,...e.children.flatMap(walk)];
const initial={revision:9,clients:[{id:'cli-test'}],orders:[{id:'os-test'}],drafts:[{id:'draft-test'}],finance:[{id:'pay-test'}]};
let db=structuredClone(initial);
const env={crypto,structuredClone, Intl, console, document:{createElement:t=>new E(t),getElementById:id=>walk(host).find(e=>e.id===id)}, ACRLocalStore:{get:async()=>structuredClone(db),set:async(k,v)=>{assert.equal(k,'module:workspace');db=structuredClone(v)}}};
env.window=env;
vm.createContext(env);
for(const f of ['local-modules.js','projetos-eletricos.js'])vm.runInContext(fs.readFileSync(path+f,'utf8'),env);
const elements=(tag)=>walk(host).filter(e=>e.tag===tag);
const push=(name)=>elements('button').find(e=>e.textContent===name).onclick();
const pEvent=(clientX,clientY)=>({clientX,clientY,pointerId:1});
(async()=>{
  env.ACRElectricalUI.mount(host);
  assert.equal(elements('canvas').length,1);
  await new Promise(setImmediate);
  const [name,client,os,label,price,gauge]=elements('input');
  const [projects,type,color]=elements('select');
  name.value='Quadro exemplo';client.value='Cliente teste';os.value='OS 001';
  type.value='Disjuntor 1P';label.value='D1';price.value='45.75';
  await push('Adicionar componente');
  type.value='DR';label.value='DR1';price.value='54.25';
  await push('Adicionar componente');
  assert.match(elements('pre')[0].textContent,/100,00/);
  const [cv]=elements('canvas');
  cv.onpointerdown(pEvent(24,40)); cv.onpointermove(pEvent(44,80));cv.onpointerup();
  color.value='#c62828';gauge.value='2,5';
  await push('Modo conectar / mover');
  cv.onpointerdown(pEvent(58,133));cv.onpointerup();
  cv.onpointerdown(pEvent(126,35));cv.onpointerup();
  // Ignore the same wire added again in reverse.
  cv.onpointerdown(pEvent(126,35));cv.onpointerup();
  cv.onpointerdown(pEvent(58,133));cv.onpointerup();
  await push('Salvar projeto');
  for(const k of ['orders','clients','drafts','finance'])assert.deepEqual(db[k],initial[k]);
  assert.equal(db.revision,10);
  const [p]=db.electricalProjects;
  assert.equal(p.parts.length,2);assert.equal(p.links.length,1);assert.equal(p.parts[0].x,40);
  assert.deepEqual(p.links[0],{a:p.parts[0].id,ai:1,b:p.parts[1].id,bi:1,color:'#c62828',gauge:'2,5'});
  assert.equal(p.client,'Cliente teste');assert.equal(p.os,'OS 001');
  env.ACRElectricalUI.unmount();
  env.ACRElectricalUI.mount(host);
  await new Promise(setImmediate);
  const [reopened]=elements('select');
  reopened.value=p.id;reopened.onchange();
  assert.equal(elements('input')[0].value,'Quadro exemplo');
  assert.match(elements('pre')[0].textContent,/100,00/);
  assert.notEqual(reopened,projects);
  await push('Salvar projeto');
  assert.deepEqual(db.electricalProjects[0].links,p.links);
  console.log('PASS: mount, components, movement, terminal wiring and deduplication, materials total, save/reopen, preserve existing OS/clients/drafts/finance.');
})().catch(e=>{console.error(e);process.exitCode=1});
