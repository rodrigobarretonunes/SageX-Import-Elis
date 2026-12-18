// Empreintes de texte représentatives (coordonnées x proches de la mise en page ELIS), PAS le PDF d'origine.
import {row} from '../assets/extract.js';
let y=0;const R=(...p)=>row(y+=12,...p);
const hab=(label,size,qty,price,amount)=>R([40,label],[290,size],[600,String(qty)],[690,price],[780,amount]);
const heading=()=>R([40,'Articles'],[290,'Taille'],[600,'Quantité'],[690,'Prix Unit.'],[780,'Montants']);
const blanket=(q,price,amount)=>R([40,'COUVERTURE POLAIRE AIDER'],[400,String(q)],[450,String(q)],[520,price],[600,amount]);
const unitHead=(pdl,name)=>[R([40,'Point de livraison : '+pdl]),R([40,name])];

export const summaryPage=()=>[
 R([40,'Récapitulatif de facturation par point de livraison']),
 R([40,'Point de livraison'],[300,'LS Montant HT'],[400,'HSG Montant HT'],[500,'Total Mt HT']),
 R([40,'218252'],[100,"AIDER - CLERMONT L'HERAULT"],[300,'21,05'],[400,'292,94'],[500,'313,99']),
 R([40,'218253'],[100,'AIDER - MONTPELLIER FEMMES'],[300,'217,40'],[400,'723,34'],[500,'940,74']),
 R([40,'218059'],[100,'AIDER - GRABELS UAD'],[300,'35,13'],[400,'100,00'],[500,'135,13']),
 R([40,'Coefficient de mensualisation'],[300,'4,348']),
 R([40,'Total HT'],[500,'1 389,86']),
 R([40,'Total TVA'],[500,'277,97']),
 R([40,'Net à payer'],[500,'1 667,83']),
];

export const detailPages=()=>[[
 ...unitHead('218252',"AIDER - CLERMONT L'HERAULT"),
 R([40,'Abonnement Linge Service Mensuel']),
 blanket(29,'0,500','63,05'),
 R([40,'Retrait'],[300,'01/10/2026'],[400,'4'],[520,'0,500'],[600,'-42,00']),
 R([40,'Sous total HT en EUR'],[600,'21,05']),
 R([40,'Abonnement Habillement Service Groupé Mensuel']),heading(),
 hab('Tunique F Trendy bl canard CP','L',21,'0,390','35,61'),
 hab('Pantalon mixte Trendy blc PC','01',40,'0,310','53,92'),
 hab('Tunique H Trendy blc PC','2X',120,'0,390','203,41'),
 R([40,'Récapitulatif des abonnements'],[780,'292,94']),
 R([40,'Sous total HT en EUR'],[780,'292,94']),
 ...unitHead('218253','AIDER - MONTPELLIER FEMMES'),
 R([40,'Abonnement Linge Service Mensuel']),
 blanket(100,'0,500','217,40'),
 R([40,'Sous total HT en EUR'],[600,'217,40']),
 R([40,'Abonnement Habillement Service Groupé Mensuel']),heading(),
 hab('Tunique F Trendy bl canard CP','M',100,'0,390','169,57'),
 hab('Blouse H ML Normandie Blc PC','XL',60,'0,320','83,48'),
],[
 heading(),
 hab('Pantalon mixte Trendy blc PC','00',50,'0,310','67,39'),
 hab('Tunique H Trendy blc PC','4X',200,'0,390','339,14'),
 hab('Pant. mixte Brest blanc PC','3X',2,'0,310','9,50'),
 R([40,'Récapitulatif des abonnements'],[780,'669,08']),
 R([40,'Tunique H Trendy blc PC Retrait'],[290,'L'],[600,'2'],[690,'0,390'],[780,'-3,39']),
 R([40,'Supplément'],[300,'05/10/2026'],[780,'30,00']),
 R([40,'Imput. usure prématurée'],[780,'27,65']),
 R([40,'Récapitulatif des mouvements'],[780,'54,26']),
 R([40,'Sous total HT en EUR'],[780,'723,34']),
 ...unitHead('218059','AIDER - GRABELS UAD'),
 R([40,'Abonnement Linge Service Mensuel']),
 blanket(18,'0,500','39,13'),
 R([40,'Retrait'],[400,'-4,00']),
 R([40,'Sous total HT en EUR'],[600,'35,13']),
 R([40,'Abonnement Habillement Service Groupé Mensuel']),heading(),
 hab('BLOUSE H MC NORMANDIE BLC PC','M',50,'0,460','100,00'),
 R([40,'Sous total HT en EUR'],[780,'100,00']),
]];

export const invoicePages=()=>[summaryPage(),...detailPages()];
export {R,blanket,hab,heading,unitHead};
