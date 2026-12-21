import {toX3Txt} from './extract.js?v=20261221-7';

export function collectTxt(invoices){
 const entries=[],excluded=[],names=new Set();
 for(const inv of invoices){
  const fields=inv.fields||{};
  const result=toX3Txt(inv,fields);
  if(!result.valid){excluded.push({name:inv.name,errors:result.errors});continue}
  const number=String(fields.number??inv.number??'facture').trim();
  const base=(number.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').replace(/[. ]+$/,'')||'facture')+'_SAGE_X3';
  let name=base+'.txt',suffix=2;
  while(names.has(name.toLowerCase()))name=base+'_'+suffix+++'.txt';
  names.add(name.toLowerCase());entries.push({name,text:result.text});
 }
 return {entries,excluded};
}
