export const unitPairs=[['AIDER - GRABELS PHARMACIE','SPH'],['AIDER - GRABELS ADMINISTRATIF','U07-00-C2'],['AIDER - GRABELS UAD','U07-10'],['AIDER - ST JEAN DE VEDAS - FEMMES','U26'],['AIDER - ST JEAN DE VEDAS - HOMMES','U26'],["AIDER - CLERMONT L'HERAULT",'U05'],['AIDER - MONTPELLIER FEMMES','U02'],['AIDER - MONTPELLIER HOMMES','U02'],['AIDER - MONTPELLIER UDM FEMMES','U02'],['AIDER - MONTPELLIER UDM HOMMES','U02'],['AIDER - ORIENTATION FEMMES','U02'],['AIDER - ORIENTATION HOMMES','U02'],['AIDER - GANGES','U06'],['AIDER - NIMES','U12'],['AIDER - BOUZIGUES','U04'],['GCS HELP - FEMMES','1000000849'],['GCS HELP - HOMMES','1000000849'],['AIDER PERPIGNAN - U22','U22'],['AIDER LE BOULOU - U21','U21'],['AIDER ELNE - U19','U19'],['AIDER TREBES - U16','U16'],['AIDER VILLENEUVE - U09','U09'],['AIDER BEDARIEUX - U03','U03'],['AIDER MONTREDON - U15','U15'],['AIDER LIMOUX - U14','U14'],['AIDER CARCASSONNE','U13'],['AIDER 1','U10'],['AIDER 2','U25']];
export const tariffs=[['BLOUSE H MC NORMANDIE BLC PC',.32],['Blouse H ML Normandie Blc PC',.32],['Pant. mixte Brest blanc PC',.31],['Pantalon mixte Trendy bl canard CP',.31],['Pantalon mixte Trendy blc PC',.31],['Tunique F MC Pop Life blc can navy',.37],['Tunique F Trendy bl canard CP',.37],['Tunique H MC Pop Life blc bleucan',.37],['Tunique H MC Pop Life blc navy',.37],['Tunique H Trendy bl canard CP',.39],['Tunique H Trendy blc PC',.39],['COUVERTURE POLAIRE AIDER',.6],['Récapitulatif des mouvements',0]];
export const x3Products=[
 ['COUVERTURE','A000820'],
 ['BLOUSE','A001433'],
 ['TUNIQUE TRENDY','A001432'],
 ['PANTALON','A001431'],
 ['TUNIQUE POP','A001739'],
 ['TRANSPORT','A001434'],
 ['FRAIS','A000821'],
];
export const unitCode=new Map(unitPairs);export const priceMap=new Map(tariffs);
export const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[’‘]/g,"'").replace(/\s+/g,' ').trim().toUpperCase();
export const names=unitPairs.map(x=>x[0]);
export function identifyUnit(text){const n=norm(text);let found=names.filter(x=>n.includes(norm(x)));found.sort((a,b)=>b.length-a.length);return found[0]||null}
