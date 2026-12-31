import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
for (const [name,sample,position] of [
  ['asodock-rank-evidence','private-calendar',/#15/],
  ['asodock-release-check','daily-planner',/#2 .*id1438388363>/]
]) {
  const cwd=join('skills',name);
  test(name+' includes the evidence and helper inside its own folder',()=>{
    const skill=readFileSync(join(cwd,'SKILL.md'),'utf8');
    assert.ok(skill.includes('name: '+name));
    for (const match of skill.matchAll(/\]\((references\/[^)]+)\)/g)) assert.ok(existsSync(join(cwd,match[1])));
    const r=spawnSync(process.execPath,['scripts/rank.mjs','format','examples/'+sample+'.json'],{cwd,encoding:'utf8'});
    assert.equal(r.status,0,r.stderr);
    assert.match(r.stdout,position);
    assert.match(r.stdout,/saved observation/);
  });
  test(name+' refuses unapproved public requests',()=>{
    const r=spawnSync(process.execPath,['scripts/rank.mjs','compare','https://apps.apple.com/us/app/id1499198946','US','daily planner'],{cwd,encoding:'utf8'});
    assert.equal(r.status,2);
    assert.match(r.stderr,/allow-public/);
  });
}
