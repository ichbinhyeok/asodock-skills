import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile,writeFile,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {timeline,followup} from './skills/asodock-release-check/scripts/followup.mjs';

const release='2026-12-20T12:00:00Z';
const at=h=>Date.parse(release)+3600000*h;
const scope={store:'ios',country:'US',id:'1499198946'};
const make=(hours,rank=5,extra={})=>({...scope,observations:[{
  checkedAt:new Date(at(hours)).toISOString(),observedDepth:10,keyword:'daily planner',source:'Apple App Store web',
  pageLanguage:{reported:'en-US'},rank,dataStatus:rank==null?'outside-observed-range':'observed',...extra
}]});
const base=make(-5);
test('early and missed windows remain separate with exact UTC boundaries',()=>{
  const r=timeline(release,[base,make(23,2),make(72,6),make(80,4),make(168,null)],at(170));
  assert.equal(r.early[0].changeFromBaseline,3);
  assert.deepEqual(r.windows.map(w=>w.state),['missed','observed','observed']);
  assert.deepEqual(r.windows[1].readings.map(x=>x.changeFromBaseline),[-1,1]);
  assert.equal(r.windows[2].readings[0].changeFromBaseline,null);
  assert.equal(r.next,null);
  assert.equal(timeline(release,[make(-1,null),make(24)],at(24)).windows[0].readings[0].changeFromBaseline,null);
});
test('reject mixed evidence, stale time, partial data and bad dates',()=>{
  for (const change of [{source:'catalog'},{pageLanguage:{reported:'es'}},{locale:'fr'},{keyword:'planner'},
    {rank:11},{dataStatus:'deferred'},{store:'android'}])
    assert.throws(()=>timeline(release,[base,make(25,5,change)],at(25)));
  for (const change of [{id:'12345'},{country:'CA'}])
    assert.throws(()=>timeline(release,[base,{...make(25),...change}],at(25)));
  for(const batch of [[make(0)],[base,base],[base,make(-1)],[base,make(26)],[base,make(24),make(24)]])
    assert.throws(()=>timeline(release,batch,at(25)));
  for(const bad of ['2026-02-30T00:00:00Z','2026-12-20','2026-12-20T12:00:00'])
    assert.throws(()=>timeline(bad,[base],at(25)));
});
test('offline by default, one approved public lookup only when due, no clobber or stale writes',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'aso-followup-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const path=join(dir,'before.json'),dest=join(dir,'day1.json');
  await writeFile(path,JSON.stringify({...base,privateDraft:'secret'}));
  const args=[release,path,'--check',dest,'--allow-public'];
  let calls=0;
  const request=async (url,opts)=>{
    calls++;
    assert.equal(url,'https://asodock.com/api/v1/public/ranks');
    assert.deepEqual(JSON.parse(opts.body),{appUrl:'https://apps.apple.com/us/app/id1499198946',country:'US',keywords:['daily planner'],includeProductFit:true});
    return Response.json(make(24,3));
  };
  const now=()=>at(25);
  assert.equal((await followup([release,path],request,now)).next.state,'due');
  await assert.rejects(followup(args.slice(0,-1),request,now),/allow-public/);
  await assert.rejects(followup(args,request,()=>at(23)),/No check due/);
  assert.equal(calls,0);
  await assert.rejects(followup(args,async()=>Response.json(make(23)),now),/predates/);
  await assert.rejects(followup(args,async()=>Response.json(make(24,3,{source:'catalog'})),now),/Different/);
  await assert.rejects(followup(args,async()=>Response.json({},{status:429,headers:{'retry-after':'180'}}),now),/180/);
  assert.deepEqual(await readdir(dir),['before.json']);
  const output=await followup(args,request,now);
  assert.equal(calls,1);
  assert.equal(output.windows[0].readings[0].changeFromBaseline,2);
  assert.equal(output.next.state,'upcoming');
  assert.ok(!JSON.stringify(output).includes('secret'));
  await assert.rejects(followup(args,request,now),/EEXIST/);
  const stored = JSON.parse(await readFile(dest));
  assert.deepEqual(stored.observations,make(24,3).observations);
  assert.equal(stored.appUrl,'https://apps.apple.com/us/app/id1499198946');
  assert.equal(calls,1);
});
