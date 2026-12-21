import test from 'node:test';
import assert from 'node:assert/strict';
import {loadScript} from '../assets/load-script.js';

test('chargement partagé, erreur visible et nouvelle tentative possible',async()=>{
 const previousWindow=globalThis.window,previousDocument=globalThis.document;
 const scripts=[];
 globalThis.window={};
 globalThis.document={createElement:()=>({remove(){this.removed=true}}),head:{append:script=>scripts.push(script)}};
 try{
  const first=loadScript('/fake.js','FakeLibrary');
  assert.equal(first,loadScript('/fake.js','FakeLibrary'));
  scripts[0].onerror();
  await assert.rejects(first,/Chargement impossible/);
  assert.equal(scripts[0].removed,true);
  const retry=loadScript('/fake.js','FakeLibrary');
  assert.equal(scripts.length,2);
  window.FakeLibrary={ready:true};scripts[1].onload();
  assert.equal(await retry,window.FakeLibrary);
 }finally{globalThis.window=previousWindow;globalThis.document=previousDocument}
});
