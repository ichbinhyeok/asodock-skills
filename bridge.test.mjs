import {test} from 'node:test';
import assert from 'node:assert/strict';
import {combine} from './skills/asodock-rank-evidence/scripts/evidence.mjs';
import {run} from './skills/asodock-rank-evidence/scripts/rank.mjs';

const id='com.example.habit', url='https://play.google.com/store/apps/details?id='+id;
const scope={store:'android',country:'US',id};
const row={...scope,appUrl:url,keyword:'habit tracker',source:'Google Play web',basis:'live',rank:3,
  observedDepth:20,checkedAt:'2026-01-01T12:00:00Z',dataStatus:'observed'};
const data={...scope,observations:[row],discovery:{candidates:[{keyword:row.keyword,field:'title',evidence:'My Habit Tracker'}]}};
const join=(file,text,files=[data])=>combine(url,'US',{file,text},null,null,files);
const md=(header,values)=>'| '+header.join(' | ')+' |\n| '+header.map(()=>'---').join(' | ')+' |\n| '+values.join(' | ')+' |';
for(const [name,header,values] of [
 ['marketing',['Keyword','Rationale','Where to Place','Priority'],['habit tracker','sensitive','Title','High']],
 ['appeeky',['Keyword','Volume','Difficulty','Relevance','Opportunity','Current Rank','Action'],['Habit Tracker','12345','30','1','High','9','sensitive']],
 ['asc',['Store','Keyword','Popularity','Source','In Metadata?','Suggested Action'],['US','habit tracker','91','sensitive','Yes','Keep']],
 ['intelligence',['Keyword','Popularity (0-100)','Difficulty','Rank','Δ (week)','Read'],['habit tracker','62','sensitive','9','4','yes']]
])test('keeps '+name+' fields private and preserves distinct rank',()=>{
 const r=join('audit.md',md(header,values));
 assert.equal(r.rows[0].rank,3);
 assert.ok(!JSON.stringify(r).includes('sensitive'));
});
test('CSV quoted notes, multiple markets, no guessing',()=>{
 const r=join('audit.csv','storefront,keyword,note\r\nUS,habit tracker,"x, y\r\nsecond line"\r\nJP,habit tracker,private\r\nUS,other,hidden');
 assert.equal(r.unmeasured,1);assert.equal(r.excludedRows,1);
});
test('JSON ranking and research exports',()=>{
 for(const items of [[{keyword:'habit tracker',storefront:'US'}],{ranked_keywords:[{keyword:'habit tracker',potential_score:90}]}])
  assert.equal(join('report.json',JSON.stringify(items)).keywordsMatched,1);
});
test('wrong market, app, platform, query, duplicate dates and missing proof fail closed',()=>{
 for(const x of [{store:'JP'},{store:'ios'},{app_id:'other'},{keyword:'habit'},{storefront:'CA'}])
  assert.throws(()=>join('one.json',JSON.stringify([{keyword:'habit tracker',...x}])));
 const csv='keyword\nhabit tracker';
 for(const x of [{id:'wrong'},{store:'ios'},{country:'FR'},{rank:100},{checkedAt:null},{source:'iTunes Search'}])
   assert.throws(()=>join('one.csv',csv,[{...data,observations:[{...row,...x}]}]));
 assert.throws(()=>join('a.csv',csv,[data,data]));
 assert.throws(()=>join('a.csv','keyword\n"habit tracker'));
});
test('local wording review distinguishes phrase loss from missing words',()=>{
 const guard=(after,obs=row)=>combine(url,'US',null,'{"title":"Habit Tracker","subtitle":"Private"}',
   JSON.stringify({title:'Tracker',subtitle:after}),[{...data,observations:[obs]}]).rows[0];
 assert.equal(guard('Habit').after,'words only');
 assert.equal(guard('Habits').after,'incomplete');
 assert.equal(guard('Habit').review,true);
 assert.equal(guard('Habit Tracker').review,false);
 assert.equal(guard('Habit',{...row,rank:null,dataStatus:'outside-observed-range'}).review,false);
});
test('iOS catalog and previous snapshots do not replace a pending web check',()=>{
 const u='https://apps.apple.com/us/app/id123';
 const o={...row,store:'ios',id:'123',appUrl:u,source:'iTunes Search'};
 const d={store:'ios',id:'123',country:'US',observations:[{...o,rank:null,dataStatus:'deferred',catalog:o,
  retained:{...o,source:'Apple App Store web',basis:'retained-web'}}]};
 const r=combine(u,'US',null,'{"name":"habit tracker"}','{"name":"other"}',[d]);
 assert.deepEqual(r.rows.map(x=>x.kind),['web','retained','catalog']);
 assert.ok(r.rows.every(x=>!x.review));assert.equal(r.rows[0].rank,undefined);
});
test('standalone start and resume keep a sanitized scope',async t=>{
 const seen=[];
 const mock=async(u,i)=>{
  assert.equal(u,'https://asodock.com/mcp/public');seen.push(JSON.parse(i.body).params.arguments);
  return Response.json({jsonrpc:'2.0',id:1,result:{structuredContent:data}});
 };
 await assert.rejects(run(['start',url],mock));
 const x=await run(['start',url+'&token=private','US','--allow-public'],mock);
 assert.ok(!JSON.stringify(seen).includes('private'));assert.equal(JSON.parse(x).checkpoint.keyword,row.keyword);
 const {mkdtemp,writeFile,rm}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const dir=await mkdtemp(join(tmpdir(),'aso-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const file=join(dir,'start.json');await writeFile(file,x);
 await run(['resume',file,'--allow-public'],mock);
 assert.equal(seen[1].keyword,row.keyword);
 await writeFile(file,JSON.stringify({checkpoint:{...JSON.parse(x).checkpoint,notBefore:'2099-01-01T00:00:00Z'}}));
 await assert.rejects(run(['resume',file,'--allow-public'],mock));assert.equal(seen.length,2);
});

test('approved Play inputs keep the explicit language and discard unrelated query parameters', async () => {
  const example = 'https://play.google.com/store/apps/details?id=' + id;
  const approved = example + '&hl=pt_BR&ignored=value';
  const mock = async (endpoint, options) => {
    const {appUrl} = JSON.parse(options.body);
    const target = new URL(appUrl);
    assert.equal(target.searchParams.get('id'), id);
    assert.equal(target.searchParams.get('hl'), 'pt-BR');
    assert.equal(target.searchParams.get('gl'), 'BR');
    assert.equal(target.searchParams.has('ignored'), false);
    return Response.json({...data,country:'BR',observations:[{...row,appUrl,country:'BR',locale:'pt-BR'}]});
  };
  await run(['compare',approved,'BR','habit tracker','--allow-public','--json'],mock);
  await assert.rejects(run(['compare',example + '&hl=pt_BR&hl=en-US','BR','habit tracker','--allow-public'],mock));
});
