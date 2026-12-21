import test from 'node:test';
import assert from 'node:assert/strict';
import {buildInvoice,toX3Txt} from '../assets/extract.js';
import {collectTxt} from '../assets/bulk-txt.js';
import {R,hab,unitHead} from './fixtures.js';

function invoice(name){
 const inv=buildInvoice([[
  R([40,'Facture N° 2603901-331578 Date de facture 30/10/2026']),
  R([40,'4,17'],[300,'20,00'],[400,'0,83'],[500,'5,00']),
  R([40,'Abonnement Habillement Service Groupé Mensuel']),
  ...unitHead('218380','AIDER - BOUZIGUES'),
  hab('Blouse H ML Normandie Blc PC','00',3,'0,320','4,17'),
 ]]);
 inv.name=name;inv.fields={};return inv;
}

test('ZIP TXT utilise les champs sauvegardés et exclut avoir et erreurs sans perdre les doublons',()=>{
 const a=invoice('a.pdf'),b=invoice('b.pdf'),credit=invoice('avoir.pdf'),invalid=invoice('invalid.pdf');
 a.fields={number:'CORRIGE',description:'Libellé modifié'};
 b.fields={number:'CORRIGE'};
 credit.avoir=true;invalid.fields={ht:'0'};
 const {entries,excluded}=collectTxt([a,b,credit,invalid]);
 assert.deepEqual(entries.map(e=>e.name),['CORRIGE_SAGE_X3.txt','CORRIGE_SAGE_X3_2.txt']);
 assert.equal(entries[0].text,toX3Txt(a,a.fields).text);
 assert.ok(entries[0].text.includes(';CORRIGE;Libellé modifié;'));
 assert.deepEqual(excluded.map(e=>e.name),['avoir.pdf','invalid.pdf']);
 assert.ok(excluded.every(e=>e.errors.length));
});
