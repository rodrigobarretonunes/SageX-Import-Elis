import * as pdfjsLib from './vendor/pdf.mjs';
import {identifyUnit,unitCode,priceMap,norm} from './data.js';
pdfjsLib.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf.worker.mjs',import.meta.url).href;
export const money=v=>Number(String(v??'').replace(/\s/g,'').replace(/\./g,'').replace(',','.'))||0;
export const round=v=>Math.round((v+Number.EPSILON)*100)/100;
const pdlNames={'218273':'AIDER PERPIGNAN - U22','218278':'AIDER LE BOULOU - U21','218279':'AIDER ELNE - U19','218299':'AIDER TREBES - U16','218301':'AIDER VILLENEUVE - U09','218302':'AIDER BEDARIEUX - U03','218306':'AIDER MONTREDON - U15','218308':'AIDER LIMOUX - U14','218310':'AIDER CARCASSONNE','217935':'AIDER - GRABELS PHARMACIE','218053':'AIDER - GRABELS ADMINISTRATIF','218059':'AIDER - GRABELS UAD','218252':"AIDER - CLERMONT L'HERAULT",'218373':'AIDER - GANGES','218374':'AIDER - NIMES','218380':'AIDER - BOUZIGUES','218253':'AIDER - MONTPELLIER FEMMES','218254':'AIDER - MONTPELLIER HOMMES','218284':'AIDER - MONTPELLIER UDM FEMMES','218285':'AIDER - MONTPELLIER UDM HOMMES','218371':'AIDER - ORIENTATION FEMMES','218372':'AIDER - ORIENTATION HOMMES','218187':'AIDER - ST JEAN DE VEDAS - FEMMES','218188':'AIDER - ST JEAN DE VEDAS - HOMMES'};
const moneyRx=/[-−]?\d[\d. ]*,\d{2}/g;
function makeRows(items,rotation){const groups=[];for(const item of items){if(!item.str?.trim())continue;const x=rotation===90?item.transform[5]:item.transform[4];const y=rotation===90?item.transform[4]:-item.transform[5];let row=groups.find(g=>Math.abs(g.y-y)<2.1);if(!row){row={y,parts:[]};groups.push(row)}row.parts.push({x,text:item.str.trim()})}return groups.sort((a,b)=>a.y-b.y).map(g=>({...g,parts:g.parts.sort((a,b)=>a.x-b.x),text:g.parts.map(p=>p.text).join(' ').replace(/\s+/g,' ').trim()}))}
function parseArticle(row,page,unit,section){const p=row.parts;const label=p.filter(x=>x.x<270).map(x=>x.text).join(' ').trim();if(!label||!(/^(?:Blouse|BLOUSE|Tunique|Tun |Pantalon|Pant\.|COUVERTURE)/i.test(label)))return null;
const getAt=(a,b)=>p.filter(x=>x.x>=a&&x.x<b).map(x=>x.text).join(' ').trim();
let qty,price,amount,size='';if(section==='linge'){
 const nums=p.filter(x=>x.x>340).map(x=>x.text);const vals=nums.filter(x=>/^[-−]?\d+(?:[.,]\d+)?$/.test(x));
 const dec=vals.filter(x=>/\d+[.,]\d+/.test(x));const int=vals.filter(x=>/^\d+$/.test(x));qty=Number(int.at(-1)||0);price=money(dec[0]||'');amount=money(dec.at(-1)||'');
 // For blankets use the last integer in the stock columns before the price.
 if(!qty)qty=Number(int[0]||0);
 }else{
 size=getAt(265,325);qty=Number(getAt(585,650).replace(/\D/g,''));price=money(getAt(650,730));amount=money(getAt(730,850));
 }
 if(!(qty>0)||!(price>0)||!(amount>0))return null;
 const article=label.replace(/\s+/g,' ');const reference=priceMap.get(article);
 return {article,taille:size,quantite:qty,prix:price,montant:amount,unite:unit,code:unitCode.get(unit)||'',page,source:'pdf',status:'verified',section,reference,reason:''};
}
function detectTotal(text){const vals=[...text.matchAll(moneyRx)].map(x=>money(x[0]));return vals.at(-1)||0}
export async function readInvoice(file,progress=()=>{}){
 const bytes=new Uint8Array(await file.arrayBuffer());const pdf=await pdfjsLib.getDocument({data:bytes}).promise;
 const all=[];const pages=[];let unit=null,section='habillement';let ocrCandidates=[];
 for(let i=1;i<=pdf.numPages;i++){
  const page=await pdf.getPage(i);const content=await page.getTextContent();const rows=makeRows(content.items,page.rotate);pages.push(rows);if(i===1){const start=rows.map(r=>r.text).join(' ').match(/N° Client\s+(\d{6})/i);if(start&&pdlNames[start[1]])unit=pdlNames[start[1]];}
  if(content.items.filter(x=>x.str?.trim()).length<15)ocrCandidates.push(i);
  for(const r of rows){const t=r.text;
   if(/Point de livraison\s*:/i.test(t)){const match=t.match(/Point de livraison\s*:\s*(\d+)/i);if(match)unit=pdlNames[match[1]]||null}
   const u=identifyUnit(t);if(u&&(/^(?:AIDER|GCS HELP)/i.test(t))&&t.length<120&&!unit)unit=u;
   if(/Abonnement Linge Service/i.test(t))section='linge';
   if(/Abonnement Habillement/i.test(t))section='habillement';
   if(/Récapitulatif des mouvements/i.test(t)&&unit){const amount=detectTotal(t);if(amount)all.push({article:'Récapitulatif des mouvements',taille:'',quantite:1,prix:amount,montant:amount,unite:unit,code:unitCode.get(unit)||'',page:i,source:'pdf',status:'review',section:'mouvement',reason:'Montant de mouvements détecté : vérifier les détails'});}
   const a=unit?parseArticle(r,i,unit,section):null;if(a)all.push(a);
  }
  progress(Math.round(i/pdf.numPages*100));
 }
 const full=pages.map(rows=>rows.map(r=>r.text).join('\n')).join('\n');
 const doc=full.match(/~ESKDOC~([^~]+)~FAC~(\d{4}-\d{2}-\d{2})~EUR~[^~]*~([\d.]+)~([\d.]+)~([\d.]+)~([\d.]+)/);
 const number=doc?.[1]||full.match(/\b\d{7}-\d{6}\b/)?.[0]||'';
 const date=doc?.[2]?.replaceAll('-','')||(full.match(/\b(\d{2})\/(\d{2})\/(20\d{2})\b/)?.slice(1).reverse().join('')||'');
 let ht=doc?Number(doc[3]):0,tva=doc?Number(doc[4]):0,ttc=doc?Number(doc[6]):0;
 if(!ht){const first=pages[0].map(r=>r.text).join(' ');const nums=[...first.matchAll(/\b\d{1,3}(?:[. ]\d{3})*,\d{2}\b/g)].map(m=>money(m[0]));const grand=nums.filter(n=>n>100);const sum=round(all.reduce((s,l)=>s+l.montant,0));const possible=grand.filter(n=>Math.abs(n-sum)<.03);if(possible.length)ht=possible[0];else ht=grand.find(n=>n>sum*.8&&n<sum*1.2)||0;if(ht){tva=round(ht*.2);ttc=round(ht+tva)}}
 const coefficient=Number((full.match(/Coefficient de mensualisation[^\n]*?([0-9]+,[0-9]{3})/i)||[])[1]?.replace(',','.')||4.348);
 const units=[...new Set(all.map(x=>x.unite))];
 // Mark differences from calculated subscription values, without overwriting PDF figures.
 for(const line of all){if(line.section==='habillement'){
  const expected=round(line.quantite*line.prix*coefficient);
  if(Math.abs(expected-line.montant)>.03){line.status='review';line.reason=`Calcul ${expected.toFixed(2)} € ≠ PDF ${line.montant.toFixed(2)} € (prorata ou mouvement possible)`}
 }}
 return {file,name:file.name,number,date,ht,tva,ttc,coefficient,lines:all,units,ocrCandidates,pdf,fields:{},pages,source:'PDF.js'};
}
export async function ocrPage(invoice,pageNumber){
 if(!window.Tesseract)throw Error('Tesseract.js indisponible : connexion internet requise pour le fallback OCR.');
 const page=await invoice.pdf.getPage(pageNumber);const viewport=page.getViewport({scale:1.7});const canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;
 const worker=await window.Tesseract.createWorker('fra');try{return (await worker.recognize(canvas)).data.text}finally{await worker.terminate()}
}
