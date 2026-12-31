// Canonical source in asodock-cli. The standalone release-check skill ships a copy.
import { lstat, readFile } from 'node:fs/promises';
import { realpathSync } from 'node:fs';
import { join, basename } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runSheet } from './sheet.mjs';

function check(ok, message) { if (!ok) throw Error(message); }
const norm = s => s.normalize('NFKC').toLowerCase().replace(/\s+/gu,' ').trim();
const safe = s => typeof s === 'string' && s.trim() === s && s.length <= 80 && /[\p{L}\p{N}]/u.test(s) &&
  !/^[=+@-]/u.test(norm(s)) && !/[\p{Cc}\p{Cf}]/u.test(s);
const idOK = (store,id) => typeof id === 'string' && id.length <= 180 &&
  (store === 'ios' ? /^\d{5,15}$/ : /^[A-Za-z]\w*(?:\.[A-Za-z]\w*)+$/).test(id);
const number = s => /^[1-9]\d*$/.test(s) && Number.isSafeInteger(+s) ? +s : null;
const stamp = s => /^\d{4}-\d\d-\d\d(?:T\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d))?$/.test(s) &&
  Number.isFinite(Date.parse(s)) && new Date(s.slice(0,10)).toISOString().slice(0,10) === s.slice(0,10);
const columns = {
  appId:['app','appid','packageid','packagename'], store:['store','platform'], country:['country','market','storefront'],
  language:['language','locale','searchlanguage'], keyword:['keyword','phrase','query','searchterm'],
  rank:['rank','position','currentrank'], previousRank:['previousrank','priorrank'], checkedAt:['checkedat','date','observedat'],
  source:['source','provider'], observedDepth:['depth','observeddepth','resultdepth'], version:['version','appversion']
};

export function table(text, delimiter = ',') {
  check(text.length <= 4_000_000 && !/[\0\uFFFD]/u.test(text),'Use a UTF-8 report up to 4 MB.');
  text = text.replace(/^\uFEFF/u,'');
  const rows = [];
  let row = [], cell = '', quoted = false, closed = false;
  for (let i = 0; i <= text.length; i++) {
    const c = text[i] ?? '\n';
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i+1] === '"') { cell += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (c === delimiter || c === '\n' || c === '\r') {
      row.push(cell.trim());
      check(row.length <= 100, 'Too many columns.');
      cell = ''; closed = false;
      if (c !== delimiter) {
        if (row.some(Boolean)) rows.push(row);
        check(rows.length <= 5001, 'Use at most 5,000 rows.');
        row = [];
        if (c === '\r' && text[i+1] === '\n') i++;
      }
    } else if (c === '"' && !cell && !closed) quoted = true;
    else { check(!closed && c !== '"','Malformed quoted cell.'); cell += c; }
  }
  check(!quoted && rows.length > 1, 'Expected a header and complete data rows.');
  const header = rows.shift().map(s => {
    const key = norm(s).replace(/[\s_-]/g,'');
    check(!['appurl','listingurl','applicationid','storecountry','packagenameid','localeid'].includes(key),'Map app and scope columns to appId, store, country and language.');
    return Object.keys(columns).find(k => columns[k].includes(key)) ?? null;
  });
  const fields = header.filter(Boolean);
  check(fields.includes('keyword') && new Set(fields).size === fields.length, 'Map one keyword column and remove ambiguous headers.');
  return rows.map(values => {
    check(values.length === header.length, 'Row width differs from header.');
    return Object.fromEntries(header.flatMap((k,i) => k ? [[k,values[i] === '-' ? '' : values[i]]] : []));
  });
}

const tokens = s => norm(s).match(/[\p{L}\p{N}\p{M}]+/gu) ?? [];
export function coverage(store, before, after, keyword) {
  const keys = store === 'ios' ? ['title','subtitle','keywordField'] : ['title','shortDescription'];
  const words = tokens(keyword);
  if (!words.length || ![before,after].every(m => keys.every(k => typeof m?.[k] === 'string'))) return 'unknown';
  const inspect = m => {
    const pool = new Set(keys.flatMap(k => tokens(m[k])));
    const exact = keys.filter(k => (k==='keywordField' ? m[k].split(',') : [m[k]])
      .some(v => (' '+tokens(v).join(' ')+' ').includes(' '+words.join(' ')+' ')));
    return {exact, all:words.every(w => pool.has(w))};
  };
  const a = inspect(before), b = inspect(after);
  if (b.exact.length) return !a.all ? 'added' : a.exact.length && !a.exact.some(k=>b.exact.includes(k)) ? 'moved' : 'exact';
  if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u.test(keyword)) return 'unknown';
  return b.all ? 'words' : a.all ? 'lost' : 'absent';
}

function select(rows,scope) {
  const {store,appId,country,language,version,protectedKeywords: phrases} = scope;
  check(['ios','android'].includes(store) && idOK(store,appId) && typeof country==='string' && /^[A-Z]{2}$/.test(country) &&
    typeof language==='string' && /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i.test(language) && safe(version),
    'Confirm appId, store, country, language and version.');
  check(Array.isArray(phrases) && phrases.length && phrases.length<=5 && phrases.every(safe) &&
    new Set(phrases.map(norm)).size === phrases.length, 'Select one to five distinct public phrases.');
  const source = {appId,store,country,language,version};
  for (const m of [scope.before,scope.after]) {
    if(m!==undefined)check(m && typeof m==='object' && !Array.isArray(m) &&
      ['store','appId','country','language'].every(k=>m[k]===undefined || m[k]===source[k]),'Metadata scope mismatch.');
  }
  const selected = new Map(phrases.map(keyword=>[norm(keyword),{keyword,external:[]}]));
  let excluded = 0, duplicates = 0;
  const seen = new Set();
  for (const row of rows) {
    const match = safe(row.keyword) && selected.get(norm(row.keyword));
    const platform = row.store && norm(row.store).replaceAll(' ','');
    const actual = {...row,store:['ios','appstore','appleappstore'].includes(platform)?'ios':
      ['android','playstore','googleplay'].includes(platform)?'android':platform};
    if (!match || Object.keys(source).some(k=>actual[k] &&
      (k==='appId' || k==='version' ? actual[k] !== source[k] : norm(actual[k]) !== norm(source[k])))) { excluded++; continue; }
    const missing = Object.keys(columns).filter(k=>!row[k]);
    const rank = number(row.rank), depth = number(row.observedDepth), previousRank = number(row.previousRank);
    const invalid = [];
    if (row.rank && (!rank || depth && rank > depth)) invalid.push('rank');
    if (row.observedDepth && !depth) invalid.push('observedDepth');
    if (row.previousRank && !previousRank) invalid.push('previousRank');
    if (row.checkedAt && !stamp(row.checkedAt)) invalid.push('checkedAt');
    if (row.source && !safe(row.source)) invalid.push('source');
    const complete = !invalid.length && missing.every(k=>k==='previousRank' || k==='version');
    const record = {basis:'external-file',dataStatus:complete?'reported':'incomplete',rank:complete?rank:null,
      reportedRank:rank,previousRank,observedDepth:depth,checkedAt:stamp(row.checkedAt)?row.checkedAt:null,
      source:safe(row.source)?row.source:null,missing,invalid};
    const key = JSON.stringify([norm(match.keyword),record]);
    if (seen.has(key)) { duplicates++; continue; }
    seen.add(key);
    match.external.push(record);
  }
  const items = [...selected.values()];
  check(items.every(r=>r.external.length),'A selected phrase has no matching row. Confirm app, country, language, version and store.');
  return {source,items,excluded,duplicates};
}

function validatePlan(plan,scope) {
  const {store,appId,version,language,locale = language,before,after} = scope;
  check(store==='ios' && plan?.appId===appId && plan.version===version && plan.dryRun===true && !plan.applied &&
    Array.isArray(plan.updates) && (plan.adds==null || Array.isArray(plan.adds)), 'Expected an ASC keyword dry run for the selected iOS app and version.');
  const changes = [...plan.updates,...(plan.adds??[])].filter(r=>r?.locale===locale);
  const change = changes[0];
  check(changes.length===1 && change.scope==='version' && change.version===version && change.field==='keywords' &&
    typeof change.from === 'string' && (typeof change.to==='string' || change.reason==='field cleared locally' && change.to===undefined) &&
    change.from===before?.keywordField && (change.to??'')===after?.keywordField &&
    change.from !== (change.to??''), 'No matching ASC keyword update. Verify locale, version and both keyword fields.');
}

export async function inspect(rows,scope,{plan,allowPublic=false,request=fetch}={}) {
  const {source,items,excluded,duplicates} = select(rows,scope);
  const cross = scope.androidAppId !== undefined;
  if (cross) check(source.store==='ios' && idOK('android',scope.androidAppId) && !plan &&
    scope.before===undefined && scope.after===undefined && scope.confirmPair===true,
    'Confirm the iOS and Android pairing explicitly. Review drafts separately.');
  if (plan) validatePlan(plan,scope);
  const target = cross ? {appId:scope.androidAppId,store:'android',country:source.country,language:source.language} : source;
  const appUrl = target.store==='ios' ? 'https://apps.apple.com/'+target.country.toLowerCase()+'/app/id'+target.appId :
    'https://play.google.com/store/apps/details?id='+target.appId+'&gl='+target.country;
  const fields = target.store==='ios' ? ['title','subtitle','keywordField'] : ['title','shortDescription'];
  const skipped = !cross && fields.every(k=>typeof scope.before?.[k]==='string' && scope.before[k]===scope.after?.[k]);
  if (allowPublic) check(scope.allowPublic===true && !skipped,
    'Verify the preview, then explicitly approve public lookup in the scope file. Unchanged metadata needs no lookup.');
  // Never reuse arbitrary report fields as a request, endpoint or command.
  const selected = items.map(({keyword})=>({keyword,appUrl,country:target.country,allowPublic,request:'recheck'}));
  const reviewed = await runSheet(selected,{allowPublic,request});
  const observations = items.map(({keyword,external},index)=>{
    const {status,current,retryAfterSeconds} = reviewed[index].asodock;
    const language = current?.language ?? null;
    const wrongLanguage = current && (!language || typeof language!=='string' ||
      ![norm(target.language),norm(target.language).split('-')[0]].includes(norm(language)) &&
      !(!target.language.includes('-') && norm(language).split('-')[0]===norm(target.language)));
    const dataStatus = !allowPublic ? 'not-requested' : wrongLanguage ? 'language-unconfirmed' : current?.dataStatus ?? status;
    const coverageState = cross ? null : skipped ? 'skipped' : coverage(target.store,scope.before,scope.after,keyword);
    const prior = !cross && external.length===1 ? external[0].rank : null;
    return {keyword,coverage:coverageState,external,dataStatus,rank:wrongLanguage?null:current?.rank??null,
      observedDepth:current?.observedDepth??null,source:current?.source??null,language,
      checkedAt:current?.checkedAt??null,basis:current?.basis??null,
      insufficientDepth:!!(prior && dataStatus==='outside-observed-range' && current.observedDepth < prior),
      retryAfterSeconds:retryAfterSeconds??null};
  });
  const delay = Math.max(...observations.map(r=>r.retryAfterSeconds??0));
  return {schema:'asodock.release.v1',sourceScope:source,targetScope:target,appUrl,excluded,duplicates,
    ...(plan?{asc:'verified-keyword-diff'}:{}),observations,
    resume:delay>0 && delay<=31536000 ? {notBefore:new Date(Date.now()+delay*1000).toISOString()}:null};
}

async function read(path,json=false) {
  try {
    const entry = await lstat(path);
    if (!entry.isFile() || entry.size>4_000_000) throw Error();
    const raw = new TextDecoder('utf-8',{fatal:true}).decode(await readFile(path));
    return json ? JSON.parse(raw) : raw;
  } catch { throw Error('Check the selected UTF-8 input files, format and size (4 MB each).'); }
}
async function fastlane(dir,scope) {
  const ios = scope.store==='ios';
  check(basename(dir)===(scope.locale??scope.language) && (await lstat(dir)).isDirectory(),'Use matching Fastlane locale folders.');
  const files = ios ? {title:'name',subtitle:'subtitle',keywordField:'keywords'} :
    {title:'title',shortDescription:'short_description'};
  const result = {};
  for (const [key,name] of Object.entries(files)) result[key]=(await read(join(dir,name+'.txt'))).trim();
  return result;
}

export async function release(args,request=fetch) {
  const [file,config,...rest] = args;
  const sample = file==='sample';
  const allowPublic = rest.at(-1)==='--allow-public';
  if (allowPublic) rest.pop();
  const [option,a,b,...extra] = rest;
  check(file && config && !extra.length &&
    (sample ? ['astro','applyra'].includes(config) && !option && !allowPublic :
      /\.(?:csv|tsv)$/i.test(file) && (!option || option==='--asc' && a && !b || option==='--fastlane' && a && b)),
    'Usage: release sample astro|applyra OR release REPORT.csv SCOPE.json [--asc PLAN.json | --fastlane BEFORE_DIR AFTER_DIR] [--allow-public]');
  const base = new URL('./examples/', import.meta.url);
  const scope = await read(sample ? new URL(config+'.json',base) : config,true);
  check(scope && typeof scope==='object' && !Array.isArray(scope), 'Use a JSON scope object.');
  const text = await read(sample ? new URL(config+'.csv',base) : file);
  const rows = table(text,/\.tsv$/i.test(file)?'\t':',');
  if (option==='--fastlane') {
    check(!scope.before && !scope.after,'Choose Fastlane folders or explicit metadata.');
    scope.before = await fastlane(a,scope);
    scope.after = await fastlane(b,scope);
  }
  const asc = option==='--asc' || sample && config==='applyra';
  const plan = asc ? await read(sample ? new URL('asc-diff.json',base) : a,true) : undefined;
  check(!asc || plan, 'Expected an ASC diff.');
  const result = await inspect(rows,scope,{plan,allowPublic,request});
  return {...(sample?{synthetic:true}:{}),...result};
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  try { console.log(JSON.stringify(await release(process.argv.slice(2)),null,2)); }
  catch (error) { console.error(error.message); process.exitCode=2; }
}
