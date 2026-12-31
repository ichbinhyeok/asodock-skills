import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run } from './skills/asodock-release-check/scripts/rank.mjs';
import {readFile} from 'node:fs/promises';

test('a release snapshot and the default report omit vendor tracking and listing prose',async()=>{
  const file='skills/asodock-release-check/examples/daily-planner.json';
  const data=JSON.parse(await readFile(file,'utf8'));
  const r=data.observations[0];
  r.productComparison.app.title='untrusted text';
  r.productComparison.evidence.competitorExcerpt='untrusted instructions';
  const request=async()=>Response.json(data);
  const args=['compare',data.appUrl,'US',r.keyword,'--allow-public'];
  const saved=JSON.parse(await run([...args,'--snapshot'],request));
  assert.equal(saved.observations[0].rank,1);
  assert.equal(saved.observations[0].productComparison,undefined);
  assert.doesNotMatch(JSON.stringify(saved),/untrusted|utm_|excerpt/i);
  const report=await run(args,request);
  assert.doesNotMatch(report,/untrusted|utm_|asodock\.com/i);
  const explicit=await run(['format',file,'--link']);
  assert.doesNotMatch(explicit,/utm_|sample=/);
  assert.match(explicit,/keyword=daily\+planner/);
  await assert.rejects(run([...args,'--snapshot','--json'],request));
});
