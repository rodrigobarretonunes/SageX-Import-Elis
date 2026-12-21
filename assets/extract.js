// Logique d'extraction pure (sans PDF.js ni DOM) : testable avec Node et réutilisée par parser.js.
import {identifyUnit,unitCode,priceMap,x3Products} from './data.js';

export const money=v=>{const raw=String(v??'').replace(/[−–]/g,'-').replace(/\s/g,'');const n=raw.includes(',')?raw.replace(/\./g,'').replace(',','.'):raw;return Number(n)||0};
export const round=v=>Math.round((v+Number.EPSILON)*100)/100;
export const TOLERANCE=0.021;
const taxCodeForRate=rate=>Math.abs(rate-20)<0.01?'001':Math.abs(rate-10)<0.01?'002':Math.abs(rate-5.5)<0.01?'003':'';

export const pdlNames={'218273':'AIDER PERPIGNAN - U22','218278':'AIDER LE BOULOU - U21','218279':'AIDER ELNE - U19','218299':'AIDER TREBES - U16','218301':'AIDER VILLENEUVE - U09','218302':'AIDER BEDARIEUX - U03','218306':'AIDER MONTREDON - U15','218308':'AIDER LIMOUX - U14','218310':'AIDER CARCASSONNE','217935':'AIDER - GRABELS PHARMACIE','218053':'AIDER - GRABELS ADMINISTRATIF','218059':'AIDER - GRABELS UAD','218252':"AIDER - CLERMONT L'HERAULT",'218373':'AIDER - GANGES','218374':'AIDER - NIMES','218380':'AIDER - BOUZIGUES','218253':'AIDER - MONTPELLIER FEMMES','218254':'AIDER - MONTPELLIER HOMMES','218284':'AIDER - MONTPELLIER UDM FEMMES','218285':'AIDER - MONTPELLIER UDM HOMMES','218371':'AIDER - ORIENTATION FEMMES','218372':'AIDER - ORIENTATION HOMMES','218187':'AIDER - ST JEAN DE VEDAS - FEMMES','218188':'AIDER - ST JEAN DE VEDAS - HOMMES'};

const MONEY_PART=/^[-−–]?(?:\d{1,3}(?:[. ]\d{3})+|\d+),\d{2,3}$/;
const AMOUNT_PART=/^[-−–]?(?:\d{1,3}(?:[. ]\d{3})+|\d+),\d{2}$/;
const ARTICLE_RX=/^(?:Blouse|BLOUSE|Tunique|Tun |Pantalon|Pant\.|COUVERTURE)/i;
const BLANKET_RX=/^COUVERTURE/i;
const MOVEMENT_DETAIL_RX=/\b(?:Retrait|Supplément|Supplement|Imput\.?|Échange|Echange)\b/i;
const SIZE='(?:XXXL|XXL|XL|XXS|XS|[2-6]X|S|M|L|\\d{2,3}|U|TU)';
const HAB_TEXT_RX=new RegExp(`^(.+?)(?:\\s+(${SIZE}))?\\s+(\\d+)\\s+(\\d+,\\d{3})\\s+([-−–]?\\d[\\d. ]*,\\d{2})$`,'i');

export function makeRows(items,rotation){const groups=[];for(const item of items){if(!item.str?.trim())continue;const x=rotation===90?item.transform[5]:item.transform[4];const y=rotation===90?item.transform[4]:-item.transform[5];let row=groups.find(g=>Math.abs(g.y-y)<2.1);if(!row){row={y,parts:[]};groups.push(row)}row.parts.push({x,text:item.str.trim()})}return groups.sort((a,b)=>a.y-b.y).map(g=>({...g,parts:g.parts.sort((a,b)=>a.x-b.x),text:g.parts.map(p=>p.text).join(' ').replace(/\s+/g,' ').trim()}))}

// Construit une ligne à partir de [x,texte]... (utilisé par les tests et les empreintes de texte).
export const row=(y,...parts)=>({y,parts:parts.map(([x,text])=>({x,text})),text:parts.map(p=>p[1]).join(' ').replace(/\s+/g,' ').trim()});

const tokens=r=>r.parts.flatMap(p=>MONEY_PART.test(p.text)||!/\s/.test(p.text)?[p]:p.text.split(/\s+/).map(text=>({x:p.x,text})));
const amountsOf=r=>tokens(r).filter(t=>AMOUNT_PART.test(t.text)).map(t=>money(t.text));
const isSubtotal=t=>/Sous[\s-]*total\s+HT/i.test(t);

function parseHabillement(r,pending){
 const p=r.parts;const get=(a,b)=>p.filter(x=>x.x>=a&&x.x<b).map(x=>x.text).join(' ').trim();
 const label=p.filter(x=>x.x<270).map(x=>x.text).join(' ').replace(/\s+/g,' ').trim();
 const starts=ARTICLE_RX.test(label);if(!starts&&!pending)return null;
 const join=l=>(starts||!pending)?l:`${pending} ${l}`.trim();
 let size=get(265,325),qty=Number(get(585,650).replace(/\D/g,'')),price=money(get(650,730)),amount=money(get(730,850));
 if(qty>0&&price>0&&amount!==0)return {label:join(label),size,qty,price,amount};
 const m=(starts?r.text:`${pending} ${r.text}`).match(HAB_TEXT_RX);
 if(m&&Number(m[3])>0&&money(m[4])>0&&money(m[5])!==0)return {label:m[1].replace(/\s+/g,' ').trim(),size:m[2]||'',qty:Number(m[3]),price:money(m[4]),amount:money(m[5])};
 return starts?{partial:label}:null;
}

function parseBlanket(r){
 const tk=tokens(r);const i=tk.findIndex(t=>/^[-−–]?\d/.test(t.text));const label=tk.slice(0,i<0?tk.length:i).map(t=>t.text).join(' ').trim();
 if(!BLANKET_RX.test(label))return null;
 const nums=i<0?[]:tk.slice(i).map(t=>t.text);
 const ints=nums.filter(t=>/^\d+$/.test(t)),dec3=nums.filter(t=>/^\d+,\d{3}$/.test(t)),dec2=nums.filter(t=>AMOUNT_PART.test(t));
 return {label,qty:Number(ints.at(-1)||0),price:money(dec3[0]||dec2[0]||''),monthly:money(dec2.at(-1)||'')};
}

function summaryRow(r){
 if(ARTICLE_RX.test(r.text)||/Point de livraison\s*:/i.test(r.text))return null;
 const amts=amountsOf(r);if(amts.length<2)return null;
 const pdl=r.text.match(/\b(\d{6})\b/)?.[1];
 const unit=identifyUnit(r.text)||(pdl&&pdlNames[pdl])||null;if(!unit)return null;
 const [ls,hsg]=amts.length>=3?amts.slice(-3,-1):[null,null];
 return {unit,ls,hsg,total:amts.at(-1)};
}

function findCoefficient(pages){const t=pages.flat().map(r=>r.text).join('\n');const m=t.match(/Coefficient de mensualisation[^\n]*?([0-9]+,[0-9]{3})/i);return m?Number(m[1].replace(',','.')):4.348}

function pickTriple(cands){
 // Cherche HT + TVA = TTC parmi les montants candidats, sans supposer que le plus grand montant est le HT.
 const res=[];const n=cands.length;
 for(let a=0;a<n;a++)for(let b=0;b<n;b++)for(let c=0;c<n;c++){
  if(a===b||b===c||a===c)continue;const ht=cands[a],tva=cands[b],ttc=cands[c];
  if(ht>0&&tva>0&&tva<ht&&Math.abs(round(ht+tva)-ttc)<=TOLERANCE&&tva/ht<=0.25&&!res.some(r=>r[0]===ht&&r[1]===tva&&r[2]===ttc))res.push([ht,tva,ttc]);
 }
 return res;
}

export function extractHeader(pages){
 const rows=pages.flat();const full=rows.map(r=>r.text).join('\n');const out={number:'',date:'',ht:0,tva:0,ttc:0,source:'',warnings:[]};
 const meta=full.match(/~ESKDOC~[^\n]*/)?.[0]||'';
 out.number=meta.match(/~ESKDOC~([^~]+)~/)?.[1]||full.match(/\b\d{7}-\d{5,6}\b/)?.[0]||'';
 const metaDate=meta.match(/(\d{4})-(\d{2})-(\d{2})/);
 const invoiceRow=out.number&&rows.find(r=>r.text.includes(out.number));
 const invoiceDate=invoiceRow?invoiceRow.text.slice(invoiceRow.text.indexOf(out.number)+out.number.length).match(/\b(\d{2})\/(\d{2})\/(20\d{2})/):null;
 const labelled=full.match(/Date\s+(?:de\s+(?:la\s+)?)?facture\D{0,15}(\d{2})\/(\d{2})\/(20\d{2})/i)||full.match(/\b(\d{2})\/(\d{2})\/(20\d{2})\b/);
 out.date=metaDate?metaDate.slice(1).join(''):invoiceDate?invoiceDate.slice(1).reverse().join(''):labelled?labelled.slice(1).reverse().join(''):'';

 // 1) Récapitulatif de TVA : HT | taux | TVA | TTC sur une même ligne.
 let text=null;
 for(const r of [...rows].reverse()){
  const am=tokens(r).filter(t=>MONEY_PART.test(t.text)).map(t=>money(t.text));
  for(let i=0;i+3<am.length&&!text;i++){const [ht,rate,tva,ttc]=am.slice(i,i+4);if(rate>0&&rate<=25&&ht>0&&Math.abs(round(ht*rate/100)-tva)<=TOLERANCE&&Math.abs(round(ht+tva)-ttc)<=TOLERANCE)text=[ht,tva,ttc,'récapitulatif TVA',rate]}
  if(!text){const N='(?:\\d{1,3}(?:[. ]\\d{3})+|\\d+),\\d{2}';const m=r.text.match(new RegExp(`(${N})\\s+(5,50|10,00|20,00|2,10)\\s+(${N})\\s+(${N})`));
   if(m){const [ht,rate,tva,ttc]=[m[1],m[2],m[3],m[4]].map(money);if(Math.abs(round(ht*rate/100)-tva)<=TOLERANCE&&Math.abs(round(ht+tva)-ttc)<=TOLERANCE)text=[ht,tva,ttc,'récapitulatif TVA',rate]}}
  if(text)break;
 }
 // 2) Lignes libellées Total HT / TVA / Total TTC ou Net à payer.
 if(!text){
  const pick=rx=>rows.filter(r=>rx.test(r.text)&&!isSubtotal(r.text)).map(r=>amountsOf(r).at(-1)).filter(v=>v!==undefined);
  const hts=pick(/Total\s+(?:HT|Mt\s*HT)\b|Montant\s+HT\b/i),tvas=pick(/\bTVA\b/i),ttcs=pick(/Total\s+TTC|Net\s+à\s+payer|Montant\s+TTC/i);
  for(const ht of hts)for(const tva of tvas)for(const ttc of ttcs)if(!text&&ht>0&&tva>0&&Math.abs(round(ht+tva)-ttc)<=TOLERANCE)text=[ht,tva,ttc,'libellés Total HT / TVA / TTC',round(tva/ht*100)];
 }
 // 3) Métadonnées intégrées (~ESKDOC~) : acceptées seulement si HT + TVA = TTC et cohérentes avec le texte visible.
 let metaTriple=null;
 if(meta){const nums=[...meta.matchAll(/~(-?\d+\.\d+)(?=~|$|\s)/g)].map(m=>Number(m[1]));const t=pickTriple(nums);if(t.length===1)metaTriple=t[0]}
 if(text){[out.ht,out.tva,out.ttc]=text;out.source=text[3];out.vatRate=text[4]||20;
  if(metaTriple&&(metaTriple[0]!==text[0]||metaTriple[2]!==text[2]))out.warnings.push(`Métadonnées PDF (HT ${metaTriple[0]}, TTC ${metaTriple[2]}) différentes du récapitulatif visible : récapitulatif retenu`)}
 else if(metaTriple){[out.ht,out.tva,out.ttc]=metaTriple;out.vatRate=round(out.tva/out.ht*100);out.source='métadonnées PDF'}
 else out.warnings.push('Totaux HT / TVA / TTC non identifiés de façon fiable : à saisir ou vérifier manuellement');
 out.avoir=/\bAVOIR\b/i.test(full);
 // Frais annexes figurant au talon : recouvrement et impression sont facturés à 0 % de TVA.
 const extras=new Map();
 for(const r of pages[0]||[]){
  const m=r.text.match(/\b(Frais\s+de\s+recouvrement|Frais\s+(?:d['’]impression|impression)\s+papier)\s+(-?(?:\d{1,3}(?:[. ]\d{3})+|\d+),\d{2})\s*$/i);
  if(m){const recovery=/recouvrement/i.test(m[1]);const key=recovery?'recovery':'printing';extras.set(key,{label:recovery?'Frais de recouvrement':"Frais d'impression",amount:money(m[2]),codeTva:'099',affectsHT:!recovery})}
 }
 out.extras=[...extras.values()];
 out.ok=out.ht>0&&Math.abs(round(out.ht+out.tva)-out.ttc)<=TOLERANCE;
 return out;
}

export function extractInvoice(pages){
 const lines=[],summary=new Map(),hsgSubtotal=new Map(),warnings=[],ignoredLingeMovementsByUnit=new Map(),lingeSections=[],lingeControls=[];
 const coefficient=findCoefficient(pages);
 let unit=null,pdl=null,family=null,mode='articles',awaitName=false,awaiting=null,blankets=[],pending=null,ignoredLingeMovements=0;
 let lingeSection={lines:[],movements:0,count:0,missing:false,missingSubtotal:false};
 const first=pages[0]?.map(r=>r.text).join(' ').match(/N° Client\s+(\d{6})/i);if(first&&pdlNames[first[1]])unit=pdlNames[first[1]];
 const ensureUnit=()=>unit||(unit=pdl?`PDL ${pdl}`:'Unité non identifiée');
 const base=(page,extra)=>({taille:'',prix:0,unite:ensureUnit(),code:unitCode.get(unit)||'',codeTva:'001',page,source:'pdf',status:'verified',reason:'',...extra});
 const unitReview=l=>{if(!unitCode.has(l.unite)){l.status='review';l.reason=l.reason||'Unité non identifiée dans le référentiel'}return l};

 function emitLinge(sub,page){
  if(!blankets.length&&sub===null)return;
  const pageOf=blankets[0]?.page??page;
  if(!blankets.length&&!lingeSection.lines.length&&sub!==null){const l=unitReview(base(page,{article:'Linge Service (sous-total)',quantite:1,montant:sub,section:'linge',status:'review',reason:'Sous-total Linge Service lu, mais aucun article couverture reconnu'}));lines.push(l);lingeSection.lines.push(l)}
  else for(const b of blankets){
   const validSource=b.qty>0&&b.price>0&&b.monthly>0;
   const calculated=round(b.qty*b.price*coefficient),difference=round(calculated-b.monthly);
   const withinTolerance=validSource&&Math.abs(difference)<=X3_MAX_ROUNDING_CENTS/100;
   const reason=!validSource?'Quantité, prix ou montant de la ligne couverture absent ou invalide':!withinTolerance?`Calcul ${calculated.toFixed(2)} € différent du montant de la ligne PDF ${b.monthly.toFixed(2)} € de plus de 0,05 €`:'';
   const note=validSource&&withinTolerance&&difference!==0?`Info : calcul ${calculated.toFixed(2)} € ; montant PDF ${b.monthly.toFixed(2)} € conservé`:'';
   const line=unitReview(base(b.page??pageOf,{article:b.label,quantite:b.qty,prix:b.price,montant:b.monthly,section:'linge',reference:priceMap.get(b.label),status:validSource?(withinTolerance?'verified':'bad'):'bad',reason,note}));
   lines.push(line);
   lingeSection.lines.push(line);
  }
  blankets=[];
  if(sub!==null){lingeSections.push({...lingeSection,subtotal:sub});lingeSection={lines:[],movements:0,count:0,missing:false,missingSubtotal:false}}
 }
 function closeLinge(){if(blankets.length)emitLinge(null);if(lingeSection.lines.length||lingeSection.count||lingeSection.missingSubtotal){lingeSections.push({...lingeSection,subtotal:null});lingeSection={lines:[],movements:0,count:0,missing:false,missingSubtotal:false}}}
 function ignoreLingeMovement(amount){
  if(!amount)return;
  const u=ensureUnit();
  ignoredLingeMovements=round(ignoredLingeMovements+amount);
  ignoredLingeMovementsByUnit.set(u,round((ignoredLingeMovementsByUnit.get(u)||0)+amount));
 }
 function addMovement(amount,page){
  if(!amount)return;const u=ensureUnit();const dup=lines.find(l=>l.unite===u&&l.section==='mouvement');
  if(dup&&dup.montant===amount)return;
  lines.push(unitReview(base(page,{article:'Récapitulatif des mouvements',quantite:1,prix:amount,montant:amount,section:'mouvement',reference:priceMap.get('Récapitulatif des mouvements'),status:dup?'review':'verified',reason:dup?'Second récapitulatif de mouvements pour cette unité : vérifier':''})));
 }
 function resolveAwaiting(amount,page){
  if(awaiting.kind==='linge')emitLinge(amount,page);
  else if(awaiting.kind==='hsg')hsgSubtotal.set(ensureUnit(),amount);
  else addMovement(amount,page);
  awaiting=null;
 }
 function dropAwaiting(){if(awaiting?.kind==='linge'){emitLinge(null);lingeSection.missingSubtotal=true}if(awaiting?.kind==='mouv')warnings.push(`Montant du récapitulatif des mouvements introuvable pour ${ensureUnit()}`);awaiting=null}
 function newUnit(){if(awaiting)dropAwaiting();if(blankets.length)emitLinge(null);mode='articles';pending=null}

 pages.forEach((rows,pi)=>{const page=pi+1;
  for(const r of rows){const t=r.text;
   if(awaiting){
    const am=amountsOf(r);
    if(am.length&&(awaiting.kind!=='linge'||AMOUNT_PART.test(t))&&!ARTICLE_RX.test(t)&&!MOVEMENT_DETAIL_RX.test(t)&&!/Point de livraison|Abonnement/i.test(t)){resolveAwaiting(am.at(-1),page);continue}
    if(isSubtotal(t)||--awaiting.left<=0)dropAwaiting();
   }
   const sum=summaryRow(r);if(sum){if(!summary.has(sum.unit))summary.set(sum.unit,sum);continue}
   const pm=t.match(/Point de livraison\s*:\s*(\d+)/i);
   if(pm){
    if(pm[1]!==pdl||!unit){newUnit();pdl=pm[1];unit=pdlNames[pm[1]]||null}
    awaitName=true;const named=identifyUnit(t);if(named)unit=named;continue;
   }
   if(awaitName&&!amountsOf(r).length&&t.length<120&&!/Abonnement|Récapitulatif/i.test(t)){const named=identifyUnit(t);if(named){if(named!==unit)newUnit();unit=named;awaitName=false;continue}}
   if(/Abonnement\s+Linge/i.test(t)){awaitName=false;if(awaiting)dropAwaiting();if(family==='linge'||blankets.length)closeLinge();family='linge';mode='articles';pending=null;continue}
   if(/Abonnement\s+Habillement/i.test(t)){awaitName=false;if(awaiting)dropAwaiting();if(family==='linge'||blankets.length)closeLinge();family='hsg';mode='articles';pending=null;continue}
   if(/Récapitulatif des abonnements/i.test(t)){mode='recap';pending=null;continue}
   if(/Récapitulatif des mouvements/i.test(t)){mode='mouvement';pending=null;const am=amountsOf(r);if(am.length)addMovement(am.at(-1),page);else awaiting={kind:'mouv',left:3};continue}
   if(isSubtotal(t)){const am=amountsOf(r);const kind=family==='linge'?'linge':'hsg';
    if(am.length){awaiting={kind};resolveAwaiting(am.at(-1),page)}else awaiting={kind,left:3};continue}
   if(family==='linge'&&mode==='articles'&&/^(Retrait|Nouvelle demande|Livraison|Supplément)/i.test(t)){lingeSection.count++;const am=amountsOf(r);if(am.length){const value=am.at(-1);lingeSection.movements=round(lingeSection.movements+value);ignoreLingeMovement(value)}else lingeSection.missing=true;continue}
   if(mode!=='articles'||MOVEMENT_DETAIL_RX.test(t))continue;
   if(family==='linge'||(family===null&&BLANKET_RX.test(t))){const b=parseBlanket(r);if(b){ensureUnit();blankets.push({...b,page})}
    continue}
   const a=parseHabillement(r,pending);
   if(!a){continue}
   if(a.partial){pending=a.partial;continue}
   pending=null;
   lines.push(unitReview(base(page,{article:a.label.replace(/\s+/g,' '),taille:a.size,quantite:a.qty,prix:a.price,montant:a.amount,section:'habillement',reference:priceMap.get(a.label)})));
  }
 });
 if(awaiting)dropAwaiting();closeLinge();

 // Doublons évidents (même page, mêmes valeurs) et écart avec le calcul mensuel : information seulement.
 const seen=new Set();
 for(const l of lines){const key=[l.page,l.unite,l.article,l.taille,l.quantite,l.prix,l.montant,l.section].join('|');
  if(seen.has(key)){l.status='review';l.reason='Doublon possible sur la même page'}seen.add(key);
  if(l.section==='habillement'){const exp=round(l.quantite*l.prix*coefficient);if(Math.abs(exp-l.montant)>.03){l.note=`Info : calcul ${exp.toFixed(2)} € ≠ PDF ${l.montant.toFixed(2)} € (prorata ou mouvement possible) ; montant PDF conservé`;l.reason=l.reason||l.note}}}
 let lingeAllocation=null,lingeAllocationError=false;
 for(const section of lingeSections){
  const ls=section.lines,original=round(ls.reduce((s,l)=>s+l.montant,0)),net=round(original+section.movements),subtotal=section.subtotal;
  const control=()=>{for(const l of ls){l.lingeControlId=lingeControls.length;lingeControls.push({unite:l.unite,article:l.article,quantite:l.quantite,montant:l.montant})}};
  if(!section.count&&subtotal===null&&!section.missingSubtotal)continue;
  if(!section.count&&subtotal===original&&!section.missingSubtotal){control();continue}
  const products=new Set(ls.map(l=>JSON.stringify([l.article.toUpperCase(),l.prix])));
  const valid=section.count>0&&!section.missing&&!section.missingSubtotal&&subtotal!==null&&net>=0&&Math.abs(round(subtotal-net))<0.005&&ls.length>0&&(ls.length===1||products.size===1)&&ls.every(l=>l.status==='verified'&&BLANKET_RX.test(l.article)&&Number.isSafeInteger(l.quantite)&&l.quantite>0);
  if(valid){
   if(net===original){control();continue}
   const qty=ls.reduce((s,l)=>s+l.quantite,0),cents=Math.round(net*100);
   const shares=ls.map((l,i)=>{const exact=cents*l.quantite/qty,base=Math.floor(exact);return {l,i,base,remainder:exact-base}});
   let left=cents-shares.reduce((s,x)=>s+x.base,0);
   for(const x of [...shares].sort((a,b)=>b.remainder-a.remainder||a.i-b.i))if(left-->0)x.base++;
   const shared=new Set(ls.map(l=>l.unite)).size>1;
   for(const x of shares){x.l.originalMontant=x.l.montant;x.l.montant=x.base/100;x.l.sharedLingeAllocation=shared;x.l.note=`${shared?'Rateio entre unités':'Sous-total de la section'} Linge : montant article PDF ${x.l.originalMontant.toFixed(2)} € ; montant retenu ${x.l.montant.toFixed(2)} €.`}
   control();
   if(!lingeAllocation)lingeAllocation={original:0,movements:0,net:0,quantity:0,shared:false};
   lingeAllocation.original=round(lingeAllocation.original+original);lingeAllocation.movements=round(lingeAllocation.movements+section.movements);lingeAllocation.net=round(lingeAllocation.net+net);lingeAllocation.quantity+=qty;lingeAllocation.shared||=shared;
  }else{lingeAllocationError=true;warnings.push('Traitement Linge impossible : mouvements, articles ou sous-total de section incomplets ou incohérents.')}
 }
 return {lines,summary,hsgSubtotal,warnings,coefficient,ignoredLingeMovements,ignoredLingeMovementsByUnit,lingeAllocation,lingeAllocationError,lingeControls};
}

const sum=a=>round(a.reduce((s,v)=>s+v,0));

// Contrôles par unité et global, recalculables à tout moment à partir des lignes courantes.
export function validateInvoice(inv,target=inv.ht){
 const bySec=(u,secs)=>sum(inv.lines.filter(l=>l.unite===u&&secs.includes(l.section)).map(l=>Number(l.montant)||0));
 const unitNames=[...new Set([...inv.summary.keys(),...inv.lines.filter(l=>l.section!=='frais').map(l=>l.unite)])];
 const units=unitNames.map(u=>{
  const s=inv.summary.get(u);const ls=bySec(u,['linge']),hsg=bySec(u,['habillement','mouvement','ajustement']),extracted=round(ls+hsg);
  const c={unit:u,code:unitCode.get(u)||'',ls,hsg,extracted,expected:s?.total??null,expLs:s?.ls??null,expHsg:s?.hsg??null,diff:0,status:'nosummary',message:'Aucun total dans le récapitulatif : non contrôlé'};
  if(s){c.diff=round(s.total-extracted);
   const lsBad=s.ls!==null&&Math.abs(s.ls-ls)>TOLERANCE,hsgBad=s.hsg!==null&&Math.abs(s.hsg-hsg)>TOLERANCE;
   c.status=Math.abs(c.diff)<=TOLERANCE&&!lsBad&&!hsgBad?'ok':'diff';
   c.message=c.status==='ok'?'Conforme au récapitulatif':`Attendu ${s.total.toFixed(2)} € ; extrait ${extracted.toFixed(2)} € ; écart ${c.diff.toFixed(2)} € (${c.diff>0?'lignes manquantes possibles':c.diff<0?'doublons possibles':'ventilation LS / HSG différente'})`+(lsBad?` · LS attendu ${s.ls.toFixed(2)} / extrait ${ls.toFixed(2)}`:'')+(hsgBad?` · HSG attendu ${s.hsg.toFixed(2)} / extrait ${hsg.toFixed(2)}`:'')}
  const h=inv.hsgSubtotal?.get(u);if(h!==undefined&&Math.abs(h-hsg)>TOLERANCE)c.message+=` · Sous-total Habillement PDF ${h.toFixed(2)} € ≠ extrait ${hsg.toFixed(2)} €`;
  return c});
 const extracted=sum(inv.lines.filter(l=>l.affectsHT!==false).map(l=>Number(l.montant)||0));
 const extras=inv.header?.extras||[];const extrasTotal=round(sum(extras.map(e=>e.amount)));
 const diff=target?round(target-extracted):null;
 const ignoredLingeMovements=Number(inv.ignoredLingeMovements)||0;
 const lingeControlError=(inv.lingeControls||[]).some((expected,id)=>{const matches=inv.lines.filter(l=>l.lingeControlId===id);return matches.length!==1||['unite','article','quantite','montant'].some(key=>matches[0][key]!==expected[key])});
 const bad=units.filter(u=>u.status==='diff');
 const reconciled=!!target&&Math.abs(diff)<=TOLERANCE;
 const exportable=reconciled&&!inv.lingeAllocationError&&!lingeControlError&&!bad.length&&(inv.headerOk!==false)&&!inv.lines.some(l=>l.status==='bad'||l.status==='review');
 return {units,badUnits:bad,global:{expected:target||0,extracted,diff,ok:reconciled,ignoredLingeMovements,extras,extrasTotal},
  validated:reconciled&&!inv.lingeAllocationError&&!lingeControlError&&!bad.length&&(inv.headerOk!==false)&&!inv.lines.some(l=>l.status==='bad'),exportable,lingeControlError};
}

// Statuts initiaux : seules les unités qui ne se réconcilient pas sont signalées.
export function applyStatuses(inv){
 const v=validateInvoice(inv);
 const failing=new Set(v.badUnits.map(u=>u.unit));
 for(const l of inv.lines){if(l.status==='verified'&&failing.has(l.unite)){l.status='review';l.reason=(l.reason?l.reason+' · ':'')+'Unité non réconciliée avec le récapitulatif'}}
 if(!inv.summary.size&&!v.global.ok)for(const l of inv.lines)if(l.status==='verified'){l.status='review';l.reason=(l.reason?l.reason+' · ':'')+'Total global non réconcilié et aucun récapitulatif par unité : vérifier les unités, doublons et lignes manquantes'}
 return v;
}

export function buildInvoice(pages){
 const header=extractHeader(pages);const body=extractInvoice(pages);
 const invoiceUnits=[...new Set(body.lines.map(l=>l.unite))];
 const feeLines=header.extras.flatMap(e=>{
  if(!invoiceUnits.length)return [{unite:'Unité non identifiée',code:'',article:e.label,taille:'',quantite:1,prix:0,montant:e.amount,codeTva:e.codeTva,page:1,source:'pdf',section:'frais',affectsHT:e.affectsHT,status:'review',reason:'Frais global sans unité pour la répartition'}];
  const cents=Math.round(e.amount*100),sign=Math.sign(cents),absolute=Math.abs(cents),base=Math.floor(absolute/invoiceUnits.length),remainder=absolute%invoiceUnits.length;
  return invoiceUnits.map((unite,i)=>({unite,code:unitCode.get(unite)||'',article:e.label,taille:'',quantite:1,prix:0,montant:sign*(base+(i<remainder?1:0))/100,codeTva:e.codeTva,page:1,source:'pdf',section:'frais',affectsHT:e.affectsHT,...(header.avoir?{exportable:false}:{}),status:unitCode.has(unite)?'verified':'review',reason:`Frais répartis entre ${invoiceUnits.length} unités ; TVA 0 %`}));
 });
 const lines=[...body.lines,...feeLines].map(l=>l.section==='frais'?l:{...l,codeTva:taxCodeForRate(header.vatRate||20),...(header.avoir?{exportable:false}:{})});
 const inv={...body,lines,number:header.number,date:header.date,ht:header.ht,tva:header.tva,ttc:header.ttc,avoir:header.avoir,header,headerOk:header.ok,units:[...new Set(body.lines.map(x=>x.unite))],pages};
 inv.validation=applyStatuses(inv);return inv;
}

export function toCsv(lines){
 const rows=[['Unité','Code','Article','Taille','Quantité','PU HT','Montant HT','Confiance','Page','Motif','Code TVA'],...lines.filter(l=>l.exportable!==false).map(l=>[l.unite,l.code,l.article,l.taille,l.quantite,l.prix,l.montant,l.status,l.page,l.reason,l.codeTva||'001'])];
 return '\ufeff'+rows.map(r=>r.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(';')).join('\r\n');
}

const x3Category=line=>{
 const article=String(line.article||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
 if(line.section==='frais'||/FRAIS (?:DE RECOUVREMENT|D'IMPRESSION)/.test(article))return 'FRAIS';
 if(line.section==='mouvement'||/RECAPITULATIF DES MOUVEMENTS|TRANSPORT/.test(article))return 'TRANSPORT';
 if(/COUVERTURE/.test(article))return 'COUVERTURE';
 if(/BLOUSE/.test(article))return 'BLOUSE';
 if(/PANTALON|^PANT\./.test(article))return 'PANTALON';
 if(/TUNIQUE/.test(article))return /POP|POP LIFE/.test(article)?'TUNIQUE POP':/TRENDY/.test(article)?'TUNIQUE TRENDY':null;
 return null;
};

const frMonths=['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];
const centAmount=n=>(Math.round((Number(n)||0)*100)/100).toFixed(2);
const x3UnitPrice=n=>Number(n).toFixed(6);
const X3_MAX_ROUNDING_CENTS=5;

function x3Site(inv){
 const units=inv.units||[];
 const codes=units.map(u=>unitCode.get(u)).filter(Boolean);
 const gcs=units.some(u=>/GCS HELP/i.test(u));
 if(gcs)return {site:'GCSHF',description:'Tenues GCS HELP'};
 const regions=new Set();
 if(units.some(u=>/AIDER\s+[12]\b|AL[ÈE]S/i.test(u))||codes.some(c=>['U10','U25'].includes(c)))regions.add('nimes');
 if(codes.some(c=>['U22','U21','U19','U16','U09','U03','U15','U14','U13'].includes(c)))regions.add('narbonne');
 if(codes.some(c=>['SPH','U07-00-C2','U07-10','U26','U05','U02','U06','U12','U04'].includes(c)))regions.add('stcesaire');
 if(regions.size!==1)return {site:'SIEGE',description:'',error:regions.size?'A fatura contém unidades de regiões diferentes; a descrição do TXT não pode ser inferida.':'Região do site não identificada nas unidades da fatura.'};
 const month=String(inv.date||'').match(/^\d{8}$/);
 if(!month)return {site:'SIEGE',description:'',error:'Data da fatura inválida: impossível determinar o mês seguinte para a descrição.'};
 const date=new Date(Date.UTC(Number(inv.date.slice(0,4)),Number(inv.date.slice(4,6)),1));
 const next=frMonths[date.getUTCMonth()];
 const region=[...regions][0];
 return {site:'SIEGE',description:`Tenues Elis ${region==='nimes'?'Nimes':region==='narbonne'?'Narbonne':'St Cesaire'} ${next}`};
}

export function toX3Txt(inv,overrides={}){
 if(inv.avoir||String(overrides.avoir||'').trim().toLowerCase()==='true')return {text:'',errors:['Facture AVOIR : export Sage X3 désactivé.'],valid:false};
 const errors=[],warnings=[];
 const date=String(overrides.date??inv.date??'').replace(/\D/g,'');
 if(!/^\d{8}$/.test(date))errors.push('Date invalide : format AAAAMMJJ attendu.');
 const number=String(overrides.number??inv.number??'').trim();
 if(!number)errors.push('Número de fatura não identificado.');
 const ht=Number(String(overrides.ht??inv.ht??'').replace(',','.'));
 const tva=Number(String(overrides.tva??inv.tva??'').replace(',','.'));
 if(!Number.isFinite(ht)||ht<=0)errors.push('Total HT absent ou invalide.');
 if(!Number.isFinite(tva)||tva<0)errors.push('Total TVA absent ou invalide.');
 const site=x3Site({...inv,date});
 if(site.error)errors.push(site.error);
 const groups=new Map();
 const coefficient=Number(inv.coefficient);
 for(const line of inv.lines){
  if(line.exportable===false)continue;
  const category=x3Category(line);
  const code=category&&x3Products.find(([name])=>name===category)?.[1];
  const unit=line.code||unitCode.get(line.unite)||'';
  const tax=line.codeTva||'';
  if(!code){errors.push(`Article sans correspondance Sage X3 : ${line.article} (${line.unite}).`);continue}
  if(!unit){errors.push(`Code unité absent : ${line.unite}.`);continue}
  if(!['001','002','003','099'].includes(tax)){errors.push(`Code TVA Sage X3 absent ou non pris en charge : ${line.article} (${line.unite}).`);continue}
  if(line.status==='bad'||line.status==='review')errors.push(`Ligne à vérifier avant le TXT : ${line.article} / ${line.unite}.`);
  const qty=Number(line.quantite),amount=Number(line.montant);
  if(line.quantite==null||line.montant==null||String(line.quantite).trim()===''||String(line.montant).trim()===''||!Number.isSafeInteger(qty)||qty<=0||!Number.isFinite(amount)){errors.push(`Quantité ou montant invalide pour ${line.article} / ${line.unite}.`);continue}
  const isUniform=line.section==='habillement',weekly=Number(line.prix);
  const isBlanket=category==='COUVERTURE',monthlyPriced=isUniform||isBlanket;
  if(monthlyPriced&&(!Number.isFinite(weekly)||weekly<=0||!Number.isFinite(coefficient)||coefficient<=0)){errors.push(`Prix hebdomadaire ou coefficient manquant pour ${line.article} / ${line.unite}.`);continue}
  if(isBlanket&&amount<0){errors.push(`Montant négatif impossible pour la couverture ${line.article} / ${line.unite}.`);continue}
  if(monthlyPriced){
   const sourceAmount=isBlanket&&line.originalMontant!==undefined?Number(line.originalMontant):amount;
   const sourceDiff=Math.round((round(qty*weekly*coefficient)-round(sourceAmount))*100);
   if(Math.abs(sourceDiff)>X3_MAX_ROUNDING_CENTS)errors.push(`Ligne PDF ${line.article} / ${line.unite} : écart de ${centAmount(sourceDiff/100)} € supérieur à 0,05 €.`);
  }
  const key=JSON.stringify([line.unite,unit,code,tax,line.section,isUniform?weekly:line.section==='frais'?line.article:'']);
  const existing=groups.get(key);
  if(existing){existing.quantity+=qty;existing.amount=round(existing.amount+amount)}
  else groups.set(key,{unite:line.unite,unit,product:code,quantity:qty,amount,tax,weeklyPrice:weekly,isUniform});
 }
 if(!groups.size)errors.push('Aucune ligne Sage X3 reconnue.');
 const validation=Number.isFinite(ht)&&ht>0?validateInvoice(inv,ht):null;
 if(validation&&!validation.exportable)errors.push('Facture non réconciliée : corrigez les valeurs avant de générer le TXT.');
 if(validation?.lingeControlError)errors.push('Les lignes Linge ne correspondent plus aux sous-totaux vérifiés du PDF : réimportez la facture.');
 if(inv.lingeAllocationError)errors.push('Traitement Linge impossible : vérifier les mouvements et le sous-total PDF.');
 if(inv.lingeAllocation)warnings.push(`Sous-totaux Linge retenus : articles PDF ${centAmount(inv.lingeAllocation.original)} €, mouvements ${centAmount(inv.lingeAllocation.movements)} €, montant net ${centAmount(inv.lingeAllocation.net)} €.`+(inv.lingeAllocation.shared?' Les sections communes sont réparties entre unités selon les quantités.':''));
 const description=String(overrides.description||site.description).trim();
 if(!description)errors.push('Description de facture manquante.');
 for(const line of groups.values()){
  if(!(line.quantity>0)){errors.push(`Quantité invalide pour ${line.product} / ${line.unite}.`);continue}
  if(!Number.isInteger(line.quantity)){errors.push(`Quantité non entière pour ${line.product} / ${line.unite}.`);continue}
  if(line.isUniform){
   const calculated=round(line.quantity*line.weeklyPrice*coefficient);
   const diffCents=Math.round((calculated-round(line.amount))*100);
   if(Math.abs(diffCents)>X3_MAX_ROUNDING_CENTS)errors.push(`Montant PDF ${centAmount(line.amount)} € différent du calcul Sage ${centAmount(calculated)} € pour ${line.product} / ${line.unite} : écart supérieur à 0,05 €.`);
   else if(diffCents!==0)warnings.push(`${line.product} / ${line.unite} : écart d'arrondi ${centAmount(diffCents/100)} €, prix unitaire ajusté au montant PDF.`);
  }
  const unitPrice=Number(x3UnitPrice(line.amount/line.quantity));
  if(round(line.quantity*unitPrice)!==round(line.amount))errors.push(`Montant PDF ${centAmount(line.amount)} € différent du calcul Sage ${centAmount(round(line.quantity*unitPrice))} € pour ${line.product} / ${line.unite} : vérification nécessaire.`);
  line.unitPrice=unitPrice;
 }
 const exportedHT=round([...groups.values()].reduce((s,l)=>s+round(l.quantity*l.unitPrice),0));
 if(Number.isFinite(ht)&&exportedHT!==round(ht))errors.push(`Total des lignes TXT ${centAmount(exportedHT)} € différent du HT ${centAmount(ht)} €.`);
 if(inv.lingeAllocation){
  const rates={'001':0.20,'002':0.10,'003':0.055,'099':0},bases=new Map();
  for(const l of groups.values())bases.set(l.tax,round((bases.get(l.tax)||0)+round(l.quantity*l.unitPrice)));
  const estimatedTva=round([...bases].reduce((s,[tax,base])=>s+round(base*rates[tax]),0));
  if(estimatedTva!==round(tva))errors.push(`TVA calculée ${centAmount(estimatedTva)} € différente de la TVA PDF ${centAmount(tva)} € : vérifier les règles Sage.`);
 }
 const header=['E',site.site,'FASPS','',date,'1000001186','F01','4','1000001186',date,'VIR30',number,description,'EUR','1','FRA','1','',centAmount(ht),centAmount(ht),centAmount(tva),'SA','SC','RC','PRO','','','',''].join(';');
 const details=[...groups.values()].map((line,i)=>['L',String((i+1)*1000),line.product,String(line.quantity),line.unit,line.unitPrice===undefined?'':x3UnitPrice(line.unitPrice),'1',line.tax].join(';'));
 return {text:[header,...details,'L;'].join('\r\n'),errors,warnings,valid:errors.length===0};
}
