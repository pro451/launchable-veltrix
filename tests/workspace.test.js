'use strict';
const test=require('node:test');const assert=require('node:assert');const fs=require('fs');const path=require('path');
const W=require('../workspace.js');
test('workspace views are an app, not chat',()=>{
 assert.deepStrictEqual(W.VIEWS,['dashboard','projects','website','products','tasks','branding','marketing','analytics','integrations','settings']);
 const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
 assert.ok(html.includes('workspace.js'));
 const ws=fs.readFileSync(path.join(__dirname,'..','workspace.js'),'utf8');
 for(const t of ['Vex executes','Create website page','Create product','Build 7-day campaign','Marketing calendar','Projects','Ask Vex (optional)','data-ws-nav']) assert.ok(ws.includes(t),t);
});
test('projects + week plan + action prompts',()=>{
 const p=W.makeProject('Banana Co','sell bananas'); assert.ok(p.id); assert.deepStrictEqual(p.pages,[]);
 const w=W.weekPlan('Banana Co'); assert.strictEqual(w.length,7); assert.strictEqual(w[0].day,'Mon');
 for(const a of ['page','product','campaign','tasks','brand']){ const m=W.actionPrompt(a,'Banana Co','sell bananas'); assert.match(m[0].content,/execute/); }
});
