'use strict';
const test=require('node:test'); const assert=require('node:assert'); const fs=require('fs'); const path=require('path');
const B=require('../byok.js');
test('local providers no key: ollama lmstudio llamacpp custom-local',()=>{
 for(const id of ['ollama','lmstudio','llamacpp','local-custom']) assert.ok(B.providerById(id).local,id);
 assert.strictEqual(B.providerById('ollama').baseUrl,'http://localhost:11434/v1');
 assert.strictEqual(B.providerById('lmstudio').baseUrl,'http://localhost:1234/v1');
 assert.strictEqual(B.providerById('llamacpp').baseUrl,'http://localhost:8080/v1');
 for(const id of ['ollama','lmstudio','llamacpp']){
   const v=B.validateConfig({provider:id,baseUrl:B.providerById(id).baseUrl,model:'m',apiKey:''});
   assert.strictEqual(v.ok,true,id); assert.strictEqual(v.config.local,true);
 }
 assert.strictEqual(B.validateConfig({provider:'custom',baseUrl:'http://127.0.0.1:9999/v1',model:'m',apiKey:''}).ok,true);
 assert.strictEqual(B.validateConfig({provider:'openai',baseUrl:'https://api.openai.com/v1',model:'m',apiKey:''}).ok,false);
});
test('local chat sends no Authorization when no key',async()=>{
 const req=B.buildChatRequest({provider:'ollama',baseUrl:'http://localhost:11434/v1',model:'llama3.1',apiKey:''},[{role:'user',content:'hi'}]);
 assert.ok(!('Authorization' in req.options.headers));
 const f=async(url,opts)=>{assert.ok(!opts.headers.Authorization);return{ok:true,status:200,text:async()=>JSON.stringify({choices:[{message:{content:'OK'}}]})} };
 assert.strictEqual(await B.chat({provider:'lmstudio',baseUrl:'http://localhost:1234/v1',model:'m',apiKey:''},[],f),'OK');
});
test('detectLocal probes 11434/1234/8080 models list',async()=>{
 const seen=[];
 const f=async(url)=>{seen.push(url);
   if(url.includes('11434'))return{ok:true,status:200,text:async()=>JSON.stringify({data:[{id:'llama3.1'},{id:'qwen2.5'}]})};
   if(url.includes('1234'))return{ok:true,status:200,text:async()=>JSON.stringify({data:[{id:'local-model'}]})};
   throw new Error('refused');};
 const r=await B.detectLocal(f);
 assert.deepStrictEqual(seen,['http://localhost:11434/v1/models','http://localhost:1234/v1/models','http://localhost:8080/v1/models']);
 assert.deepStrictEqual(r[0].models,['llama3.1','qwen2.5']); assert.strictEqual(r[1].ok,true); assert.strictEqual(r[2].ok,false);
 assert.deepStrictEqual(B.parseModels({models:[{name:'a'}]}),['a']);
});
test('UI: local free no key vs cloud, detect, localhost security note',()=>{
 const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
 for(const t of ['mode-local','mode-cloud','byok-detect','Local model · free · no key','Detect local models','mixed content','EXE']) assert.ok(html.includes(t),t);
 const app=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');
 assert.ok(app.includes('isLocalConfig')); assert.ok(app.includes('detectLocal'));
});
