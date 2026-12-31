import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,unlink,rmdir} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {run} from './skills/asodock-rank-evidence/scripts/rank.mjs';

test('offline review separates a deferred check from historical ranks and an unmeasured suggestion',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'review-')),file=join(dir,'result.json');
  t.after(async()=>{await unlink(file);await rmdir(dir)});
  const keyword='daily planner',scope={store:'ios',id:'1499198946',country:'US'};
  const retained={...scope,keyword,rank:1,observedDepth:10,dataStatus:'observed',source:'Apple App Store web',checkedAt:'2026-12-31T01:00:00Z'};
  const row={...scope,keyword,dataStatus:'deferred',fallback:'retained',retained};
  const render=async(observation,...flags)=>{
    await writeFile(file,JSON.stringify({...scope,observations:[observation],discovery:{candidates:[{keyword},{keyword:'day planner',field:'title',evidence:'Day Planner'}]}}));
    return run(['review',file,...flags],()=>assert.fail('No requests allowed'));
  };
  const md=await render(row);
  assert.match(md,/Current position unavailable/);
  assert.match(md,/Historical/);
  assert.match(md,/day planner \(unmeasured\)/);
  assert.doesNotMatch(md,/keyword=/);
  assert.match(await render(row,'--link'),/keyword=daily\+planner/);
  assert.match(await render(retained),/Dated baseline/);
  assert.doesNotMatch(await render({...row,retained:null}),/#1\b/);
  for(const extra of [{keyword:'other'},{id:'99999999'},{country:'CA'},{observedDepth:0}])
    await assert.rejects(render({...row,retained:{...retained,...extra}}));
});
