import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {buildInvoice,extractHeader,validateInvoice,toCsv,toX3Txt,row,money} from '../assets/extract.js';
import {invoicePages,summaryPage,R,blanket,heading,hab,unitHead} from './fixtures.js';

const find=(inv,unit,section,article)=>inv.lines.filter(l=>l.unite===unit&&l.section===section&&(!article||l.article===article));
const build=()=>buildInvoice(invoicePages());

test('index.html charge un script dont tous les imports existent (sensible à la casse)',()=>{
 const root=path.resolve(import.meta.dirname,'..');
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
 const entry=html.match(/<script type="module" src="([^"]+)"/)[1].split('?')[0];
 const seen=new Set();
 const visit=f=>{if(seen.has(f)||f.includes('vendor'))return;seen.add(f);assert.ok(fs.readdirSync(path.dirname(f)).includes(path.basename(f)),'fichier manquant : '+f);
  for(const m of fs.readFileSync(f,'utf8').matchAll(/(?:from\s*|import\()\s*'(\.[^']+)'/g))visit(path.resolve(path.dirname(f),m[1].split('?')[0]))};
 visit(path.join(root,entry));
 for(const id of ['drop','files','cards','progress','preview','exportX3'])assert.ok(html.includes(`id="${id}"`));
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

test('en-tête : prioriza a data junto ao número da fatura, não uma data posterior de movimento',()=>{
 const h=extractHeader([[
  R([40,'3901/218273 Client 2603901-331578 30/10/202614/12/2026']),
  R([40,'Retrait 01/10/2026 -154,00']),
 ]]);
 assert.equal(h.date,'20261030');
});

test('en-tête : montants non fiables → à vérifier, rien d\'inventé',()=>{
 const h=extractHeader([[R([40,'Total HT'],[500,'5 963,81']),R([40,'Total TTC'],[500,'7 156,57'])]]);
 assert.equal(h.ok,false);assert.equal(h.ht,0);assert.ok(h.warnings.length);
});

test('couvertures : quantités et sous-totaux individuels conservés',()=>{
 const inv=build();
 for(const [u,q,a,net,code] of [["AIDER - CLERMONT L'HERAULT",29,63.05,21.05,'U05'],['AIDER - GRABELS UAD',18,39.13,35.13,'U07-10'],['AIDER - MONTPELLIER FEMMES',100,217.40,217.40,'U02']]){
  const l=find(inv,u,'linge');assert.equal(l.length,1,u);
  assert.deepEqual([l[0].article,l[0].quantite,l[0].originalMontant??l[0].montant,l[0].montant,l[0].code,l[0].prix],['COUVERTURE POLAIRE AIDER',q,a,net,code,0.5]);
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

test('sous-totaux individuels : chaque unité correspond au récapitulatif',()=>{
 const inv=build();const by=Object.fromEntries(inv.validation.units.map(u=>[u.unit,u]));
 assert.equal(by['AIDER - MONTPELLIER FEMMES'].extracted,940.74);
 assert.equal(by["AIDER - CLERMONT L'HERAULT"].extracted,313.99);
 assert.equal(by['AIDER - GRABELS UAD'].extracted,135.13);
 assert.ok(inv.validation.units.every(u=>u.status==='ok'));
 assert.equal(inv.lingeAllocation.shared,false);
});

test('rateio réconcilie le total global',()=>{
 const inv=build();
 assert.deepEqual([inv.ht,inv.tva,inv.ttc],[1389.86,277.97,1667.83]);
 assert.equal(inv.validation.global.extracted,1389.86);assert.equal(inv.validation.global.diff,0);
 assert.equal(inv.validation.global.ok,true);assert.equal(inv.validation.validated,true);assert.equal(inv.validation.exportable,true);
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

test('sous-total Linge : conserver les montants article, sans créer de montant négatif ou ventilé',()=>{
 const neg=buildInvoice([[...unitHead('218252',"AIDER - CLERMONT L'HERAULT"),R([40,'Abonnement Linge Service Mensuel']),blanket(2,'0,500','4,35'),R([40,'Sous total HT en EUR']),R([600,'-12,50'])]]);
 assert.equal(neg.lines[0].montant,4.35);assert.equal(neg.lines[0].quantite,2);
 const multi=buildInvoice([[...unitHead('218252',"AIDER - CLERMONT L'HERAULT"),R([40,'Abonnement Linge Service Mensuel']),blanket(2,'0,500','4,35'),R([40,'COUVERTURE POLAIRE AIDER'],[400,'3'],[450,'3'],[520,'0,600'],[600,'7,83']),R([40,'Sous total HT en EUR'],[600,'12,18'])]]);
 assert.equal(multi.lines.length,2);assert.deepEqual(multi.lines.map(l=>l.montant),[4.35,7.83]);
});

test('calcul mensuel : contrôle le montant de la ligne article, indépendamment du sous-total net',()=>{
 const l=build().lines.find(l=>l.unite==="AIDER - CLERMONT L'HERAULT"&&l.section==='linge');
 assert.equal(l.originalMontant,63.05);assert.equal(l.status,'verified');assert.match(l.note,/Sous-total/);
 assert.equal(build().validation.global.diff,0);
 const ok=build().lines.find(l=>l.unite==='AIDER - MONTPELLIER FEMMES'&&l.section==='linge');assert.equal(ok.montant,217.40);assert.equal(ok.originalMontant,undefined);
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
 assert.deepEqual(ls.map(l=>[l.quantite,l.originalMontant,l.montant]),[[29,63.05,34.66],[18,39.13,21.52]]);
});

test('sections locales et commune : seul le sous-total commun est réparti',()=>{
 const inv=buildInvoice([[
  ...unitHead('218252',"AIDER - CLERMONT L'HERAULT"),R([40,'Abonnement Linge Service Mensuel']),
  blanket(2,'0,500','4,35'),R([40,'Retrait'],[600,'-1,00']),R([40,'Sous total HT en EUR'],[600,'3,35']),
  R([40,'Abonnement Linge Service Mensuel']),
  ...unitHead('218273','AIDER PERPIGNAN - U22'),blanket(2,'0,500','4,35'),R([40,'Retrait'],[600,'-3,00']),
  ...unitHead('218278','AIDER LE BOULOU - U21'),blanket(4,'0,500','8,70'),R([40,'Sous total HT en EUR'],[600,'10,05']),
 ]]);
 assert.equal(inv.lingeAllocationError,false);
 assert.deepEqual(inv.lines.map(l=>[l.quantite,l.montant,l.sharedLingeAllocation]),[[2,3.35,false],[2,3.35,true],[4,6.70,true]]);
});

test('sous-totaux locaux incohérents ne se compensent pas entre sections',()=>{
 const pages=invoicePages();
 const first=pages[1].findIndex(r=>r.text.includes('Sous total HT en EUR')&&r.text.includes('21,05'));
 const last=pages[2].findIndex(r=>r.text.includes('Sous total HT en EUR')&&r.text.includes('35,13'));
 pages[1][first]=R([40,'Sous total HT en EUR'],[600,'22,05']);
 pages[2][last]=R([40,'Sous total HT en EUR'],[600,'34,13']);
 const inv=buildInvoice(pages);
 assert.equal(inv.lingeAllocationError,true);
 assert.equal(toX3Txt(inv).valid,false);
});

test('sous-total manquant ne peut pas être associé à la section suivante',()=>{
 const inv=buildInvoice([[
  R([40,'Abonnement Linge Service Mensuel']),
  ...unitHead('218273','AIDER PERPIGNAN - U22'),blanket(2,'0,500','4,35'),
  R([40,'Retrait'],[600,'-1,00']),R([40,'Sous total HT en EUR']),
  ...unitHead('218278','AIDER LE BOULOU - U21'),blanket(4,'0,500','8,70'),
  R([40,'Sous total HT en EUR'],[600,'12,05']),
 ]]);
 assert.equal(inv.lingeAllocationError,true);
 assert.equal(toX3Txt(inv).valid,false);
});

test('modifications ou suppressions de lignes ne peuvent pas masquer les sous-totaux contrôlés',()=>{
 const inv=build();
 const first=find(inv,"AIDER - CLERMONT L'HERAULT",'linge')[0];
 const second=find(inv,'AIDER - MONTPELLIER FEMMES','linge')[0];
 first.montant+=1;second.montant-=1;
 assert.equal(validateInvoice(inv).lingeControlError,true);
 assert.equal(validateInvoice(inv).exportable,false);
 const another=build();
 another.lines.splice(another.lines.findIndex(l=>l.section==='linge'),1);
 assert.equal(validateInvoice(another).lingeControlError,true);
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

test('TXT Sage X3 : entête fixe, regroupement des articles, CRLF et ligne finale L;',()=>{
 const inv=buildInvoice([[
  R([40,'Facture N° 2603901-331578 Date de facture 30/10/2026']),
  R([40,'11,14'],[300,'20,00'],[400,'2,23'],[500,'13,37']),
  R([40,'Abonnement Habillement Service Groupé Mensuel']),
  ...unitHead('218253','AIDER - MONTPELLIER FEMMES'),
  hab('Tunique F MC Pop Life blc can navy','S',2,'0,370','3,22'),
  hab('Tunique H MC Pop Life blc bleucan','M',3,'0,370','4,83'),
  hab('Blouse H ML Normandie Blc PC','01',1,'0,320','1,39'),
  ...unitHead('218254','AIDER - MONTPELLIER HOMMES'),
  hab('Tunique H Trendy blc PC','L',1,'0,390','1,70'),
 ]]);
 const result=toX3Txt(inv);
 assert.equal(result.valid,true,result.errors.join('; '));
 const lines=result.text.split('\r\n');
 assert.equal(lines.length,5);
 assert.equal(lines[0],'E;SIEGE;FASPS;;20261030;1000001186;F01;4;1000001186;20261030;VIR30;2603901-331578;Tenues Elis St Cesaire Novembre;EUR;1;FRA;1;;11.14;11.14;2.23;SA;SC;RC;PRO;;;;');
 assert.deepEqual(lines.slice(1),[
  'L;1000;A001739;5;U02;1.610000;1;001',
  'L;2000;A001433;1;U02;1.390000;1;001',
  'L;3000;A001432;1;U02;1.700000;1;001',
  'L;',
 ]);
 assert.equal(result.text.endsWith('\r\n'),false);
});

test('TXT Sage X3 : Bouzigues regroupe les blouses non consécutives au montant du PDF',()=>{
 const inv=buildInvoice([[
  R([40,'Facture N° 2603901-331578 Date de facture 30/10/2026']),
  R([40,'16,99'],[300,'20,00'],[400,'3,40'],[500,'20,39']),
  R([40,'Abonnement Habillement Service Groupé Mensuel']),
  ...unitHead('218380','AIDER - BOUZIGUES'),
  hab('Blouse H ML Normandie Blc PC','00',3,'0,320','4,17'),
  hab('Blouse H ML Normandie Blc PC','04',3,'0,320','4,17'),
  hab('Tunique F Trendy bl canard CP','L',1,'0,390','1,70'),
  hab('Blouse H ML Normandie Blc PC','02',2,'0,320','2,78'),
  hab('Blouse H ML Normandie Blc PC','01',3,'0,320','4,17'),
 ]]);
 const result=toX3Txt(inv);
 assert.equal(result.valid,true,result.errors.join('; '));
 const lines=result.text.split('\r\n').slice(1,-1);
 assert.deepEqual(lines,[
  'L;1000;A001433;11;U04;1.390000;1;001',
  'L;2000;A001432;1;U04;1.700000;1;001',
 ]);
 assert.equal(Math.round(11*Number(lines[0].split(';')[5])*100),1529);
 assert.ok(result.warnings.some(w=>w.includes('A001433')&&w.includes('0.01')));
});

test('TXT Sage X3 : coefficient du PDF et prix hebdomadaire propres à chaque ligne',()=>{
 const inv=buildInvoice([[
  R([40,'Facture N° 2603901-331578 Date de facture 30/10/2026']),
  R([40,'3,00'],[300,'20,00'],[400,'0,60'],[500,'3,60']),
  R([40,'Coefficient de mensualisation entre prix et montants 5,000']),
  R([40,'Abonnement Habillement Service Groupé Mensuel']),
  ...unitHead('218380','AIDER - BOUZIGUES'),
  hab('Blouse H ML Normandie Blc PC','00',1,'0,200','1,00'),
  hab('Blouse H ML Normandie Blc PC','01',1,'0,400','2,00'),
 ]]);
 const result=toX3Txt(inv);
 assert.equal(result.valid,true,result.errors.join('; '));
 assert.ok(result.text.includes('L;1000;A001433;1;U04;1.000000;1;001'));
 assert.ok(result.text.includes('L;2000;A001433;1;U04;2.000000;1;001'));
 inv.lines[0].prix=0;
 assert.ok(toX3Txt(inv).errors.some(e=>e.includes('Prix hebdomadaire ou coefficient manquant')));
});

test('TXT Sage X3 : unités différentes partageant un code restent distinctes',()=>{
 const inv=buildInvoice([[
  R([40,'Facture N° 2603901-331578 Date de facture 30/10/2026']),
  R([40,'2,78'],[300,'20,00'],[400,'0,56'],[500,'3,34']),
  R([40,'Abonnement Habillement Service Groupé Mensuel']),
  ...unitHead('218253','AIDER - MONTPELLIER FEMMES'),
  hab('Blouse H ML Normandie Blc PC','00',1,'0,320','1,39'),
  ...unitHead('218254','AIDER - MONTPELLIER HOMMES'),
  hab('Blouse H ML Normandie Blc PC','00',1,'0,320','1,39'),
 ]]);
 const result=toX3Txt(inv);
 assert.equal(result.valid,true,result.errors.join('; '));
 assert.deepEqual(result.text.split('\r\n').slice(1,-1),[
  'L;1000;A001433;1;U02;1.390000;1;001',
  'L;2000;A001433;1;U02;1.390000;1;001',
 ]);
});

test('TXT Sage X3 bloque si le calcul mensuel diffère du montant PDF',()=>{
 const inv=buildInvoice([[
  R([40,'Facture N° 2603901-331578 Date de facture 30/10/2026']),
  R([40,'4,00'],[300,'20,00'],[400,'0,80'],[500,'4,80']),
  R([40,'Abonnement Habillement Service Groupé Mensuel']),
  ...unitHead('218380','AIDER - BOUZIGUES'),
  hab('Blouse H ML Normandie Blc PC','00',3,'0,320','4,00'),
 ]]);
 const result=toX3Txt(inv);
 assert.equal(result.valid,false);
 assert.ok(result.errors.some(e=>e.includes('écart')&&e.includes('0,05')));
});

test('TXT Sage X3 : limite de cinq centimes dans les deux sens',()=>{
 const inv=buildInvoice([[
  R([40,'Facture N° 2603901-331578 Date de facture 30/10/2026']),
  R([40,'4,17'],[300,'20,00'],[400,'0,83'],[500,'5,00']),
  R([40,'Abonnement Habillement Service Groupé Mensuel']),
  ...unitHead('218380','AIDER - BOUZIGUES'),
  hab('Blouse H ML Normandie Blc PC','00',3,'0,320','4,17'),
 ]]);
 for(const [amount,allowed] of [[4.12,true],[4.22,true],[4.11,false],[4.23,false]]){
  inv.lines[0].montant=amount;inv.ht=amount;
  const result=toX3Txt(inv);
  assert.equal(result.valid,allowed,`${amount}: ${result.errors.join('; ')}`);
  if(allowed){assert.equal(Math.round(Number(result.text.split('\r\n')[1].split(';')[5])*300),Math.round(amount*100));assert.ok(result.warnings.length)}
 }
});

test('TXT Sage X3 : écarts de lignes opposés ne masquent pas un problème',()=>{
 const inv=buildInvoice([[
  R([40,'Facture N° 2603901-331578 Date de facture 30/10/2026']),
  R([40,'8,34'],[300,'20,00'],[400,'1,67'],[500,'10,01']),
  R([40,'Abonnement Habillement Service Groupé Mensuel']),
  ...unitHead('218380','AIDER - BOUZIGUES'),
  hab('Blouse H ML Normandie Blc PC','00',3,'0,320','4,23'),
  hab('Blouse H ML Normandie Blc PC','01',3,'0,320','4,11'),
 ]]);
 const result=toX3Txt(inv);
 assert.equal(result.valid,false);
 assert.equal(result.errors.filter(e=>e.includes('Ligne PDF')).length,2);
});

test('TXT Sage X3 : couverture utilise le montant net réparti',()=>{
 const inv=buildInvoice([[
  R([40,'Facture N° 2603901-331578 Date de facture 30/10/2026']),
  R([40,'21,05'],[300,'20,00'],[400,'4,21'],[500,'25,26']),
  ...unitHead('218252',"AIDER - CLERMONT L'HERAULT"),
  R([40,'Abonnement Linge Service Mensuel']),
  blanket(29,'0,500','63,05'),
  R([40,'Retrait'],[600,'-42,00']),
  R([40,'Sous total HT en EUR'],[600,'21,05']),
 ]]);
 const result=toX3Txt(inv);
 assert.equal(result.valid,true,result.errors.join('; '));
 assert.ok(result.text.includes('L;1000;A000820;29;U05;0.725862;1;001'));
 assert.ok(result.warnings.some(w=>w.includes('Sous-totaux Linge')));
});

test('TXT Sage X3 : rateio bloque sans sous-total Linge même si le total global correspond',()=>{
 const inv=buildInvoice([[
  R([40,'Facture N° 2603901-331578 Date de facture 30/10/2026']),
  R([40,'9,05'],[300,'20,00'],[400,'1,81'],[500,'10,86']),
  R([40,'Abonnement Linge Service Mensuel']),
  ...unitHead('218273','AIDER PERPIGNAN - U22'),
  blanket(25,'0,500','54,35'),
  R([40,'Retrait'],[600,'-154,00']),
  ...unitHead('218278','AIDER LE BOULOU - U21'),
  blanket(50,'0,500','108,70'),
 ]]);
 const result=toX3Txt(inv);
 assert.equal(result.valid,false);
 assert.ok(result.errors.some(e=>e.includes('Traitement Linge impossible')));
 assert.equal(inv.lines.find(l=>l.unite==='AIDER PERPIGNAN - U22'&&l.section==='linge').montant,54.35);
 assert.equal(inv.ignoredLingeMovements,-154);
 assert.equal(inv.validation.global.extracted,163.05);
 assert.equal(inv.validation.global.diff,-154);
});

test('rateio proportionnel conserve les quantités, les centimes et le HT des lignes TXT',()=>{
 const inv=buildInvoice([[
  R([40,'Facture N° 2603901-331578 Date de facture 30/10/2026']),
  R([40,'9,05'],[300,'20,00'],[400,'1,81'],[500,'10,86']),
  R([40,'Abonnement Linge Service Mensuel']),
  ...unitHead('218273','AIDER PERPIGNAN - U22'),blanket(25,'0,500','54,35'),
  R([40,'Retrait'],[600,'-154,00']),
  ...unitHead('218278','AIDER LE BOULOU - U21'),blanket(50,'0,500','108,70'),
  R([40,'Sous total HT en EUR'],[600,'9,05']),
 ]]);
 const result=toX3Txt(inv);
 assert.equal(result.valid,true,result.errors.join('; '));
 assert.deepEqual(inv.lines.map(l=>[l.quantite,l.originalMontant,l.montant]),[[25,54.35,3.02],[50,108.7,6.03]]);
 const details=result.text.split('\r\n').slice(1,-1).map(l=>l.split(';'));
 assert.deepEqual(details.map(l=>Number(l[3])),[25,50]);
 assert.equal(Math.round(details.reduce((s,l)=>s+Math.round(Number(l[3])*Number(l[5])*100),0)),905);
 assert.ok(result.warnings.some(w=>w.includes('-154.00')));
 assert.equal(toX3Txt(inv,{tva:'1.80'}).valid,false);
});

test('rateio bloque mouvements incomplets, sous-total incohérent, négatif ou tarifs différents',()=>{
 const make=(movement,subtotal,price='0,500',amount='108,70')=>buildInvoice([[
  R([40,'Facture N° 2603901-331578 Date de facture 30/10/2026']),
  R([40,'9,05'],[300,'20,00'],[400,'1,81'],[500,'10,86']),
  R([40,'Abonnement Linge Service Mensuel']),
  ...unitHead('218273','AIDER PERPIGNAN - U22'),blanket(25,'0,500','54,35'),
  movement,
  ...unitHead('218278','AIDER LE BOULOU - U21'),blanket(50,price,amount),
  R([40,'Sous total HT en EUR'],[600,subtotal]),
 ]]);
 for(const inv of [
  make(R([40,'Retrait']), '9,05'),
  make(R([40,'Retrait'],[600,'-154,00']), '9,04'),
  make(R([40,'Retrait'],[600,'-200,00']), '-36,95'),
  make(R([40,'Retrait'],[600,'-154,00']), '30,79','0,600','130,44'),
 ]){
  assert.equal(inv.lingeAllocation,null);
  assert.ok(toX3Txt(inv).errors.some(e=>e.includes('Traitement Linge impossible')));
 }
});

test('TXT Sage X3 bloque une couverture si son prix hebdomadaire ne correspond pas au montant PDF',()=>{
 const inv=buildInvoice([[
  R([40,'Facture N° 2603901-331578 Date de facture 30/10/2026']),
  R([40,'4,50'],[300,'20,00'],[400,'0,90'],[500,'5,40']),
  R([40,'Abonnement Linge Service Mensuel']),
  ...unitHead('218273','AIDER PERPIGNAN - U22'),
  blanket(2,'0,500','4,50'),
 ]]);
 const result=toX3Txt(inv);
 assert.equal(result.valid,false);
 assert.ok(result.errors.some(e=>e.includes('Ligne PDF')&&e.includes('-0.15')));
});

test('TXT Sage X3 : seuil de 0,05 € pour couvertures et prix hebdomadaire lu sur le PDF',()=>{
 for(const [amount,allowed] of [['5,17',true],['5,27',true],['5,16',false],['5,28',false]]){
  const ht=Number(amount.replace(',','.')),tax=Math.round(ht*20)/100;
  const fr=n=>n.toFixed(2).replace('.',',');
  const inv=buildInvoice([[
   R([40,'Facture N° 2603901-331578 Date de facture 30/10/2026']),
   R([40,amount],[300,'20,00'],[400,fr(tax)],[500,fr(ht+tax)]),
   R([40,'Abonnement Linge Service Mensuel']),
   ...unitHead('218273','AIDER PERPIGNAN - U22'),
   blanket(2,'0,600',amount),
  ]]);
  const result=toX3Txt(inv);
  assert.equal(result.valid,allowed,`${amount}: ${result.errors.join('; ')}`);
  if(allowed)assert.ok(result.text.includes(`L;1000;A000820;2;U22;${(inv.ht/2).toFixed(6)};1;001`));
 }
});

test('TXT Sage X3: despesas globais repartidas igualmente entre unidades e linhas mantidas distintas',()=>{
 const inv=buildInvoice([[
  R([40,'Facture N° 2605101-602289 Date de facture 30/10/2026']),
  R([40,'6,40'],[300,'20,00'],[400,'1,28'],[500,'7,68']),
  R([40,'Frais impression papier 3,00']),
  R([40,'Frais de recouvrement 40,00']),
  R([40,'Abonnement Habillement Service Groupé Mensuel']),
  ...unitHead('218252','AIDER 1'),
  hab('Tunique F Trendy bl canard CP','L',1,'0,390','1,70'),
  ...unitHead('218059','AIDER 2'),
  hab('Tunique H Trendy blc PC','L',1,'0,390','1,70'),
 ]]);
 const feeLines=inv.lines.filter(l=>l.section==='frais');
 assert.deepEqual(feeLines.map(l=>[l.unite,l.article,l.montant,l.codeTva]),[
  ['AIDER 1',"Frais d'impression",1.5,'099'],
  ['AIDER 2',"Frais d'impression",1.5,'099'],
  ['AIDER 1','Frais de recouvrement',20,'099'],
  ['AIDER 2','Frais de recouvrement',20,'099'],
 ]);
 const result=toX3Txt(inv);
 assert.equal(result.valid,false);
 assert.ok(result.errors.some(e=>e.includes('Total des lignes TXT 46.40')));
 const lines=result.text.split('\r\n');
 assert.equal(lines[0].split(';')[1],'SIEGE');
 assert.equal(lines[0].split(';')[12],'Tenues Elis Nimes Novembre');
 assert.ok(lines.includes('L;3000;A000821;1;U10;1.500000;1;099'));
 assert.ok(lines.includes('L;5000;A000821;1;U10;20.000000;1;099'));
 assert.ok(lines.some(l=>l.includes(';U25;1.500000;1;099')));
 assert.ok(lines.some(l=>l.includes(';U25;20.000000;1;099')));
});

test('TXT Sage X3: GCSHF, descrição sem mês e AVOIR sempre bloqueado',()=>{
 const inv=buildInvoice([[
  R([40,'Facture N° 2612801-316009 Date de facture 25/09/2026']),
  R([40,'1,70'],[300,'20,00'],[400,'0,34'],[500,'2,04']),
  ...unitHead('218574','GCS HELP - FEMMES'),
  R([40,'Abonnement Habillement Service Groupé Mensuel']),
  hab('Tunique F Trendy bl canard CP','L',1,'0,390','1,70'),
 ]]);
 const result=toX3Txt(inv);
 assert.equal(result.valid,true,result.errors.join('; '));
 assert.equal(result.text.split('\r\n')[0].split(';')[1],'GCSHF');
 assert.equal(result.text.split('\r\n')[0].split(';')[12],'Tenues GCS HELP');
 inv.avoir=true;
 assert.equal(toX3Txt(inv).valid,false);
});

test('TXT Sage X3: mouvements viram transport, Pant. é pantalon e artigo sem mapping bloqueia',()=>{
 const inv=build();
 const result=toX3Txt(inv,{number:'2612801-320410'});
 assert.ok(result.text.includes('A001434'));
 assert.ok(result.text.includes('A001431'));
 assert.equal(result.valid,false);
 assert.ok(result.errors.some(e=>e.includes('Montant PDF')));
 inv.lines.push({...inv.lines[0],article:'Doudoune inconnue',quantite:1,montant:0,status:'verified'});
 const invalid=toX3Txt(inv,{number:'2612801-320410'});
 assert.equal(invalid.valid,false);
 assert.ok(invalid.errors.some(e=>e.includes('sans correspondance Sage X3')));
});
