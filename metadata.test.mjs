import test from 'node:test';
import assert from 'node:assert/strict';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {mkdtemp,writeFile,rm,mkdir} from 'node:fs/promises';
import {run} from './skills/asodock-rank-evidence/scripts/evidence.mjs';
const url='https://apps.apple.com/us/app/id1499198946';
const saved='skills/asodock-release-check/examples/daily-planner.json';
test('ASC and Fastlane compare the same edits without printing local metadata',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'metadata-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const asc=[],lanes=[];
 for(const x of ['before','after']){
   const root=join(dir,x),lane=join(root,'en-US');
   const m={name:'Private product',subtitle:x==='before'?'Daily Planner':'Focused planning',keywords:'daily,planner'};
   await mkdir(lane,{recursive:true});
   lanes.push(lane);
   for(const [k,v] of Object.entries(m))await writeFile(join(lane,k+'.txt'),v);
   for(const [k,v] of [['app-info',{name:m.name,subtitle:m.subtitle}],['version',{keywords:m.keywords}]]){
     const p=join(root,k,'en-US.json');await mkdir(join(root,k));await writeFile(p,JSON.stringify(v));asc.push(p);
   }
 }
 const call=(cmd,paths)=>run([cmd,url,'US',...paths,saved,'--json']);
 const a=await call('asc',asc),b=await call('fastlane',lanes);assert.equal(a,b);
 assert.ok(!a.includes('Private product'));assert.equal(JSON.parse(a).rows[0].after,'words only');
 assert.equal(JSON.parse(a).rows[0].review,true);
 await assert.rejects(call('asc',[...asc.slice(0,3),'ja.json']),/locale/);
 await rm(join(lanes[0],'name.txt'));
 await assert.rejects(call('fastlane',lanes));
});
