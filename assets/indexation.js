import {loadScript} from './load-script.js';
const $=id=>document.getElementById(id);
const FONT_SIZE=12;

export function codeError(code,otherCodes=[]){
 const value=code.trim();
 if(!value)return 'Saisissez un code Sage.';
 if(value.length>180||/[<>:"/\\|?*\x00-\x1f]/.test(value)||/[. ]$/.test(value)||/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(value))
  return 'Code invalide pour un nom de fichier.';
 if(otherCodes.some(other=>other.trim().toLocaleLowerCase()===value.toLocaleLowerCase()))return 'Ce code Sage est déjà attribué à une autre facture.';
 return '';
}

export async function makeIndexedPdf(invoice,annotations,pdfLib){
 const source=await invoice.file.arrayBuffer();
 if(!annotations.some(a=>a.text.trim()))return source;
 const {PDFDocument,StandardFonts,degrees,rgb}=pdfLib;
 const doc=await PDFDocument.load(source);
 const font=await doc.embedFont(StandardFonts.Helvetica);
 for(const a of annotations){
  if(!a.text.trim())continue;
  const page=await invoice.pdf.getPage(a.page);
  const viewport=page.getViewport({scale:1});
  let width;
  try{width=font.widthOfTextAtSize(a.text,FONT_SIZE)}catch{throw Error(`Page ${a.page} : caractères non pris en charge dans l'annotation. Utilisez les caractères latins courants.`)}
  if(a.x<0||a.y<0||a.x+width>viewport.width||a.y+FONT_SIZE>viewport.height)throw Error(`Page ${a.page} : l'annotation dépasse de la page. Raccourcissez-la ou replacez-la.`);
  const [x,y]=viewport.convertToPdfPoint(a.x,a.y+FONT_SIZE*.85);
  const [nextX,nextY]=viewport.convertToPdfPoint(a.x+1,a.y+FONT_SIZE*.85);
  doc.getPage(a.page-1).drawText(a.text,{x,y,size:FONT_SIZE,font,color:rgb(0,0,0),rotate:degrees(Math.atan2(nextY-y,nextX-x)*180/Math.PI)});
 }
 return doc.save();
}

function download(blob,name){
 const url=URL.createObjectURL(blob),link=document.createElement('a');
 link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
}

export function initIndexation(invoices,onChange=()=>{}){
 let current=-1,zoom=1.25,renderVersion=0,revision=0,adding=false,selected=null,busy=false,observer=null;
 const renderTasks=new Set();
 const state=inv=>inv.indexation||(inv.indexation={code:'',annotations:[]});
 const error=i=>codeError(state(invoices[i]).code,invoices.filter((_,j)=>j!==i).map(inv=>state(inv).code).filter(Boolean));
 const snapshot=inv=>({invoice:inv,code:state(inv).code.trim(),annotations:state(inv).annotations.map(a=>({...a}))});
 const message=(text,isError=false,all=false)=>{const target=$(all?'bulkStatus':'indexStatus');target.textContent=text;target.classList.toggle('index-error',isError)};
 function refresh(){
  let remaining=0,ready=0;
  invoices.forEach((inv,i)=>{
   const issue=error(i),indexed=!issue;
   if(indexed)ready++;else remaining++;
  });
  $('indexRemaining').textContent=`${remaining} facture(s) à indexer sur ${invoices.length}.`;
  $('downloadAll').disabled=busy||!ready;
  $('downloadAllTxt').disabled=!invoices.length;
  $('indexDownload').disabled=busy||current<0||Boolean(error(current));
  if(current>=0){$('sageCode').setAttribute('aria-invalid',String(Boolean(state(invoices[current]).code.trim()&&error(current))))}
  onChange();
 }
 function select(i){
  current=i;selected=null;adding=false;
  $('sageCode').value=state(invoices[i]).code;
  $('addText').setAttribute('aria-pressed','false');$('removeText').disabled=true;
  message('');refresh();
 }
 function selectText(annotation){
  selected=annotation;$('removeText').disabled=false;
  for(const input of $('pdfPage').querySelectorAll('input'))input.classList.toggle('chosen',input._annotation===annotation);
 }
 function addAnnotation(container,a,scale){
  const input=document.createElement('input');input.type='text';input.className='pdf-annotation';input._annotation=a;
  input.setAttribute('aria-label','Annotation page '+a.page);input.value=a.text;
  input.style.left=(a.x*scale)+'px';input.style.top=(a.y*scale)+'px';input.style.fontSize=(FONT_SIZE*scale)+'px';input.style.height=(FONT_SIZE*1.25*scale)+'px';
  const size=()=>{input.style.width=Math.max(100*scale,(input.value.length+2)*FONT_SIZE*.65*scale)+'px'};
  size();input.addEventListener('input',()=>{a.text=input.value;size()});input.addEventListener('focus',()=>selectText(a));
  input.addEventListener('click',e=>e.stopPropagation());container.append(input);
  if(selected===a){input.classList.add('chosen');if(a.text==='')input.focus()}
 }
 function stopRendering(){
  renderVersion++;observer?.disconnect();observer=null;
  for(const task of renderTasks)task.cancel();
  renderTasks.clear();
 }
 async function renderDocument(scrollRatio=0){
  stopRendering();
  const version=renderVersion;
  if(current<0)return;
  const inv=invoices[current],scale=zoom,container=$('pdfPage'),scroll=$('pdfScroll');
  container.replaceChildren();container.classList.toggle('adding',adding);
  $('pageCount').textContent=`${inv.pdf.numPages} page(s)`;
  $('zoomLabel').textContent=Math.round(scale*100)+' %';
  $('zoomOut').disabled=scale<=.5;$('zoomIn').disabled=scale>=2.5;
  $('pdfStatus').textContent='';
  async function renderVisible(item){
   if(item.started||version!==renderVersion)return;
   item.started=true;
   try{
    const outputScale=Math.min(window.devicePixelRatio||1,2),canvas=document.createElement('canvas');
    canvas.width=Math.ceil(item.viewport.width*outputScale);canvas.height=Math.ceil(item.viewport.height*outputScale);
    canvas.style.width=item.viewport.width+'px';canvas.style.height=item.viewport.height+'px';
    item.container.prepend(canvas);
    const task=item.page.render({canvasContext:canvas.getContext('2d'),viewport:item.viewport,transform:outputScale===1?null:[outputScale,0,0,outputScale,0,0]});
    renderTasks.add(task);
    try{await task.promise}finally{renderTasks.delete(task)}
    if(version!==renderVersion)return;
    for(const a of state(inv).annotations.filter(a=>a.page===item.number))addAnnotation(item.container,a,scale);
    item.container.dataset.ready='true';
   }catch(err){if(version===renderVersion)$('pdfStatus').textContent=`Impossible d’afficher la page ${item.number} : ${err.message}`}
  }
  const items=new Map();
  if('IntersectionObserver' in window)observer=new IntersectionObserver(entries=>{
   for(const entry of entries)if(entry.isIntersecting){observer?.unobserve(entry.target);renderVisible(items.get(entry.target))}
  },{root:scroll,rootMargin:'600px 0px'});
  try{
   for(let number=1;number<=inv.pdf.numPages;number++){
    const page=await inv.pdf.getPage(number);if(version!==renderVersion)return;
    const viewport=page.getViewport({scale}),pageContainer=document.createElement('div');
    pageContainer.className='pdf-page';pageContainer.dataset.page=String(number);
    pageContainer.style.width=viewport.width+'px';pageContainer.style.height=viewport.height+'px';
    const item={page,number,viewport,container:pageContainer,started:false};
    items.set(pageContainer,item);container.append(pageContainer);
    if(observer)observer.observe(pageContainer);else renderVisible(item);
   }
   if(version===renderVersion)scroll.scrollTop=scrollRatio*Math.max(0,scroll.scrollHeight-scroll.clientHeight);
  }catch(err){if(version===renderVersion)$('pdfStatus').textContent='Impossible de préparer le PDF : '+err.message}
 }
 $('pdfPage').addEventListener('click',e=>{
  if(!adding||current<0||e.target.tagName==='INPUT')return;
  const page=e.target.closest('.pdf-page');if(!page||page.dataset.ready!=='true')return;
  const rect=page.getBoundingClientRect();
  const a={page:Number(page.dataset.page),x:(e.clientX-rect.left)/zoom,y:(e.clientY-rect.top)/zoom,text:''};
  state(invoices[current]).annotations.push(a);selected=a;adding=false;$('addText').setAttribute('aria-pressed','false');$('removeText').disabled=false;
  $('pdfPage').classList.remove('adding');addAnnotation(page,a,zoom);
 });
 $('addText').addEventListener('click',()=>{adding=!adding;$('addText').setAttribute('aria-pressed',String(adding));$('pdfPage').classList.toggle('adding',adding)});
 $('removeText').addEventListener('click',()=>{if(current<0||!selected)return;const annotations=state(invoices[current]).annotations;annotations.splice(annotations.indexOf(selected),1);for(const input of $('pdfPage').querySelectorAll('input'))if(input._annotation===selected)input.remove();selected=null;$('removeText').disabled=true});
 $('sageCode').addEventListener('input',()=>{if(current<0)return;state(invoices[current]).code=$('sageCode').value;const issue=error(current);message(state(invoices[current]).code.trim()&&issue?issue:'',Boolean(state(invoices[current]).code.trim()&&issue));refresh()});
 for(const [id,delta] of [['zoomOut',-.25],['zoomIn',.25]])$(id).addEventListener('click',()=>{const scroll=$('pdfScroll'),range=scroll.scrollHeight-scroll.clientHeight,ratio=range>0?scroll.scrollTop/range:0;zoom=Math.max(.5,Math.min(2.5,zoom+delta));renderDocument(ratio)});
 async function runDownload(all){
  if(busy||(!all&&current<0))return;
  const indices=all?invoices.map((_,i)=>i).filter(i=>!error(i)):[current];
  if(!indices.length||indices.some(i=>error(i))){message('Vérifiez les codes Sage avant le téléchargement.',true,all);return}
  const items=indices.map(i=>snapshot(invoices[i])),startRevision=revision;busy=true;refresh();message('Préparation des PDF…',false,all);
  try{
   const pdfLib=await loadScript(new URL('./vendor/pdf-lib.min.js',import.meta.url).href,'PDFLib');
   if(all){
    const JSZip=await loadScript(new URL('./vendor/jszip.min.js',import.meta.url).href,'JSZip');
    const zip=new JSZip();
    for(const item of items)zip.file(item.code+'.pdf',await makeIndexedPdf(item.invoice,item.annotations,pdfLib));
    const blob=await zip.generateAsync({type:'blob'});
    if(revision!==startRevision)throw Error('Une facture a été retirée pendant la préparation. Relancez le téléchargement.');
    download(blob,'factures_indexees.zip');
    message(`${items.length} PDF indexé(s) téléchargé(s). ${invoices.length-items.length} facture(s) non indexée(s) exclue(s).`,false,true);
   }else{
    const item=items[0],bytes=await makeIndexedPdf(item.invoice,item.annotations,pdfLib);
    if(revision!==startRevision)throw Error('Une facture a été retirée pendant la préparation. Relancez le téléchargement.');
    download(new Blob([bytes],{type:'application/pdf'}),item.code+'.pdf');message('PDF indexé téléchargé.');
   }
  }catch(err){message('Téléchargement impossible : '+err.message,true,all)}
  finally{busy=false;refresh()}
 }
 $('indexDownload').addEventListener('click',()=>runDownload(false));
 $('downloadAll').addEventListener('click',()=>runDownload(true));
 $('showPDF').addEventListener('click',()=>{if(current<0)return;$('pdfBackdrop').hidden=false;renderDocument()});
 const closePdf=()=>{$('pdfBackdrop').hidden=true;stopRendering();$('pdfPage').replaceChildren()};
 $('closePdf').addEventListener('click',closePdf);
 $('pdfBackdrop').addEventListener('click',e=>{if(e.target===$('pdfBackdrop'))closePdf()});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('pdfBackdrop').hidden){e.stopImmediatePropagation();closePdf()}},true);
 window.addEventListener('beforeunload',event=>{
  if(invoices.some(inv=>inv.indexation&&(inv.indexation.code.trim()||inv.indexation.annotations.some(a=>a.text.trim())))){event.preventDefault();event.returnValue=''}
 });
 function invoiceRemoved(index){
  revision++;
  if(current===index){
   current=-1;stopRendering();selected=null;adding=false;
   $('pdfBackdrop').hidden=true;$('pdfPage').replaceChildren();
   message('');
  }else if(current>index)current--;
  refresh();
 }
 return {refresh,select,invoiceRemoved,isIndexed:i=>!error(i)};
}
