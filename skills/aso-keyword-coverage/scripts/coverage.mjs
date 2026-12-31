#!/usr/bin/env node
// Offline. Git reads committed files only.
import {readFileSync,statSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {parseArgs} from 'node:util';
const usage=[
  'ASO keyword coverage · saved US web results · 2026-12-29 UTC',
  '  aso-coverage --app 1499198946',
  '  aso-coverage --app org.isoron.uhabits --rival com.oristats.habitbull',
  '  aso-coverage --app org.isoron.uhabits --list tracked.txt --json',
  '  aso-coverage --app 1499198946 --base BASE_SHA --head HEAD_SHA [--fail-review]',
  'Use an iOS number, Android package or US URL and optionally one phrase per line.',
  'Fastlane reads en-US and default from fastlane/metadata in two local commits.',
  'Use --evidence FILE.json instead of bundled results for a single saved US check.',
  'Set the directory with --metadata. No network calls or file writes.',
  'Exit 0 = report, 1 = review with --fail-review, 2 = incomplete or outside sample.'
].join('\n');
function check(ok,message){if(!ok)throw new Error(message)}
const validPlay=id=>typeof id==='string'&&id.length<=180&&/^[a-zA-Z]\w*(?:\.[a-zA-Z]\w*)+$/.test(id);
function listing(raw){
  if(/^\d{5,15}$/.test(raw))return ['ios',raw];
  if(validPlay(raw)&&!['apps.apple.com','play.google.com'].includes(raw))return ['android',raw];
  let u;
  try{u=new URL(raw)}catch{}
  if(u?.protocol==='https:'&&!u.username&&!u.password&&!u.port){
    const apple=u.pathname.match(/^\/us\/app\/(?:[^/]+\/)?id(\d{5,15})\/?$/i);
    if(u.hostname==='apps.apple.com'&&apple)return ['ios',apple[1]];
    const id=u.searchParams.get('id');
    if(u.hostname==='play.google.com'&&u.pathname==='/store/apps/details'&&
      u.searchParams.getAll('id').length===1&&validPlay(id)&&
      u.searchParams.getAll('gl').every(v=>v.toUpperCase()==='US'))return ['android',id];
  }
  throw new Error('Use a numeric iOS ID, Android package or US store URL. Only the US is covered.');
}
function git(...args){
  try{
    return execFileSync('git',['--literal-pathspecs',...args],{timeout:5000,maxBuffer:65536,
      encoding:'utf8',stdio:['ignore','pipe','pipe'],env:{...process.env,GIT_NO_LAZY_FETCH:'1',GIT_ALLOW_PROTOCOL:'',GIT_NO_REPLACE_OBJECTS:'1'}});
  }catch{throw new Error('Cannot read both local commits. Fetch the base and head history first.')}
}
const words=s=>s.normalize('NFKC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu)??[];
function metadata(rev,root){
  check(/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(rev),'Supply both full lowercase commit IDs.');
  check(git('cat-file','-t',rev).trim()==='commit','Expected a commit.');
  const files=['name.txt','subtitle.txt','keywords.txt'];
  const paths=files.flatMap(f=>['en-US','default'].map(l=>root+'/'+l+'/'+f));
  const entries=git('ls-tree','-rz','--full-tree',rev,'--',...paths).split('\0').filter(Boolean);
  const records=new Map(entries.map(line=>{
    const [spec,path]=line.split('\t');
    return [path,spec.split(' ')];
  }));
  const tokens=new Set(),used=[];
  for(const file of files){
    const path=paths.find(p=>p.endsWith('/'+file)&&records.has(p));
    const [mode,type,id]=records.get(path)||[];
    check(type==='blob'&&['100644','100755'].includes(mode),'Missing or non-regular '+file+' in en-US and default. Review manually.');
    const text=git('cat-file','blob',id);
    check(!/[\0\uFFFD]/.test(text),'Expected UTF-8 metadata.');
    for(const w of words(text))tokens.add(w);
    used.push(path);
  }
  return {tokens,used};
}
function list(path){
  if(path===undefined)return null;
  const stat=statSync(path);
  check(stat.isFile()&&stat.size<=512000,'Use a plain text file of up to 500 KB.');
  const lines=readFileSync(path,'utf8').split(/\r?\n/).map(s=>s.trim().toLowerCase()).filter(Boolean);
  check(lines.length>0&&!lines.some(s=>s.includes(',')||s.includes('\t')||s.includes('\uFFFD')),'Use UTF-8 text with one phrase per line. Export just one column.');
  return new Set(lines);
}
function custom(file,store,id){
  const st=statSync(file);
  check(st.isFile()&&st.size<=2e6,'Use a saved US observation file under 2 MB.');
  let data;
  try{data=JSON.parse(readFileSync(file,'utf8').replace(/^\uFEFF/,''))}catch{throw Error('Invalid JSON file.')}
  check(data?.store===store&&data.id===id&&data.country==='US'&&Array.isArray(data.observations)&&data.observations.length>0&&data.observations.length<=100,'Check app ID, store, US and observation count.');
  const records=Object.create(null),sources=new Set(),dates=new Set(),keys=new Set();
  for(const r of data.observations){
    check(r?.id===id&&r.country==='US'&&r.store===store,'Different scope inside file.');
    const allowed=store==='ios'?['Apple App Store web','iTunes Search','iTunes Search (direct)']:['Google Play web'];
    check(allowed.includes(r.source)&&r.dataStatus==='observed','Use one known source and observed positions only.');
    check(Number.isSafeInteger(r.rank)&&Number.isSafeInteger(r.observedDepth)&&r.rank>=1&&r.rank<=r.observedDepth,'Position is outside the observed depth.');
    check(typeof r.checkedAt==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(r.checkedAt)&&Date.parse(r.checkedAt)<=Date.now()+3e5&&new Date(r.checkedAt).toISOString().slice(0,19)===r.checkedAt.slice(0,19),'Expected an observed UTC timestamp.');
    const k=r.keyword;
    check(typeof k==='string'&&k===k.trim()&&k.length<=80&&words(k).length&&!/[\p{Cc}\p{Cf}]/u.test(k)&&!keys.has(k.toLowerCase()),'Use distinct, single-line phrases.');
    records[k]=[r.rank,r.observedDepth,r.checkedAt];keys.add(k.toLowerCase());sources.add(r.source);dates.add(r.checkedAt.slice(0,10));
  }
  check(sources.size===1&&dates.size===1,'Separate different dates and sources.');
  return {records,source:[...sources][0],date:[...dates][0]};
}
function report(){
  const text={type:'string'},flag={type:'boolean'};
  const {values:v}=parseArgs({options:{app:text,rival:text,list:text,evidence:text,base:text,head:text,metadata:text,'fail-review':flag,json:flag,help:flag}});
  if(v.help||!process.argv.slice(2).length){console.log(usage);return}
  check(!!v.app,'Supply --app. Use --help for examples.');
  const [store,id]=listing(v.app);
  const diff=v.base!==undefined||v.head!==undefined;
  check(diff||!(v.metadata!==undefined||v['fail-review']),'Commit options need --base and --head.');
  check(!diff||store==='ios','Fastlane comparison is limited to US iOS metadata.');
  const supplied=v.evidence!==undefined;
  const index=supplied?custom(v.evidence,store,id):JSON.parse(readFileSync(new URL('../data/us-web.json',import.meta.url),'utf8'));
  const rival=v.rival===undefined?undefined:listing(v.rival);
  check(!rival||(!supplied&&store===rival[0]&&id!==rival[1]),'Use a different public ID from the same store and the bundled snapshot.');
  const other=rival&&index.positions[store+':'+rival[1]];
  const records=supplied?index.records:index.positions[store+':'+id];
  const source=supplied?index.source:store==='ios'?'Apple App Store web':'Google Play web';
  const next='Use another app, pass --evidence with a saved US observation, or approve a public search in the browser.';
  if(!records){
    console.log(v.json?JSON.stringify({status:'outside-sample',store,id,country:'US',date:index.date,rows:[],next}):
      'Outside the US sample. No ranking conclusion. '+next);
    process.exitCode=2;return;
  }
  const tracked=list(v.list);
  let base,head;
  if(diff){
    const root=v.metadata??'fastlane/metadata';
    check(root.split('/').every(s=>/^[a-zA-Z0-9_.-]+$/.test(s)&&!['.','..'].includes(s)),'Use a repository-relative metadata directory.');
    base=metadata(v.base,root);head=metadata(v.head,root);
  }
  const rows=Object.entries(records).map(([keyword,[rank,depth,utc]])=>{
    const terms=words(keyword);
    const had=diff&&terms.every(w=>base.tokens.has(w));
    const lost=had?[...new Set(terms.filter(w=>!head.tokens.has(w)))]:[];
    const state=!diff?'observed':!had?'incomplete before':lost.length?'review':'kept';
    const checker=store==='ios'?'app-store':'google-play';
    const app=store==='ios'?'https://apps.apple.com/us/app/id'+id:'https://play.google.com/store/apps/details?id='+id+'&gl=US';
    const recheck='https://asodock.com/tools/'+checker+'-keyword-rank-checker?'+new URLSearchParams({app,keyword,country:'US'});
    const match=other?.[keyword];
    check(!match||(match[1]===depth&&match[2]===utc),'Inconsistent evidence for the same search.');
    const rivalFields=rival?{rivalRank:match?.[0]??null,rivalStatus:match?'observed':'outside-observed-range'}:{};
    const searchUrl=store==='ios'?'https://apps.apple.com/us/iphone/search?'+new URLSearchParams({term:keyword}):
      'https://play.google.com/store/search?'+new URLSearchParams({q:keyword,c:'apps',hl:'en',gl:'US'});
    return {keyword,rank,depth,utc,state,lost,...rivalFields,...(!supplied&&{searchUrl}),...(tracked&&{tracked:tracked.has(keyword.toLowerCase())}),...(!supplied&&{recheck})};
  }).sort((a,b)=>Number(b.state==='review')-Number(a.state==='review')||a.rank-b.rank||a.keyword.localeCompare(b.keyword,'en'));
  const review=rows.filter(r=>r.state==='review').length;
  const result={status:'snapshot',store,id,source,country:'US',date:index.date,review,rows,
    basis:supplied?'user-file':'saved-sample',language:supplied?null:store==='ios'?null:'en',
    ...(rival&&{rival:rival[1],shared:rows.filter(x=>x.rivalRank).length}),...(rows.length<=1&&{next}),
    ...(diff&&{paths:{base:base.used,head:head.used}}),sample:supplied?'user file':'https://asodock.com/reports/us-app-keyword-coverage'};
  if(v.json)console.log(JSON.stringify(result,null,2));
  else{
    console.log('### '+id+' · US · '+source+' · saved '+index.date+'\n');
    console.log('| Phrase | Position / depth | Observed UTC | Coverage |'+(rival?' '+rival[1]+' |':'')+(tracked?' On list |':''));
    console.log('|---|---:|---|---|'+(rival?'---:|':'')+(tracked?'---|':''));
    for(const r of rows){
      const label=supplied?r.keyword.replace(/[^\p{L}\p{M}\p{N} ]/gu,c=>'&#'+c.codePointAt(0)+';'):'['+r.keyword+']('+r.recheck+')';
      console.log('| '+label+' | #'+r.rank+' / '+r.depth+' | '+r.utc+' | '+r.state+(r.lost.length?' · '+r.lost.join(', '):'')+' |'+(rival?' '+(r.rivalRank?'#'+r.rivalRank:'Outside depth')+' |':'')+(tracked?' '+(r.tracked?'yes':'no')+' |':''));
    }
    console.log(supplied?'\nLocal observation file. Keep this report private.':'\nSelected US searches only. Open a phrase to recheck.');
    if(rival)console.log(result.shared+' shared searches. Positions come from the same result sets. Competitor targeting remains unknown.');
    if(rows.length<=1)console.log(next);
    console.log('A missing word does not establish a ranking loss.');
    if(diff)console.log('Review '+review+' phrase(s). Compared whole words across title, subtitle and keyword field. Verify the live listing after release.');
  }
  if(review&&v['fail-review'])process.exitCode=1;
}
try{report()}catch(e){
  console.error(e.code?'Invalid options or unreadable input. Run --help.':e.message);process.exitCode=2;
}
