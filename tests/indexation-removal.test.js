import test from 'node:test';
import assert from 'node:assert/strict';
import {initIndexation} from '../assets/indexation.js';

function setup(){
 const oldWindow=globalThis.window,oldDocument=globalThis.document,elements=new Map();
 function element(){
  const listeners={};
  return {children:[],classList:{toggle(){},add(){},remove(){}},style:{},hidden:false,value:'',textContent:'',disabled:false,
   addEventListener(type,fn){listeners[type]=fn},click(){listeners.click?.({})},
   replaceChildren(...children){this.children=children},append(...children){this.children.push(...children)},
   setAttribute(){},removeAttribute(){},querySelectorAll(){return []}};
 }
 globalThis.document={getElementById(id){if(!elements.has(id))elements.set(id,element());return elements.get(id)},createElement:element};
 globalThis.window={addEventListener(){}};
 return {elements,restore(){globalThis.window=oldWindow;globalThis.document=oldDocument}};
}

test('retirer une facture conserve la sélection et met à jour les doublons et l’état vide',()=>{
 const {elements,restore}=setup();
 const invoice=(name,code)=>({name,indexation:{code,annotations:[]},pdf:{numPages:1,getPage:()=>new Promise(()=>{})}});
 const invoices=[invoice('A','123'),invoice('B','123'),invoice('C','456')];
 try{
  const indexation=initIndexation(invoices);
  elements.get('tabIndex').click();
  assert.match(elements.get('indexRemaining').textContent,/2 facture/);
  elements.get('indexList').children[2].click();
  assert.equal(elements.get('sageCode').value,'456');
  invoices.splice(0,1);indexation.invoiceRemoved(0);
  assert.equal(elements.get('sageCode').value,'456');
  assert.match(elements.get('indexRemaining').textContent,/0 facture/);
  assert.match(elements.get('indexList').children[1].className,/active/);
  invoices.splice(1,1);indexation.invoiceRemoved(1);
  assert.equal(elements.get('sageCode').value,'123');
  invoices.splice(0,1);indexation.invoiceRemoved(0);
  assert.equal(elements.get('indexEditor').hidden,true);
  assert.equal(elements.get('indexEmpty').hidden,false);
  assert.equal(elements.get('downloadAll').disabled,true);
  assert.match(elements.get('indexRemaining').textContent,/0 facture\(s\) à indexer sur 0/);
 }finally{restore()}
});

test('un téléchargement en cours est annulé si une facture est retirée',async()=>{
 const {elements,restore}=setup();
 let finish;
 const invoice={name:'A',indexation:{code:'123',annotations:[]},pdf:{numPages:1,getPage:()=>new Promise(()=>{})},file:{arrayBuffer:()=>new Promise(resolve=>{finish=resolve})}};
 const invoices=[invoice];
 window.PDFLib={};
 try{
  const indexation=initIndexation(invoices);
  elements.get('tabIndex').click();
  elements.get('indexDownload').click();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(typeof finish,'function');
  invoices.splice(0,1);indexation.invoiceRemoved(0);
  finish(new ArrayBuffer(0));
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(elements.get('indexStatus').textContent,/facture a été retirée/);
  assert.equal(elements.get('downloadAll').disabled,true);
 }finally{restore()}
});
