#!/usr/bin/env node
// Offline only. Keep other tools' estimates, drafts, links and scores out of the export.
import { readFile, stat } from 'node:fs/promises';
import { realpathSync } from 'node:fs';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { listing } from './rank.mjs';

const usage = 'evidence.mjs join APP_URL COUNTRY REPORT EVIDENCE.json [...] [--json]\n' +
  'evidence.mjs guard APP_URL COUNTRY BEFORE.json AFTER.json EVIDENCE.json [...] [--json]\n'+
  'evidence.mjs asc APP_URL COUNTRY OLD_INFO OLD_VERSION NEW_INFO NEW_VERSION EVIDENCE.json [...] [--json]\n'+
  'evidence.mjs fastlane APP_URL COUNTRY OLD_LOCALE_DIR NEW_LOCALE_DIR EVIDENCE.json [...] [--json]';
function check(ok,msg) { if(!ok) throw new Error(msg); }
const key = s => s.normalize('NFC').trim().replace(/\s+/gu,' ').toLowerCase();
const label = s => key(s).replace(/[\W_]/g,'');
const bare = s => s.trim().replace(/^(?:\*\*|[\x60])(.+?)(?:\*\*|[\x60])$/u,'$1').trim();
const phrase = x => typeof x==='string' && x.trim() && x.length<=80 && !/[\p{Cc}\p{Cf}]/u.test(x);
async function load(path) {
  const info=await stat(path);
  check(info.isFile() && info.size<=4_000_000,'Expected a file up to 4 MB.');
  return (await readFile(path,'utf8')).replace(/^\uFEFF/,'');
}
function json(s) { try {return JSON.parse(s);} catch {throw Error('Invalid JSON.');} }
function tabular(header, values) {
  check(header.length===values.length,'Row width differs from the header.');
  const fields=header.map(label);
  check(new Set(fields).size===fields.length,'Duplicate columns.');
  return Object.fromEntries(fields.map((k,i)=>[k,values[i]]));
}
function csv(s) {
  const rows=[]; let row=[],v='',quoted=false,closed=false;
  for(let i=0;i<s.length;i++){
    const c=s[i];
    if(quoted){
      if(c!=='"')v+=c;
      else if(s[i+1]==='"'){v+='"';i++;}
      else {quoted=false;closed=true;}
    } else if(c===','||c==='\n'||c==='\r'){
      row.push(v);v='';closed=false;
      if(c!==','){if(row.length>1||row[0])rows.push(row);row=[];if(c==='\r'&&s[i+1]==='\n')i++;}
    } else if(c==='"'&&!v&&!closed)quoted=true;
    else {check(!closed&&c!=='"','Malformed CSV.');v+=c;}
  }
  check(!quoted,'Unclosed CSV cell.');
  if(row.length||v||closed)rows.push([...row,v]);
  return rows.slice(1).map(r=>tabular(rows[0],r));
}
function markdown(s) {
  const result=[];
  const split=l=>l.trim().replace(/^\||\|$/g,'').split(/(?<!\\)\|/u).map(c=>bare(c.replace(/\\\|/g,'|')));
  const lines=s.split(/\r?\n/);let fence;
  for(let i=0;i<lines.length-1;i++){
    const marker=lines[i].trim().match(/^(\x60{3,}|~{3,})/)?.[1];
    if(marker){if(!fence)fence=marker;else if(marker.startsWith(fence))fence=null;continue;}
    if(fence||!lines[i].includes('|'))continue;
    const cols=split(lines[i]);
    if(!cols.some(c=>['keyword','phrase','searchterm'].includes(label(c))))continue;
    if(!split(lines[i+1]).every(c=>/^:?-{2,}:?$/.test(c)))continue;
    i+=2;
    for(;i<lines.length&&lines[i].includes('|');i++)result.push(tabular(cols,split(lines[i])));
    i--;
  }
  return result;
}
function scopedLink(value,app,country) {
  const ref=listing(value,country);
  if(!ref || ref.id!==app.id || ref.store!==app.store)return false;
  const url=new URL(value);
  const region=ref.store==='ios' ? url.pathname.match(/^\/([a-z]{2})\/app\//i)?.[1] : undefined;
  return (!region || region.toUpperCase()===country) &&
    url.searchParams.getAll('gl').every(value=>value.toUpperCase()===country);
}
function keywords(file,text,app,country) {
  let rows;
  if(/\.csv$/i.test(file)) rows=csv(text);
  else if(/\.md$/i.test(file)) rows=markdown(text);
  else {
    const v=json(text);
    rows=Array.isArray(v)?v:v?.ranked_keywords;
    check(Array.isArray(rows),'Expected keyword records or ranked_keywords.');
  }
  const keys=new Set();let excluded=0;
  for(const row of rows){
    check(row && typeof row==='object','Invalid keyword row.');
    const rec=tabular(Object.keys(row),Object.values(row));
    const word=rec.keyword??rec.phrase??rec.searchterm;
    const storeIsMarket=/^[a-z]{2}$/i.test(String(rec.store??'').trim());
    if(!phrase(word)||[rec.country,rec.storefront,rec.market,storeIsMarket?rec.store:null].some(x=>x!=null && String(x).trim().toUpperCase()!==country) ||
      [rec.idapp,rec.appid,rec.packageid,rec.packagename].some(x=>x!=null&&String(x).trim()!==app.id) ||
      [rec.platform,storeIsMarket?null:rec.store].some(x=>x!=null&&!(app.store==='android'?['android','googleplay','playstore']:['ios','appstore','appleappstore']).includes(label(String(x)))) ||
      (rec.appurl!=null&&!scopedLink(rec.appurl,app,country))){excluded++;continue;}
    keys.add(key(word));
  }
  check(keys.size,'No scoped keyword rows. Check the market, app and columns.');
  return {keys,excluded};
}
// Only a separately selected phrase can leave the local report.
export async function selectPhrase(url,country,file,keyword) {
  const app=listing(url,country);
  check(app && scopedLink(url,app,country),'Supply a public listing for the requested country.');
  check(phrase(keyword) && keyword===keyword.trim(),'Choose one exact public phrase.');
  const report={file,text:await load(file)};
  check(keywords(file,report.text,app,country).keys.has(key(keyword)),'Phrase missing from the selected report scope.');
  return {report,appUrl:app.appUrl,country,keyword};
}
function metadata(s,app,country){
  const m=json(s);
  check(m&&typeof m==='object'&&!Array.isArray(m),'Expected one listing object.');
  check((m.country==null||m.country===country)&&(m.appId==null||String(m.appId)===app.id)&&
    (m.store==null||m.store===app.store),'Wrong metadata scope.');
  const fields=['name','title','subtitle','keywords','shortDescription','short_description'].filter(k=>Object.hasOwn(m,k));
  check(fields.length && fields.every(k=>typeof m[k]==='string'),'Expected text metadata fields.');
  return {fields,values:fields.map(k=>key(m[k]))};
}
function coverage(m,q){
  const tokens=s=>s.match(/[\p{L}\p{N}\p{M}]+/gu)||[];
  const words=tokens(key(q));
  check(words.length,'Phrase has no words.');
  const exact=m.values.some(v=>v.split(',').some(part=>(' '+tokens(part).join(' ')+' ').includes(' '+words.join(' ')+' ')));
  const pool=new Set(m.values.flatMap(tokens));
  return exact?'phrase':words.every(w=>pool.has(w))?'words only':'incomplete';
}
function summarize(o,app,country,q,kind){
  const src=app.store==='android'?'Google Play web':kind==='catalog'?'iTunes Search':'Apple App Store web';
  check(o.id===app.id&&o.store===app.store&&o.country===country&&phrase(o.keyword)&&key(o.keyword)===key(q)&&
    (!o.appUrl||scopedLink(o.appUrl,app,country)),'Wrong observation scope.');
  const row={kind,keyword:q,state:o.dataStatus,...(['memory-cache','shared-cache'].includes(o.basis)?{cached:true}:{})};
  if(['failed','deferred','missing'].includes(row.state))return row;
  const observationLanguage = o.locale ?? o.pageLanguage?.requested;
  let playLanguageSource;
  if (app.store === 'android' && typeof observationLanguage === 'string') {
    try {
      playLanguageSource = Intl.getCanonicalLocales(observationLanguage)[0];
    } catch {
      throw new Error('Invalid observation language.');
    }
  }
  const sourceMatches = o.source === src ||
    (playLanguageSource && o.source === 'Google Play web · ' + playLanguageSource);
  const requestedLanguage = new URL(app.appUrl).searchParams.get('hl');
  check(!requestedLanguage || requestedLanguage === playLanguageSource,'Wrong observation language.');
  check(['observed','outside-observed-range'].includes(row.state)&&sourceMatches&&
    Number.isSafeInteger(o.observedDepth)&&o.observedDepth>0&&typeof o.checkedAt==='string'&&
    Number.isFinite(Date.parse(o.checkedAt))&&/(?:Z|[+-]\d\d:\d\d)$/.test(o.checkedAt),'Missing source, depth or time.');
  const valid=n=>Number.isSafeInteger(n)&&n>0&&n<=o.observedDepth;
  check(row.state==='observed'?valid(o.rank):o.rank==null,'Invalid position.');
  Object.assign(row,{source:o.source,time:new Date(o.checkedAt).toISOString(),depth:o.observedDepth,rank:o.rank??null});
  const p=o.productComparison;
  if(p?.status==='matched'){
    const rival=listing(p.app?.appUrl,country);
    if(rival&&scopedLink(p.app.appUrl,rival,country)&&rival.store===app.store&&rival.id!==app.id&&valid(p.app.rank)&&p.app.rank!==row.rank&&
       ['targetExcerpt','competitorExcerpt'].every(k=>typeof p.evidence?.[k]==='string'&&p.evidence[k].trim()))
      row.rival={url:rival.appUrl,rank:p.app.rank,appExcerpt:p.evidence.targetExcerpt.slice(0,260),rivalExcerpt:p.evidence.competitorExcerpt.slice(0,260)};
  }
  return row;
}
export function combine(appUrl,country,report,before,after,files) {
  const app=listing(appUrl,country);
  check(app,'Expected a public app URL and uppercase country code.');
  const filter=report&&keywords(report.file,report.text,app,country);
  const a=!filter&&metadata(before,app,country),b=!filter&&metadata(after,app,country);
  if(!filter)check(a.fields.join()===b.fields.join(),'Compare the same metadata fields.');
  const rows=[],seen=new Set();
  for(const data of files){
    check(data?.store===app.store&&data?.country===country&&data?.id===app.id&&data.observations?.length===1,'Expected one result for the requested app and market per file.');
    const o=data.observations[0],q=o?.keyword;
    check(phrase(q),'Missing phrase.');
    check(!filter||filter.keys.has(key(q)),'Result has no matching keyword in this market.');
    check(!seen.has(key(q)),'Use one snapshot per phrase. Compare dates separately.');
    seen.add(key(q));
    for(const [kind,value] of [[o.basis==='retained-web'?'retained':'web',o],['retained',o.retained],['catalog',o.catalog]]){
      if(!value)continue;
      check(kind!=='catalog'||app.store==='ios','Unexpected catalog.');
      const row=summarize(value,app,country,q,kind);
      if(kind==='web'&&row.state==='deferred'&&data.resume?.notBefore)
        row.retryAfter=new Date(data.resume.notBefore).toISOString();
      if(!filter){
        row.before=coverage(a,q);row.after=coverage(b,q);
        row.review=kind==='web'&&row.rank!=null&&
          (row.before==='phrase'&&row.after!=='phrase'||row.before==='words only'&&row.after==='incomplete');
      }
      rows.push(row);
    }
  }
  check(rows.length,'Missing evidence.');
  return {appUrl:app.appUrl,country,keywordsMatched:seen.size,
    ...(filter?{unmeasured:filter.keys.size-seen.size,excludedRows:filter.excluded}:{fields:a.fields}),rows};
}
const safe=s=>String(s).replace(/[\p{Cc}\p{Cf}]/gu,' ').replace(/[&<>\\|\x60*_[\]()!~]/g,c=>'&#'+c.charCodeAt(0)+';');
export function render(result){
  const lines=['### Storefront evidence · '+result.country,'','<'+result.appUrl+'>','',
    '| Phrase | Snapshot | Source · UTC | Position / depth | Same-use app | Metadata |',
    '| --- | --- | --- | --- | --- | --- |'];
  for(const r of result.rows){
    const src=r.source?r.source+' · '+r.time:'Unconfirmed';
    const pos=r.depth?(r.rank?'#'+r.rank:'Outside')+' / '+r.depth:r.state+(r.retryAfter?' · retry from '+r.retryAfter:'');
    const rival=r.rival?'[#'+r.rival.rank+']('+r.rival.url+')':'—';
    lines.push('| '+[safe(r.keyword),r.cached?'cached '+r.kind:r.kind,src,pos,rival,r.before?r.before+' → '+r.after+(r.review?' · review':''):'—'].join(' | ')+' |');
  }
  if(result.fields)lines.push('','Checked fields: '+result.fields.join(', ')+'. Coverage describes supplied text only. A loss of wording does not predict rank changes.');
  else lines.push('',result.unmeasured+' other scoped phrases have no supplied result. '+result.excludedRows+' rows excluded.');
  lines.push('','Positions apply only to the stated source and time. Retained and catalog results cannot establish a current web rank.');
  return lines.join('\n');
}
async function iosSnapshot(mode,paths) {
  if(mode==='asc'){
    const [info,version]=await Promise.all(paths.map(async p=>json(await load(p))));
    check(typeof info?.subtitle==='string'&&typeof version?.keywords==='string','Expected ASC subtitle and keywords.');
    return JSON.stringify({name:info.name,subtitle:info.subtitle,keywords:version.keywords});
  }
  const fields=['name','subtitle','keywords'];
  const values=await Promise.all(fields.map(k=>load(join(paths[0],k+'.txt'))));
  return JSON.stringify(Object.fromEntries(fields.map((k,i)=>[k,values[i]])));
}
export async function run(args){
  const raw=args.at(-1)==='--json';
  const [cmd,url,country,...files]=raw?args.slice(0,-1):args;
  const count=({join:1,guard:2,asc:4,fastlane:2})[cmd];
  check(Number.isInteger(count)&&files.length>count&&files.length<=count+50,usage);
  const paths=files.splice(0,count),file=paths[0];
  let text,next;
  if(cmd==='asc'||cmd==='fastlane'){
    check(listing(url,country)?.store==='ios','Expected an iOS listing.');
    const locales=paths.map(p=>basename(p).replace(/\.json$/i,''));
    check(new Set(locales).size===1&&/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(locales[0]),'Supply matching locale names.');
    text=await iosSnapshot(cmd,paths.slice(0,count/2));
    next=await iosSnapshot(cmd,paths.slice(count/2));
  } else {
    text=await load(file);
    next=cmd==='guard'?await load(paths[1]):null;
  }
  const data=[];
  for(const path of files)data.push(json(await load(path)));
  const output=combine(url,country,cmd==='join'?{file,text}:null,text,next,data);
  return raw?JSON.stringify(output,null,2):render(output);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(realpathSync(process.argv[1])).href){
  try{console.log(await run(process.argv.slice(2)));}
  catch(e){console.error(e.message);process.exitCode=2;}
}
