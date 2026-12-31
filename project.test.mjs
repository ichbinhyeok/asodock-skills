import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
for(const type of ['expo','ios','android'])test(type+' reads only complete metadata and distinguishes a move from removal',t=>{
  const dir=mkdtempSync(join(tmpdir(),'스토어 변경 '));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const save=(folder,subtitle,keywords)=>{
    const root=join(dir,folder);
    mkdirSync(join(root,'en-US'),{recursive:true});
    if(type==='expo'){
      const file=join(root,'store.config.json');
      writeFileSync(file,JSON.stringify({apple:{info:{'en-US':{title:'Tracker',subtitle,keywords}}}}));
      return file;
    }
    const names=type==='ios'?['name','subtitle','keywords']:['title','short_description','full_description'];
    ['Tracker',subtitle,keywords?.join(' ')].forEach((v,i)=>{if(v!==undefined)writeFileSync(join(root,'en-US',names[i]+'.txt'),v);});
    return root;
  };
  const a=save('a','Money',['spending']), b=save('b','Spending',['money']), c=save('c','Personal',[]),d=save('d','Missing');
  const run=(before,after)=>spawnSync(process.execPath,['examples/project-review.mjs',type,'en-US',before,after,'spending tracker'],{encoding:'utf8'});
  assert.equal(JSON.parse(run(a,b).stdout).status,'kept');
  assert.deepEqual(JSON.parse(run(b,c).stdout).recheck,['spending tracker']);
  assert.equal(run(a,d).status,2);
});
