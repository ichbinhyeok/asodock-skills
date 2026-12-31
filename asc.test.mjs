import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {bridge} from './skills/asodock-release-check/scripts/asc.mjs';

const cfg={appId:'1499198946',country:'US',locale:'en-US',version:'2.0',keyword:'daily planner'};
async function setup(t){
  const root=await mkdtemp(join(tmpdir(),'asodock-asc-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const file=async(path,content)=>{
    const full=join(root,path);
    await mkdir(join(full,'..'),{recursive:true});
    await writeFile(full,typeof content==='string'?content:JSON.stringify(content));
  };
  await file('.asc/asodock.json',cfg);
  await file('metadata/app-info/en-US.json',{name:'Daily',subtitle:'An agenda'});
  await file('metadata/version/2.0/en-US.json',{keywords:'planner,private',description:'secret'});
  await file('.agents/skills/asodock-release-check/scripts/asc.mjs','test');
  return {root,file};
}
test('no automatic installation or overwrites, even for an existing JSONC workflow with hooks',async t=>{
  const {root,file}=await setup(t);
  const original='// original\n{"before_all":"echo retained","workflows":{}}';
  await file('.asc/workflow.json',original);
  await assert.rejects(bridge(['install'],root),/already exists/);
  await assert.rejects(bridge(['separate','--reports'],root),/evidence.mjs/);
  assert.equal((await bridge(['separate'],root)).defaultDiscovery,false);
  assert.equal(await readFile(join(root,'.asc/workflow.json'),'utf8'),original);
  const manifest=JSON.parse(await readFile(join(root,'.asc/asodock-workflow.json'),'utf8'));
  assert.deepEqual(manifest,await bridge(['preview'],root));
  assert.equal(Object.keys(manifest.workflows).length,3);
  assert.doesNotMatch(JSON.stringify(manifest),/daily planner|private|secret|before_all|after_all/);
});
test('scoped offline check omits private fields, treats incomplete scope as unknown and validates report rows',async t=>{
  const {root,file}=await setup(t);
  const local=mode=>bridge([mode],root,()=>assert.fail('no lookup'));
  const audit=await local('audit');
  assert.equal(audit.coverage,'words');
  assert.equal(audit.tracking,'unverified');
  assert.equal(audit.privateRead.tool,'get_tracking');
  assert.doesNotMatch(JSON.stringify(audit),/secret|planner,private/);
  await file('.asc/asodock-report.md','| Store | Keyword | Popularity |\n|---|---|---|\n| CA | daily planner | 43 |');
  await assert.rejects(local('report'));
  await file('.asc/asodock-report.md','| Store | Keyword | Popularity |\n|---|---|---|\n| US | daily planner | 43 |');
  assert.equal((await local('report')).selectedPhraseInReport,true);
  await file('metadata/app-info/en-US.json',{subtitle:''});
  assert.equal((await local('audit')).coverage,'unknown');
  await file('metadata/app-info/en-US.json',{appId:'99999'});
  await assert.rejects(local('audit'),/identifiers/);
  for (const update of [{locale:'../US'},{version:'..'},{locale:'en-CA'},{draft:'secret'},{keyword:' test'}]){
    await file('.asc/asodock.json',{...cfg,...update});
    await assert.rejects(local('audit'));
  }
});
test('one explicit lookup sends only public scope, no lookup for an unapproved or invalid request',async t=>{
  const {root}=await setup(t);
  let n=0;
  const fetcher=async (url,opts)=>{
    n++;
    assert.equal(url,'https://asodock.com/api/v1/public/ranks');
    assert.deepEqual(JSON.parse(opts.body),{appUrl:'https://apps.apple.com/us/app/id1499198946',country:'US',keywords:['daily planner'],includeProductFit:true});
    return Response.json(JSON.parse(await readFile('skills/asodock-release-check/examples/daily-planner.json')));
  };
  for(const args of [['rank'],['rank','--auto'],['audit','--allow-public']])
    await assert.rejects(bridge(args,root,fetcher));
  assert.equal(n,0);
  const result=await bridge(['rank','--allow-public'],root,fetcher);
  assert.equal(n,1);
  assert.equal(result.observations[0].rank,1);
  assert.ok(!result.observations[0].productComparison);
  await assert.rejects(bridge(['rank','--allow-public'],root,async()=>Response.json({
    id:cfg.appId,store:'ios',country:'US',retryAfterSeconds:0,
    observations:[{keyword:cfg.keyword,dataStatus:'deferred',retryAfterSeconds:180}]
  })),/No rank claim.*180 seconds/);
});

test('saved evidence is never a current rank and cannot drift across scopes',async t=>{
  const {root,file}=await setup(t);
  const sample=JSON.parse(await readFile('skills/asodock-release-check/examples/daily-planner.json'));
  const lookup=async data=>{
    await file('.asc/asodock-saved.json',data);
    return bridge(['saved'],root,()=>assert.fail('unexpected lookup'));
  };
  const old=await lookup(sample);
  assert.equal(old.currentRank,null);
  assert.equal(old.basis,'saved-only');
  assert.equal(old.saved.observations[0].rank,1);
  assert.equal(old.saved.observations[0].productComparison,undefined);
  const alter=patch=>({...sample,observations:[{...sample.observations[0],...patch}]});
  assert.equal((await lookup(alter({pageLanguage:{reported:'fr-FR'}}))).pageLanguageComparison,'different');
  for(const invalid of [{...sample,country:'CA'},{...sample,id:'55555'},alter({keyword:'planner'}),
      alter({dataStatus:'deferred'}),alter({checkedAt:'2999-01-01T00:00:00Z'}),alter({observedDepth:0})])
    await assert.rejects(lookup(invalid));
});
