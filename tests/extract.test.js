import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {buildInvoice,extractHeader,validateInvoice,toCsv,row,money} from '../assets/extract.js';
import {invoicePages,summaryPage,R,blanket,heading,hab,unitHead} from './fixtures.js';

const find=(inv,unit,section,article)=>inv.lines.filter(l=>l.unite===unit&&l.section===section&&(!article||l.article===article));
const build=()=>buildInvoice(invoicePages());

test('index.html charge un script dont tous les imports existent (sensible à la casse)',()=>{
 const root=path.resolve(import.meta.dirname,'..');
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
 const entry=html.match(/<script type="module" src="([^"]+)"/)[1];
 const seen=new Set();
 const visit=f=>{if(seen.has(f)||f.includes('vendor'))return;seen.add(f);assert.ok(fs.readdirSync(path.dirname(f)).includes(path.basename(f)),'fichier manquant : '+f);
  for(const m of fs.readFileSync(f,'utf8').matchAll(/(?:from\s*|import\()\s*'(\.[^']+)'/g))visit(path.resolve(path.dirname(f),m[1]))};
 visit(path.join(root,entry));
 for(const id of ['drop','files','cards','progress'])assert.ok(html.includes(`id="${id}"`));
});

test('en-tête : HT / TVA / TTC lus tels quels (facture 2612801-320410)',()=>{
 const pages=[[R([40,'Facture N° 2612801-320410'],[300,'Date de facture 30/10/2026']),
  R([40,'Taux TVA'],[200,'4 969,84'],[300,'20,00'],[400,'993,97'],[500,'5 963,81']),
  R([40,'Net à payer'],[500,'5 963,81'])]];
 const h=extractHeader(pages);
 assert.deepEqual([h.number,h.date,h.ht,h.tva,h.ttc,h.ok],['2612801-320410','20261030',4969.84,993.97,5963.81,true]);
});

test('en-tête : libellés Total HT / TVA / TTC, sans supposer que le plus grand montant est le HT',()=>{
 const h=extractHeader([[R([40,'Net à payer'],[500,'5 963,81']),R([40,'Total HT'],[500,'4 969,84']),R([40,'Total TVA'],[500,'993,97']),R([40,'Total TTC'],[500,'5 963,81'])]]);
 assert.deepEqual([h.ht,h.tva,h.ttc],[4969.84,993.97,5963.81]);
});

test('en-tête : métadonnées erronées ne priment pas sur le récapitulatif visible',()=>{
 const h=extractHeader([[R([40,'~ESKDOC~2612801-320410~FAC~2026-10-30~EUR~x~5963.81~1192.76~7156.57']),
  R([200,'4 969,84'],[300,'20,00'],[400,'993,97'],[500,'5 963,81'])]]);
 assert.deepEqual([h.ht,h.tva,h.ttc],[4969.84,993.97,5963.81]);assert.ok(h.warnings.length);
});

test('en-tête : métadonnées cohérentes utilisées si le texte ne donne rien',()=>{
 const h=extractHeader([[R([40,'~ESKDOC~2612801-320410~FAC~2026-10-30~EUR~x~4969.84~993.97~5963.81'])]]);
 assert.deepEqual([h.ht,h.tva,h.ttc,h.source],[4969.84,993.97,5963.81,'métadonnées PDF']);
});

test('en-tête : montants non fiables → à vérifier, rien d\'inventé',()=>{
 const h=extractHeader([[R([40,'Total HT'],[500,'5 963,81']),R([40,'Total TTC'],[500,'7 156,57'])]]);
 assert.equal(h.ok,false);assert.equal(h.ht,0);assert.ok(h.warnings.length);
});

test('couvertures : quantité courante et sous-total final (Clermont, Grabels UAD, Montpellier)',()=>{
 const inv=build();
 for(const [u,q,a,code] of [["AIDER - CLERMONT L'HERAULT",29,21.05,'U05'],['AIDER - GRABELS UAD',18,35.13,'U07-10'],['AIDER - MONTPELLIER FEMMES',100,217.40,'U02']]){
  const l=find(inv,u,'linge');assert.equal(l.length,1,u);
  assert.deepEqual([l[0].article,l[0].quantite,l[0].montant,l[0].code,l[0].prix],['COUVERTURE POLAIRE AIDER',q,a,code,0.5]);
 }
 assert.ok(inv.lines.every(l=>!/retrait/i.test(l.article)));
});

test('mouvements : une seule ligne par unité, quantité 1, montant du récapitulatif',()=>{
 const inv=build();const m=find(inv,'AIDER - MONTPELLIER FEMMES','mouvement');
 assert.equal(m.length,1);assert.deepEqual([m[0].article,m[0].quantite,m[0].montant],['Récapitulatif des mouvements',1,54.26]);
 assert.equal(find(inv,'AIDER - MONTPELLIER FEMMES','habillement').some(l=>l.montant<=0),false);
});

test('uniformes : montants PDF conservés, tailles et zéros initiaux préservés, continuation de page',()=>{
 const inv=build();const h=find(inv,'AIDER - MONTPELLIER FEMMES','habillement');
 assert.deepEqual(h.map(l=>l.taille),['M','XL','00','4X','3X']);
 const t=find(inv,"AIDER - CLERMONT L'HERAULT",'habillement');
 assert.deepEqual([t[0].article,t[0].taille,t[0].quantite,t[0].prix,t[0].montant,t[0].page],['Tunique F Trendy bl canard CP','L',21,0.39,35.61,2]);
 assert.deepEqual(t.map(l=>l.taille),['L','01','2X']);
 assert.equal(h.at(-1).page,3);assert.equal(h.at(-1).unite,'AIDER - MONTPELLIER FEMMES');
 assert.equal(find(inv,'AIDER - GRABELS UAD','habillement').length,1);
});

test('totaux par unité sans double comptage (Montpellier 940,74 ; Clermont 313,99)',()=>{
 const inv=build();const by=Object.fromEntries(inv.validation.units.map(u=>[u.unit,u]));
 assert.equal(by['AIDER - MONTPELLIER FEMMES'].extracted,940.74);
 assert.equal(by["AIDER - CLERMONT L'HERAULT"].extracted,313.99);
 assert.equal(by['AIDER - GRABELS UAD'].extracted,135.13);
 assert.ok(inv.validation.units.every(u=>u.status==='ok'));
});

test('facture complète réconciliée avec le HT du PDF',()=>{
 const inv=build();
 assert.deepEqual([inv.ht,inv.tva,inv.ttc],[1389.86,277.97,1667.83]);
 assert.equal(inv.validation.global.extracted,1389.86);assert.equal(inv.validation.global.ok,true);assert.equal(inv.validation.validated,true);
 assert.ok(inv.lines.every(l=>l.status==='verified'||l.note));
});

test('écart : seule l\'unité concernée est signalée, valeurs inchangées',()=>{
 const pages=invoicePages();
 pages[2]=pages[2].filter(r=>!r.text.startsWith('Tunique H Trendy blc PC 4X'));
 const inv=buildInvoice(pages);const bad=inv.validation.badUnits;
 assert.deepEqual(bad.map(u=>u.unit),['AIDER - MONTPELLIER FEMMES']);
 assert.equal(bad[0].diff,339.14);assert.match(bad[0].message,/manquantes/);
 assert.equal(inv.validation.validated,false);
 assert.ok(inv.lines.filter(l=>l.unite!=='AIDER - MONTPELLIER FEMMES').every(l=>l.status==='verified'||l.note));
 assert.equal(find(inv,'AIDER - MONTPELLIER FEMMES','linge')[0].montant,217.40);
});

test('doublon : écart négatif signalé comme doublon possible',()=>{
 const pages=invoicePages();const dup=pages[1].find(r=>r.text.startsWith('Pantalon mixte Trendy blc PC 01'));pages[1].splice(pages[1].indexOf(dup),0,dup);
 const inv=buildInvoice(pages);assert.match(inv.validation.badUnits[0].message,/doublons/);
});

test('sous-total Linge : crédit négatif, montant sur la ligne suivante, plusieurs articles à vérifier',()=>{
 const neg=buildInvoice([[...unitHead('218252',"AIDER - CLERMONT L'HERAULT"),R([40,'Abonnement Linge Service Mensuel']),blanket(2,'0,500','4,35'),R([40,'Sous total HT en EUR']),R([600,'-12,50'])]]);
 assert.equal(neg.lines[0].montant,-12.5);assert.equal(neg.lines[0].quantite,2);
 const multi=buildInvoice([[...unitHead('218252',"AIDER - CLERMONT L'HERAULT"),R([40,'Abonnement Linge Service Mensuel']),blanket(2,'0,500','4,35'),R([40,'COUVERTURE POLAIRE AIDER'],[400,'3'],[450,'3'],[520,'0,600'],[600,'7,83']),R([40,'Sous total HT en EUR'],[600,'12,18'])]]);
 assert.equal(multi.lines.length,1);assert.equal(multi.lines[0].montant,12.18);assert.equal(multi.lines[0].status,'review');
});

test('calcul mensuel : simple information, le sous-total PDF reste retenu',()=>{
 const l=build().lines.find(l=>l.unite==="AIDER - CLERMONT L'HERAULT"&&l.section==='linge');
 assert.equal(l.montant,21.05);assert.equal(l.status,'verified');assert.match(l.note,/63\.05|ajouts|prorata/);
 const ok=build().lines.find(l=>l.unite==='AIDER - MONTPELLIER FEMMES'&&l.section==='linge');assert.equal(ok.note,'');
});

test('unités partageant U02 restent distinctes',()=>{
 const inv=buildInvoice([[...unitHead('218254','AIDER - MONTPELLIER HOMMES'),R([40,'Abonnement Habillement Service Groupé Mensuel']),hab('Tunique H Trendy blc PC','L',10,'0,390','16,96')],[...unitHead('218253','AIDER - MONTPELLIER FEMMES'),hab('Tunique F Trendy bl canard CP','M',10,'0,390','16,96')]]);
 assert.deepEqual(inv.units,['AIDER - MONTPELLIER HOMMES','AIDER - MONTPELLIER FEMMES']);assert.ok(inv.lines.every(l=>l.code==='U02'));
});

test('récapitulatif des abonnements et sous-totaux ne deviennent pas des lignes',()=>{
 const inv=build();assert.ok(inv.lines.every(l=>!/Récapitulatif des abonnements|Sous total/i.test(l.article)));
});

test('pas de lignes reconnues : le total HT global ne peut pas être validé',()=>{
 const inv=buildInvoice([[R([40,'Texte quelconque'])]]);assert.equal(inv.lines.length,0);assert.equal(inv.validation.validated,false);
});

test('CSV : BOM UTF-8, séparateur point-virgule, colonnes existantes et code TVA',()=>{
 const csv=toCsv(build().lines);assert.ok(csv.startsWith('\ufeff"Unité";"Code";"Article";"Taille";"Quantité";"PU HT";"Montant HT";"Confiance";"Page";"Motif";"Code TVA"'));
 assert.ok(csv.includes('"AIDER - MONTPELLIER FEMMES";"U02";"Récapitulatif des mouvements";"";"1";"54.26";"54.26"'));
 assert.ok(csv.includes('"Récapitulatif des mouvements"')&&csv.endsWith('"001"'));
 assert.equal(money('−1.234,50'),-1234.5);
});

test('sous-total Linge unique pour toute la section : montant par unité reconstitué et confirmé',()=>{
 const adj=(l,a)=>R([40,l],[300,'01/10/2026'],[400,'4'],[520,'0,500'],[600,a]);
 const pages=[[
  R([40,'Abonnement Linge Service Mensuel Mois de Novembre 2026']),
  ...unitHead('218252',"AIDER - CLERMONT L'HERAULT"),
  blanket(29,'0,500','63,05'),adj('Retrait','-42,00'),
  ...unitHead('218059','AIDER - GRABELS UAD'),
  blanket(18,'0,500','39,13'),adj('Retrait','-4,00'),
  R([40,'Sous total HT en EUR'],[600,'56,18']),
 ]];
 const ls=buildInvoice(pages).lines.filter(l=>l.section==='linge');
 assert.deepEqual(ls.map(l=>[l.quantite,l.montant]),[[29,21.05],[18,35.13]]);
 assert.ok(ls.every(l=>/sous-total PDF 56.18/.test(l.reason)));
});

test('frais annexes : ligne distincte, code TVA 099 et HT contrôlé selon le montant facturé',()=>{
 const inv=buildInvoice([[
  R([40,'Facture N° 2603901-331578']),
  R([40,'4 969,84'],[300,'20,00'],[400,'993,97'],[500,'5 963,81']),
  R([40,'Montant EUR 602,72 DE FACTURE Hab. Service Groupé 468,93 Frais de recouvrement 40,00']),
  R([40,'Montant EUR 1.856,26 DE FACTURE Hab. Service Groupé 1.543,88 Frais impression papier 3,00']),
 ]]);
 const fees=inv.lines.filter(l=>l.section==='frais');
 assert.deepEqual(fees.map(l=>[l.article,l.montant,l.codeTva,l.affectsHT]),[
  ['Frais de recouvrement',40,'099',false],
  ["Frais d'impression",3,'099',true],
 ]);
 assert.equal(inv.validation.global.extracted,3);
 assert.ok(toCsv(fees).includes('"Frais de recouvrement"'));
 assert.ok(toCsv(fees).includes('"099"'));
});

test('avoir : tagué comme avoir, sans lignes exportables',()=>{
 const inv=buildInvoice([[R([40,'AVOIR N° 2612801-75076'])]]);
 assert.equal(inv.avoir,true);
 assert.ok(inv.lines.every(l=>l.exportable===false));
 assert.equal(toCsv(inv.lines).split('\r\n').length,1);
});

test('code TVA des lignes articles suit les taux 20 %, 10 % et 5,5 %',()=>{
 const invoiceAtRate=(rate,tva,ttc)=>buildInvoice([[
  ...unitHead('218253','AIDER - MONTPELLIER FEMMES'),
  R([40,'Abonnement Habillement Service Groupé Mensuel']),
  hab('Tunique F Trendy bl canard CP','L',1,'0,390','1,00'),
  R([200,'100,00'],[300,rate],[400,tva],[500,ttc]),
 ]]);
 assert.equal(invoiceAtRate('20,00','20,00','120,00').lines[0].codeTva,'001');
 assert.equal(invoiceAtRate('10,00','10,00','110,00').lines[0].codeTva,'002');
 assert.equal(invoiceAtRate('5,50','5,50','105,50').lines[0].codeTva,'003');
});
