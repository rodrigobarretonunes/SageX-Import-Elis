import * as pdfjsLib from './vendor/pdf.mjs';
import {makeRows,buildInvoice,money,round} from './extract.js?v=20261221-5';
pdfjsLib.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf.worker.mjs',import.meta.url).href;
export {money,round};
export async function readInvoice(file,progress=()=>{}){
 const bytes=new Uint8Array(await file.arrayBuffer());
 const pdf=await pdfjsLib.getDocument({data:bytes}).promise;
 const pages=[];const ocrCandidates=[];
 for(let i=1;i<=pdf.numPages;i++){
  const page=await pdf.getPage(i);const content=await page.getTextContent();
  pages.push(makeRows(content.items,page.rotate));
  // L'OCR n'est suggéré que pour les pages sans texte exploitable.
  if(content.items.filter(x=>x.str?.trim()).length<15)ocrCandidates.push(i);
  progress(Math.round(i/pdf.numPages*100));
 }
 const inv=buildInvoice(pages);
 if(!inv.lines.length&&!inv.ht)throw Error('Aucune donnée de facture ELIS reconnue dans ce PDF (PDF scanné ou format non pris en charge : utiliser l\'OCR page).');
 return {file,name:file.name,...inv,ocrCandidates,pdf,fields:{},source:'PDF.js'};
}
export async function ocrPage(invoice,pageNumber){
 if(!window.Tesseract)throw Error('Tesseract.js indisponible : connexion internet requise pour le fallback OCR.');
 const page=await invoice.pdf.getPage(pageNumber);const viewport=page.getViewport({scale:1.7});const canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;
 const worker=await window.Tesseract.createWorker('fra');try{return (await worker.recognize(canvas)).data.text}finally{await worker.terminate()}
}
