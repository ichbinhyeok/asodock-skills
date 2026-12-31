import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,existsSync,statSync} from 'node:fs';
import {resolve,join,relative} from 'node:path';
import {execFileSync} from 'node:child_process';
const skills=['aso-keyword-coverage','asodock-rank-evidence','asodock-release-check','compare-app-store-keyword-localization'];
function manifest(src){
  const rows=src.replaceAll('\r\n','\n').match(/^---\nname: ([a-z0-9-]+)\ndescription: ("[^\n]+")\n---\n/);
  assert.ok(rows,'Use one double-quoted description with JSON-compatible escapes.');
  const description=JSON.parse(rows[2]);
  assert.ok(description.trim()&&description.length<=1024&&!/[\r\n]/.test(description));
  return rows[1];
}
test('frontmatter survives colons and quotes and rejects ambiguous or duplicate keys',()=>{
  const header='---\nname: check\ndescription: ';
  assert.equal(manifest(header+JSON.stringify('Check: "A"')+'\n---\n'),'check');
  for(const invalid of ['X: Y','"X"\nname: x','"two\nlines"','"unterminated','""'])
    assert.throws(()=>manifest(header+invalid+'\n---\n'));
});
test('expected units install independently with data, examples and valid relative references',()=>{
  assert.deepEqual(readdirSync('skills').sort(),[...skills].sort());
  for(const name of skills){
    const cwd=resolve('skills',name);
    const text=readFileSync(join(cwd,'SKILL.md'),'utf8');
    assert.equal(manifest(text),name);
    for(const [,path] of text.matchAll(/\]\((?!https:)([^)]+)\)/g)){
      const file=resolve(cwd,path);
      assert.ok(!relative(cwd,file).startsWith('..')&&statSync(file).isFile());
    }
    assert.ok(existsSync(join(cwd,'scripts',name===skills[0]?'coverage.mjs':name===skills[3]?'localize.mjs':'rank.mjs')));
    assert.ok(readFileSync('README.md','utf8').includes('--skill '+name));
  }
  const json=f=>JSON.parse(readFileSync(f));
  const codex=json('.codex-plugin/plugin.json');
  for(const path of [codex.interface.logo,codex.interface.composerIcon,codex.mcpServers])assert.ok(statSync(path).isFile());
  for(const path of [codex.mcpServers,'mcp.json'])assert.equal(json(path).mcpServers.asodock.url,'https://asodock.com/mcp/public');
  assert.equal(json('.codex-plugin/plugin.json').skills,'./skills/');
  assert.equal(json('.agents/plugins/marketplace.json').plugins[0].source.path,'./');
  assert.equal(json('.claude-plugin/marketplace.json').plugins[0].version,json('package.json').version);
});
const run=(index,script,args)=>JSON.parse(execFileSync(process.execPath,['scripts/'+script+'.mjs',...args,'--json'],{cwd:join('skills',skills[index])}));
test('snapshot, same-query positions and every requested phrase group are stable',()=>{
  const sample=JSON.parse(readFileSync('skills/aso-keyword-coverage/data/us-web.json'));
  assert.equal(sample.date,'2026-12-29');
  assert.equal(sample.sha256,'20dd38d71697b20b6240f7cb6a11b75f93407b3d574eaf41422af7235f0ad11e');
  const rivals=(id,other)=>run(0,'coverage',['--app',id,'--rival',other]);
  assert.deepEqual(rivals('org.isoron.uhabits','com.oristats.habitbull').rows.map(x=>[x.rank,x.depth,x.rivalRank]),[[1,23,5],[3,19,7]]);
  assert.ok(rivals('1499198946','1438388363').shared>=2);
  assert.throws(()=>rivals('1499198946','org.isoron.uhabits'));
  for(const [id,phrases,expected] of [
    ['com.droid4you.application.wallet',['budget app','expense tracker','savings tracker'],[[3,23],[5,30],[8,30]]],
    ['com.anydo',['daily planner','planner app','to do list'],[[18,30],[10,29],[8,30]]]
  ]) assert.deepEqual(phrases.map(k=>sample.positions['android:'+id][k].slice(0,2)),expected);
});
test('offline localization distinguishes regions and phrase variants',()=>{
  for(const [cc,id,ranks,shared] of [['JP','1499198946',[1,1,null],[5,1]],['BR','com.droid4you.application.wallet',[5,1,14],[4,2]]]){
    const result=run(3,'localize',['sample',cc,id]);
    assert.deepEqual(result.observations.map(r=>r.rank),ranks);
    assert.deepEqual([result.markets.sharedTopTen,result.phrases.sharedTopTen],shared);
    assert.ok(result.observations.every(r=>r.basis==='saved-sample'&&r.checkedAt.startsWith('2026-12-29')));
  }
});

test('release-check works in isolation with both bundled reports and a dry-run diff',()=>{
  const cwd=join('skills',skills[2]);
  for (const args of [['sample','astro'],['sample','applyra'],['scripts/examples/applyra.csv','scripts/examples/applyra.json','--asc','scripts/examples/asc-diff.json']]) {
    const r=JSON.parse(execFileSync(process.execPath,['scripts/release.mjs',...args],{cwd}));
    assert.equal(r.observations[0].dataStatus,'not-requested');
    assert.equal(r.observations[0].rank,null);
    if(args[1]!=='astro') {
      assert.equal(r.asc,'verified-keyword-diff');
      assert.equal(r.observations[0].coverage,'lost');
    }
  }
  for (const [,file] of readFileSync(join(cwd,'references/import.md'),'utf8').matchAll(/\]\((?!https:)([^)]+)\)/g)) {
    assert.ok(statSync(join(cwd,'references',file)).isFile());
  }
});
