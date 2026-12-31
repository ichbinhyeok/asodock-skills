import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {review} from './skills/asodock-rank-evidence/scripts/review.mjs';
const url='https://play.google.com/store/apps/details?id=org.isoron.uhabits';
const fixture='skills/asodock-rank-evidence/examples/';
const saved=JSON.parse(await readFile(fixture+'loop.json','utf8'));
const reply=(data=saved,isError=false)=>Response.json({jsonrpc:'2.0',id:1,result:{structuredContent:data,isError}});
const args=[url,'US',fixture+'audit.md','habit tracker'];
const allow='--allow-public';
const mock=(...a)=>review([...args,allow],async()=>reply(...a));
test('preview needs no network and strips tracking, secrets and unselected terms',async()=>{
  const p=await review([url+'&token=private',...args.slice(1)],assert.fail);
  assert.equal(p.preview,true);
  assert.deepEqual(p.scope,{appUrl:url+'&gl=US',country:'US',keyword:'habit tracker'});
});
test('one approved call from a report and no write to the report',async()=>{
  const before=await readFile(args[2],'utf8');
  let n=0;
  const result=await review([...args,allow],async(endpoint,init)=>{
    n++;
    assert.equal(endpoint,'https://asodock.com/mcp/public');
    assert.equal(init.redirect,'error');
    assert.deepEqual(JSON.parse(init.body),{jsonrpc:'2.0',id:1,method:'tools/call',params:{
      name:'compare_public_keyword_ranks',arguments:{appUrl:url+'&gl=US',country:'US',keyword:'habit tracker'}}});
    return reply();
  });
  assert.equal(n,1);assert.equal(result.pending,false);assert.match(result.output,/#1 \/ 23/);
  assert.doesNotMatch(result.output,/streak calendar|Core use case/);
  assert.equal(await readFile(args[2],'utf8'),before);
});
test('reject missing terms, ambiguous flags, wrong market or platform before network',async t=>{
  const d=await mkdtemp(join(tmpdir(),'review-'));t.after(()=>rm(d,{recursive:true,force:true}));
  const f=join(d,'test.csv');
  await writeFile(f,'keyword,app_url\nhabit tracker,'+url+'&gl=CA');
  let n=0;
  for(const bad of [[...args.slice(0,3),'hidden'],[...args,allow],[url+'&gl=CA',...args.slice(1)],
      [url,'US',f,args[3]],['https://apps.apple.com/jp/app/id123','US',args[2],args[3]]])
    await assert.rejects(review([...bad,allow],async()=>{n++;return reply();}));
  assert.equal(n,0);
});
test('do not silently accept another row, store, market, bad ranks or tool errors',async()=>{
  for(const item of [{keyword:'streak calendar'},{store:'ios'},{appUrl:url+'&gl=CA'},{rank:40},{country:'KR'}])
    await assert.rejects(mock({...saved,observations:[{...saved.observations[0],...item}]}));
  await assert.rejects(mock(saved,true));
  await assert.rejects(review([...args,allow],async()=>new Response('',{status:429,headers:{'Retry-After':'90'}})),/90 seconds/);
});
test('deferred remains unconfirmed even with a retained hit',async()=>{
  const a=saved.observations[0];
  const r=await mock({...saved,observations:[{...a,dataStatus:'deferred',rank:null,retained:a}],resume:{notBefore:'2027-01-01T00:30:00Z'}});
  assert.ok(r.pending);assert.match(r.output,/retry from/);assert.match(r.output,/retained/);
});
test('documented HTTP request matches the approved preview and contains no other report columns',async()=>{
  const doc=await readFile(fixture+'../references/one-search.md','utf8');
  const rpc=JSON.parse(doc.split('\n').find(l=>l.startsWith('{"jsonrpc"')));
  assert.equal(rpc.params.name,'compare_public_keyword_ranks');
  assert.deepEqual(rpc.params.arguments,(await review(args,assert.fail)).scope);
});
test('independent audit formats select only the public phrase and keep other evidence local',async t=>{
  const d=await mkdtemp(join(tmpdir(),'table-'));t.after(()=>rm(d,{recursive:true,force:true}));
  const headers=['Keyword|Rationale|Where to Place|Priority','Keyword|Your Rank|Competitor 1|Competitor 2|Competitor 3|Gap?',
    'Keyword|Volume|Difficulty|Relevance|Opportunity|Current Rank|Action','Keyword|Store|Popularity|Source|In Metadata?|Suggested Action'];
  for(const h of headers){
    const f=join(d,'table.md'),cols=h.split('|');
    const text=[cols,cols.map(()=>'---'),cols.map(x=>x==='Keyword'?args[3]:x==='Store'?'US':'private')].map(a=>'|'+a.join('|')+'|').join('\n');
    await writeFile(f,text);
    const r=await review([url,'US',f,args[3],allow],async(_,init)=>{
      assert.ok(!init.body.includes('private'));
      return reply();
    });
    assert.ok(!r.output.includes('private'));
    assert.equal(await readFile(f,'utf8'),text);
  }
});
test('MCP error flag with a deferred observation still preserves the retry time',async()=>{
  const a=saved.observations[0];
  const r=await mock({...saved,observations:[{...a,dataStatus:'deferred',rank:null}],resume:{notBefore:'2027-01-01T00:30:00Z'}},true);
  assert.ok(r.pending);assert.match(r.output,/retry from/);assert.doesNotMatch(r.output,/#1/);
});
for(const basis of ['shared-cache','memory-cache'])test(basis+' is labelled separately',async()=>{
  const r=await mock({...saved,observations:[{...saved.observations[0],basis}]});
  assert.match(r.output,/cached web/);
});
