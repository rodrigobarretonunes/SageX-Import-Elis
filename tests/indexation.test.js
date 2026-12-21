import test from 'node:test';
import assert from 'node:assert/strict';
import * as PDFLib from 'pdf-lib';
import {codeError,makeIndexedPdf} from '../assets/indexation.js';

async function invoice(){
 const doc=await PDFLib.PDFDocument.create();
 doc.addPage([300,400]);doc.addPage([300,400]);
 const bytes=await doc.save();
 const page={getViewport:()=>({width:300,height:400,convertToPdfPoint:(x,y)=>[x,400-y]})};
 return {file:{arrayBuffer:async()=>bytes.slice().buffer},pdf:{getPage:async()=>page}};
}

test('codes de fichiers invalides et doublons sont refusés',()=>{
 assert.equal(codeError(' 123456 ',['654321']),'');
 for(const code of ['', '../secret', 'a/b', 'CON', 'test.', 'a\\b'])assert.notEqual(codeError(code),'',code);
 assert.match(codeError(' AbC ',['abc']),/déjà/);
});

test('PDF sans annotation reste inchangé',async()=>{
 const inv=await invoice(),original=await inv.file.arrayBuffer();
 assert.deepEqual(new Uint8Array(await makeIndexedPdf(inv,[],PDFLib)),new Uint8Array(original));
});

test('annotations sont écrites sur la bonne page sans modifier le PDF source',async()=>{
 const inv=await invoice(),original=await inv.file.arrayBuffer();
 const output=await makeIndexedPdf(inv,[{page:2,x:30,y:40,text:'Validé 123'}],PDFLib);
 const doc=await PDFLib.PDFDocument.load(output);
 assert.equal(doc.getPageCount(),2);
 assert.equal(doc.getPage(0).node.Contents(),undefined);
 assert.ok(doc.getPage(1).node.Contents());
 assert.deepEqual(new Uint8Array(await inv.file.arrayBuffer()),new Uint8Array(original));
});

test('annotation non représentable ou hors de page bloque le téléchargement',async()=>{
 const inv=await invoice();
 await assert.rejects(makeIndexedPdf(inv,[{page:1,x:295,y:40,text:'Trop long'}],PDFLib),/dépasse/);
 await assert.rejects(makeIndexedPdf(inv,[{page:1,x:30,y:40,text:'😀'}],PDFLib),/caractères non pris en charge/);
});

test('une page pivotée conserve la rotation visuelle de l’annotation',async()=>{
 const inv=await invoice();
 inv.pdf.getPage=async()=>({getViewport:()=>({width:400,height:300,convertToPdfPoint:(x,y)=>[y,x]})});
 const output=await makeIndexedPdf(inv,[{page:1,x:30,y:40,text:'Rotation'}],PDFLib);
 const doc=await PDFLib.PDFDocument.load(output);
 const contents=doc.getPage(0).node.Contents();
 const stream=doc.context.lookup(contents.get(0));
 const decoded=new TextDecoder().decode(PDFLib.decodePDFRawStream(stream).decode());
 const matrix=decoded.match(/^([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+) [-\d.]+ [-\d.]+ Tm$/m).slice(1).map(Number);
 assert.ok(Math.abs(matrix[0])<1e-10&&matrix[1]===1&&matrix[2]===-1&&Math.abs(matrix[3])<1e-10);
});
