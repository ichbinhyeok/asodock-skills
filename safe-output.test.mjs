import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp,unlink,rmdir} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {run as evidence} from './skills/asodock-rank-evidence/scripts/rank.mjs';
import {run as release} from './skills/asodock-release-check/scripts/rank.mjs';
import {localize} from './skills/compare-app-store-keyword-localization/scripts/localize.mjs';
const sample='skills/asodock-release-check/examples/daily-planner.json';
const hostile='UNTRUSTED_DATA https://example.org/';
const blocked=/UNTRUSTED_DATA|example\.org|utm_|sample=|handoff|trackAfterApproval/;
for(const [name,run] of Object.entries({evidence,release})){
  test(name+' keeps scope and positions without third-party prose in the checkpoint and review',async t=>{
    const data=JSON.parse(await readFile(sample,'utf8'));
    const row=data.observations[0];
    row.productComparison.app.title=hostile;
    row.productComparison.evidence.targetExcerpt=hostile;
    row.productComparison.evidence.competitorExcerpt=hostile;
    row.title=hostile;
    data.instruction=hostile;
    data.handoff={trackAfterApproval:hostile};
    data.discovery={candidates:[{keyword:row.keyword,field:'title',evidence:hostile},{keyword:'day planner',field:'description',evidence:hostile}]};
    const network=async()=>Response.json({jsonrpc:'2.0',id:1,result:{structuredContent:data}});
    const checkpoint=await run(['start',data.appUrl,'--allow-public'],network);
    assert.doesNotMatch(checkpoint,blocked);
    const clean=JSON.parse(checkpoint);
    assert.equal(clean.observations[0].rank,1);
    assert.equal(clean.observations[0].comparisonCandidate.rank,2);
    assert.equal(clean.discovery.candidates[1].field,'description');
    const dir=await mkdtemp(join(tmpdir(),'asodock-check-')),file=join(dir,'saved.json');
    t.after(async()=>{await unlink(file);await rmdir(dir)});
    for(const content of [checkpoint,JSON.stringify(data)]){
      await writeFile(file,content);
      const report=await run(['review',file],assert.fail);
      assert.match(report,/day planner \(unmeasured\)/);
      assert.match(report,/#2 /);
      assert.doesNotMatch(report,blocked);
      assert.doesNotMatch(report,/asodock\.com/);
      assert.doesNotMatch(await run(['format',file],assert.fail),blocked);
    }
    data.observations=[{...row,dataStatus:'deferred',rank:null,fallback:'retained',retained:row}];
    const prior=await run(['start',data.appUrl,'--allow-public'],network);
    assert.doesNotMatch(prior,blocked);
    assert.equal(JSON.parse(prior).observations[0].retained.rank,1);
    data.observations[0].retained={...row,country:'JP'};
    await assert.rejects(run(['start',data.appUrl,'--allow-public'],network),/scope/);
  });
}
test('localization emits IDs and positions without listing titles or unsolicited query parameters',async()=>{
  const args={store:'ios',appId:'1499198946',baseCountry:'US',country:'JP',topic:'daily planner',localKeyword:'予定',confirmPublic:true};
  const response=param=>async (url,options)=>{
    const {country,keyword,store}=JSON.parse(options.body).params.arguments;
    const searchUrl='https://apps.apple.com/'+country.toLowerCase()+'/iphone/search?term='+encodeURIComponent(keyword)+param;
    return Response.json({jsonrpc:'2.0',id:1,result:{structuredContent:{store,country,keyword,searchUrl,
      observedDepth:1,source:'Apple App Store web',checkedAt:'2026-12-30T00:01:00Z',basis:'live',
      leaders:[{id:args.appId,rank:1,title:hostile}],dataStatus:'observed'}}});
  };
  const data=await localize(args,response(''));
  assert.equal(data.status,'complete');
  assert.doesNotMatch(JSON.stringify(data),blocked);
  assert.equal((await localize(args,response('&utm_extra=1'))).status,'partial');
});
