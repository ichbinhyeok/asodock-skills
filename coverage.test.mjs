import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {resolve,join} from 'node:path';
import {tmpdir} from 'node:os';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,rmSync} from 'node:fs';
const dir=resolve('skills/aso-keyword-coverage'),script=join(dir,'scripts/coverage.mjs');
const data=JSON.parse(readFileSync(join(dir,'data/us-web.json')));
const dime=join(dir,'examples/dime.json');
const run=(args,opts={})=>spawnSync(process.execPath,[script,...args],{encoding:'utf8',...opts});
const json=(args,opts={},status=0)=>{
  const r=run([...args,'--json'],opts);
  assert.equal(r.status,status,r.stderr);return JSON.parse(r.stdout);
};
function temp(t){
 const cwd=mkdtempSync(join(tmpdir(),'aso-check-'));
 t.after(()=>rmSync(cwd,{recursive:true,force:true}));return cwd;
}
test('published sample is complete for both stores and includes only valid ranks',()=>{
 const stores={ios:{},android:{}};
 for(const [id,terms] of Object.entries(data.positions)){
   const byTerm=stores[id.split(':')[0]];
   for(const [term,[rank,depth,utc]] of Object.entries(terms)){
     assert.match(term,/^[a-z0-9 ]+$/);
     const x=byTerm[term]??={depth,utc,ranks:new Set()};
     assert.equal(utc.slice(0,10),data.date);assert.equal(x.utc,utc);
     assert.ok(rank>0&&rank<=depth&&depth===x.depth);
     assert(!x.ranks.has(rank));x.ranks.add(rank);
   }
 }
 for(const groups of Object.values(stores)){
   assert.equal(Object.keys(groups).length,87);
   for(const q of Object.values(groups))assert.equal(q.ranks.size,q.depth);
 }
 assert.equal(Object.keys(data.positions).length,3111);
 assert.equal(Object.values(data.positions).filter(x=>Object.values(x).filter(([rank])=>rank<=10).length>1).length,92);
});
test('US Play URL and exact phrase list omit private input and referral data',t=>{
 const cwd=temp(t);
 writeFileSync(join(cwd,'list.txt'),'habit tracker\r\nprivate text\n');
 const x=json(['--app','https://play.google.com/store/apps/details?id=org.isoron.uhabits&gl=us&token=secret','--list','list.txt'],{cwd});
 assert.deepEqual(x.rows.map(r=>[r.keyword,r.rank,r.tracked]),[['habit tracker',1,true],['goal tracker',3,false]]);
 assert.doesNotMatch(JSON.stringify(x),/secret|private/);
 for(const r of x.rows)assert.equal(new URL(r.recheck).searchParams.get('keyword'),r.keyword);
});
test('wrong market and unsupported scopes are never silently accepted',()=>{
 for(const url of ['https://apps.apple.com/kr/app/id1499198946','https://play.google.com/store/apps/details?id=org.isoron.uhabits&gl=UK','https://example.org/us/app/id1499198946'])
   assert.equal(run(['--app',url]).status,2);
 assert.equal(json(['--app','1635280255'],{},2).status,'outside-sample');
 assert.equal(run(['--app','org.isoron.uhabits','--base','a'.repeat(40)]).status,2);
 for(const args of [['--metadata','../x','--base','foo'],['--base','main','--head','HEAD'],['--evidence',dime],['--fail-review']])
   assert.equal(run(['--app','1499198946',...args]).status,2);
});
test('saved observations reject wrong identity, competing sources, duplicate terms and bad ranks',t=>{
 const cwd=temp(t),input=JSON.parse(readFileSync(dime)),row=input.observations[0];
 const args=['--app',input.id,'--evidence','e.json'];
 for(const change of [{store:'android'},{id:'123456'},{country:'CA'},{rank:0},{rank:193},{rank:null},{dataStatus:'unavailable'},{source:'not known'},{checkedAt:'unknown'}]){
   writeFileSync(join(cwd,'e.json'),JSON.stringify({...input,observations:[{...row,...change}]}));
   assert.equal(run(args,{cwd}).status,2);
 }
 for(const change of [{},{keyword:'other',source:'Apple App Store web'}]){
   writeFileSync(join(cwd,'e.json'),JSON.stringify({...input,observations:[row,{...row,...change}]}));
   assert.equal(run(args,{cwd}).status,2);
 }
 writeFileSync(join(cwd,'e.json'),JSON.stringify({...input,observations:[{...row,keyword:'[private](https://example.org) | secret'}]}));
 const r=run(args,{cwd});assert.equal(r.status,0);assert.doesNotMatch(r.stdout,/https:|example\.org/);
});
test('a PR moving a word to another field stays covered, losing it elsewhere is reviewable',t=>{
 const cwd=temp(t);
 const git=(...args)=>execFileSync('git',['-c','user.name=QA','-c','user.email=qa@example.invalid','-c','commit.gpgSign=false',...args],{cwd,encoding:'utf8'}).trim();
 git('init','-q');
 const root=join(cwd,'fastlane/metadata');
 for(const d of ['default','en-US'])mkdirSync(join(root,d),{recursive:true});
 writeFileSync(join(root,'default/name.txt'),'Expense Tracker');
 function commit(sub,keys){
   writeFileSync(join(root,'en-US/subtitle.txt'),sub);
   writeFileSync(join(root,'en-US/keywords.txt'),keys);
   git('add','fastlane');git('commit','-qm','Fixture');return git('rev-parse','HEAD');
 }
 const a=commit('Money Planner','spending'), b=commit('Spending Planner','money'), c=commit('Money Planner','overspending');
 const args=['--app','1635280255','--evidence',dime,'--fail-review','--base',a,'--head'];
 assert.equal(json([...args,b],{cwd}).rows[0].state,'kept');
 const lost=json([...args,c],{cwd},1);
 assert.equal(lost.review,1);assert.deepEqual(lost.rows[0].lost,['spending']);
 assert.equal(lost.rows[0].rank,73);assert.equal(lost.rows[0].recheck,undefined);
 assert.equal(json(['--app','1635280255','--evidence',dime,'--base',c,'--head',b],{cwd}).rows[0].state,'incomplete before');
 git('rm','-q','fastlane/metadata/en-US/keywords.txt');git('commit','-qm','Missing');
 assert.equal(run([...args,git('rev-parse','HEAD')],{cwd}).status,2);
});
test('both marketplace manifests describe the same release and skill folder',()=>{
 const read=f=>JSON.parse(readFileSync(f));
 const name='aso-review',version=read('package.json').version;
 for(const p of ['plugin.json','.codex-plugin/plugin.json','.claude-plugin/plugin.json']){
   const m=read(p);assert.equal(m.name,name);assert.equal(m.version,version);
 }
 for(const f of ['.agents/plugins/marketplace.json','.claude-plugin/marketplace.json']){
   const m=read(f);assert.equal(m.name,'asodock');assert.equal(m.plugins[0].name,name);
 }
 assert.match(readFileSync(join(dir,'SKILL.md'),'utf8'),/name: aso-keyword-coverage/);
});
