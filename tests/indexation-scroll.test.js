import test from 'node:test';
import assert from 'node:assert/strict';
import {initIndexation} from '../assets/indexation.js';

test('aperçu continu : rendu à la demande et annotation sur la page défilée',async()=>{
 const previous={window:globalThis.window,document:globalThis.document,IntersectionObserver:globalThis.IntersectionObserver};
 const elements=new Map(),rendered=[];
 let observer;
 function element(tag='DIV'){
  const listeners={};
  return {tagName:tag.toUpperCase(),children:[],dataset:{},style:{},classList:{toggle(){},add(){},remove(){}},
   hidden:false,value:'',textContent:'',disabled:false,scrollTop:0,scrollHeight:1000,clientHeight:500,
   addEventListener(type,fn){listeners[type]=fn},dispatch(type,event={}){listeners[type]?.(event)},click(){listeners.click?.({})},
   replaceChildren(...children){this.children=children},append(...children){this.children.push(...children)},prepend(child){this.children.unshift(child)},
   setAttribute(){},querySelectorAll(){return this.children.flatMap(child=>[...(child.tagName==='INPUT'?[child]:[]),...(child.querySelectorAll?.('input')||[])])},
   getContext(){return {}},getBoundingClientRect(){return {left:20,top:30}},focus(){this.dispatch('focus')},remove(){}};
 }
 globalThis.document={getElementById(id){if(!elements.has(id))elements.set(id,element());return elements.get(id)},createElement:element,addEventListener(){}};
 globalThis.window={addEventListener(){},devicePixelRatio:1};
 globalThis.IntersectionObserver=class{
  constructor(callback){this.callback=callback;this.targets=[];observer=this}
  observe(target){this.targets.push(target)}
  unobserve(){} disconnect(){}
  show(target){this.callback([{target,isIntersecting:true}])}
 };
 window.IntersectionObserver=globalThis.IntersectionObserver;
 const page=n=>({getViewport:({scale})=>({width:200*scale,height:300*scale}),render(){
  rendered.push(n);return {promise:Promise.resolve(),cancel(){}};
 }});
 const inv={name:'synthetic',pdf:{numPages:3,getPage:async n=>page(n)}},invoices=[inv];
 const tick=()=>new Promise(resolve=>setImmediate(resolve));
 try{
  const indexation=initIndexation(invoices);indexation.select(0);
  elements.get('showPDF').click();await tick();
  const pages=elements.get('pdfPage').children;
  assert.equal(pages.length,3);assert.deepEqual(rendered,[]);
  observer.show(pages[1]);await tick();
  assert.deepEqual(rendered,[2]);assert.equal(pages[1].dataset.ready,'true');
  elements.get('addText').click();
  elements.get('pdfPage').dispatch('click',{target:{tagName:'CANVAS',closest:()=>pages[1]},clientX:120,clientY:155});
  assert.deepEqual(inv.indexation.annotations,[{page:2,x:80,y:100,text:''}]);
  const input=pages[1].children.find(child=>child.tagName==='INPUT');
  input.value='Validé';input.dispatch('input');
  elements.get('zoomIn').click();await tick();
  const zoomed=elements.get('pdfPage').children[1];observer.show(zoomed);await tick();
  const zoomedInput=zoomed.children.find(child=>child.tagName==='INPUT');
  assert.equal(zoomedInput.value,'Validé');
  assert.deepEqual([zoomedInput.style.left,zoomedInput.style.top],['120px','150px']);
  elements.get('closePdf').click();
  assert.equal(elements.get('pdfPage').children.length,0);
 }finally{Object.assign(globalThis,previous)}
});
