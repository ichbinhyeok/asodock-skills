#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const help = `ASODock • public storefront evidence

  asodock start APP_URL [COUNTRY] --allow-public [--wait]
  asodock resume PREVIOUS.json --allow-public [--wait]

  asodock compare APP_URL COUNTRY "exact phrase" --allow-public [--json | --snapshot | --link]
  asodock search ios|android COUNTRY "exact phrase" --allow-public [--json]
  asodock review first.json [--link]
  asodock format saved.json [--link]
  asodock diff baseline.json later.json

Start, resume, compare and search send a request. Approve sending the public listing
or store, country and query to asodock.com with --allow-public. Start checks one
inferred phrase. Only --wait permits automatic retries. No API key.
--snapshot saves rank fields only. --json prints untrusted raw store data. --link puts the query and app in a browser URL.
Format and diff read saved responses locally. Use separate files for separate observations.`;
const fail = message => { throw new Error(message); };
const assert = (ok, why) => { if (!ok) fail(why); };
const text = value => String(value ?? '').replace(/[\p{Cc}\p{Cf}]/gu, ' ')
  .replace(/[\\`*_~\[\]|#]/g, c => '\\' + c).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const countryOk = country => typeof country === 'string' && /^[A-Z]{2}$/.test(country);
const phraseOk = s => typeof s === 'string' && s && s.length <= 80 && s === s.trim() && !/[\p{Cc}]/u.test(s);
const validRank = (n, depth) => Number.isInteger(n) && n > 0 && n <= depth;
const normalize = s => s.normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim();

function listing(value, country) {
  if (typeof value !== 'string' || value.length > 1200 || !countryOk(country)) return;
  const url = URL.parse(value);
  if (!url || url.username || url.password || url.protocol !== 'https:') return;
  if (url.host === 'apps.apple.com') {
    const id = /^\/(?:[a-z]{2}\/)?app\/(?:[^/]+\/)?id(\d+)\/?$/i.exec(url.pathname)?.[1];
    if (id) return { store:'ios', id, appUrl:'https://apps.apple.com/' + country.toLowerCase() + '/app/id' + id };
  }
  if (url.host === 'play.google.com' && url.pathname === '/store/apps/details') {
    const ids = url.searchParams.getAll('id');
    if (ids.length !== 1 || !/^[a-z0-9_]+(?:\.[a-z0-9_]+)+$/i.test(ids[0])) return;
    const marketUrl = new URL('https://play.google.com/store/apps/details');
    marketUrl.searchParams.set('id',ids[0]);
    marketUrl.searchParams.set('gl',country);
    const languages = url.searchParams.getAll('hl');
    if (languages.length) {
      if (languages.length !== 1 || !languages[0] || languages[0].length > 100) return;
      const tag = languages[0].replace(/^([a-z]{2,3})_([a-z]{2}|\d{3})$/iu,'$1-$2');
      try {
        marketUrl.searchParams.set('hl',Intl.getCanonicalLocales(tag)[0]);
      } catch {
        return;
      }
    }
    return { store:'android', id:ids[0], appUrl:marketUrl.href };
  }
}

function checkResponse(data, expected) {
  const { store, country, id, observations } = data ?? {};
  assert(countryOk(country) && ['ios','android'].includes(store), 'Unrecognized store or market.');
  const search = Array.isArray(data.leaders);
  const r = search ? data : observations?.[0];
  assert(search ? id == null : Array.isArray(observations) && observations.length === 1, 'Expected a single observation.');
  assert(phraseOk(r?.keyword), 'Missing exact query.');
  if (expected) assert(expected.store === store && expected.country === country && expected.id === id &&
    normalize(r.keyword) === normalize(expected.keyword), 'Response scope differs from the requested search.');
  for (const key of ['store','country','id']) assert(r[key] == null || r[key] === data[key], 'Inconsistent scope.');
  const expectedLanguage = expected?.appUrl ? new URL(expected.appUrl).searchParams.get('hl') : null;
  if (expectedLanguage) assert((r.locale ?? r.pageLanguage?.requested) === expectedLanguage,
    'Response language differs from the requested search.');
  const app = search ? null : listing(data.appUrl ?? r.appUrl ?? (store === 'ios' ?
    'https://apps.apple.com/app/id' + id : 'https://play.google.com/store/apps/details?id=' + id), country);
  assert(search || (app?.store === store && app.id === id), 'App ID mismatch.');
  const depth = r.observedDepth;
  const outside = r.dataStatus === 'outside-observed-range';
  const recorded = search ? r.leaders.length>0 && r.leaders.every(row => validRank(row.rank, depth)) :
    outside ? r.rank == null : r.dataStatus === 'observed' && validRank(r.rank,depth);
  assert(recorded && !['failed','deferred','missing'].includes(r.dataStatus) &&
    typeof r.source === 'string' && r.source.trim() && typeof r.checkedAt === 'string' &&
    Number.isFinite(Date.parse(r.checkedAt)) && Number.isInteger(depth) && depth > 0,
    'Incomplete observation (' + text(r.dataStatus ?? 'unknown') + '). No rank claim. ' + retryHint(data.retryAfterSeconds,r.retryAfterSeconds));
  return { store, country, app, r, search, outside };
}

function retryHint(...values) {
  const seconds = Math.max(0,...values.map(Number).filter(Number.isSafeInteger));
  return seconds ? 'Retry after ' + seconds + ' seconds.' : '';
}

function report(view, flags, saved) {
  const { r, country, store, app, outside, search } = view;
  const result = [
    '### ' + (store === 'ios' ? 'App Store' : 'Google Play') + ' · ' + country + ' · ' + text(r.keyword) + ' · page language ' + text(r.pageLanguage?.reported ?? r.locale ?? 'unknown'), '',
    text(r.source) + ' · ' + text(r.checkedAt) + ' · ' + r.observedDepth + ' results' +
      (saved ? ' · saved observation' : '') + (r.basis ? ' · capture method ' + text(r.basis) : ''), ''
  ];
  if (search) {
    for (const row of r.leaders) {
      const id = String(row.id ?? '');
      const safe = store === 'ios' ? /^\d+$/.test(id) : /^[a-z0-9_]+(?:\.[a-z0-9_]+)+$/i.test(id);
      result.push('- #' + row.rank + (safe ? ' · ' + text(id) : ''));
    }
    result.push('', 'These are organic search results. Product similarity and query volume are unverified.');
    return result.join('\n');
  }
  result.push('- <' + app.appUrl + '> · ' + (outside ? 'Outside the observed results' : '#' + r.rank));
  const p = r.productComparison, rival = listing(p?.app?.appUrl, country);
  if (p?.status === 'matched' && rival?.store === store && rival.id !== app.id && validRank(p.app.rank,r.observedDepth)
    && [p.evidence?.targetExcerpt,p.evidence?.competitorExcerpt].every(x => typeof x === 'string' && x.trim())) {
    result.push('- Same-use comparison · #' + p.app.rank + ' <' + rival.appUrl + '>');
  } else {
    const candidate=r.comparisonCandidate, link=listing(candidate?.appUrl,country);
    if(link?.store===store && link.id!==app.id && validRank(candidate.rank,r.observedDepth) && candidate.rank!==r.rank)
      result.push('- Comparison candidate · #'+candidate.rank+' <'+link.appUrl+'>');
    else result.push('- No same-use match confirmed in this observation.');
  }
  if (flags.has('--link')) {
    const base = store === 'ios' ? 'app-store' : 'google-play';
    const params = new URLSearchParams({app:app.appUrl,country,keyword:r.keyword});
    result.push('', '[Review this search in ASODock](https://asodock.com/tools/' + base + '-keyword-rank-checker?' + params + ')');
  }
  return result.join('\n');
}

export function snapshot({store,country,app,r,outside}) {
  const {keyword,source,checkedAt,observedDepth,dataStatus,locale,pageLanguage} = r;
  return {store, country, id:app.id, appUrl:app.appUrl, observations:[{
    keyword, source, checkedAt, observedDepth, dataStatus, rank:outside ? null : r.rank,
    locale, pageLanguage:{reported:pageLanguage?.reported, requested:pageLanguage?.requested}
  }]};
}

async function saved(path) {
  const raw = await readFile(path,'utf8');
  try { return JSON.parse(raw.replace(/^\uFEFF/u,'')); }
  catch { fail('Expected UTF-8 JSON. Use --json to save a response.'); }
}

function compare(before, after) {
  assert(before.app && after.app, 'A change review needs two app observations.');
  const a = before.r, b = after.r;
  assert(before.store === after.store && before.country === after.country && before.app.id === after.app.id &&
    normalize(a.keyword) === normalize(b.keyword) && a.source === b.source && a.locale === b.locale && a.observedDepth === b.observedDepth &&
    a.pageLanguage?.reported === b.pageLanguage?.reported && a.pageLanguage?.requested === b.pageLanguage?.requested,
    'Different app, market, query, depth, language or source. Keep these results separate.');
  assert(Date.parse(a.checkedAt) < Date.parse(b.checkedAt), 'Use a later observation. A repeated cache entry is not a new check.');
  const delta = a.rank - b.rank;
  const change = before.outside || after.outside ? 'Outside at least one observed result set. No numeric change.' :
    delta === 0 ? 'Same observed position.' : (delta > 0 ? 'Up ' : 'Down ') + Math.abs(delta) + ' positions.';
  return [report(before,new Set(),true), report(after,new Set(),true),
    change + ' These observations cannot establish what caused a change.'].join('\n\n');
}

export { listing, saved, checkResponse, compare };
// Only pass fields needed to resume the approved query or review its position.
// Listing text and remote instructions stay outside the agent's saved result.
function publicResult(data, checkpoint, app) {
  const {country, keyword, notBefore} = checkpoint;
  const {store, id, appUrl} = app;
  const clean = row => {
    if (!row) return;
    assert(['id','store','country'].every(k => row[k] == null || row[k] === ({id,store,country})[k]) &&
      phraseOk(row.keyword) && normalize(row.keyword) === keyword &&
      (!row.appUrl || listing(row.appUrl,country)?.appUrl === appUrl), 'Different observation scope.');
    const {rank, observedDepth, checkedAt, source, dataStatus, locale, pageLanguage, basis} = row;
    assert(['observed','outside-observed-range','deferred','failed','missing'].includes(dataStatus),'Unknown observation state.');
    const item={store,id,appUrl,country,keyword,dataStatus,rank:rank??null};
    if (['observed','outside-observed-range'].includes(dataStatus)) {
      const known = store==='ios' ? /^(Apple App Store web|(?:Apple )?iTunes Search(?: \(direct\))?)$/ :
        /^Google Play web(?: · [a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*)?$/;
      assert(typeof source==='string' && known.test(source),'Unexpected source.');
      checkResponse({store,country,id,observations:[row]}, {...app,country,keyword});
      const language = v => typeof v==='string' && /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(v) ? v : null;
      Object.assign(item,{observedDepth,source,checkedAt:new Date(checkedAt).toISOString(),locale:language(locale),
        pageLanguage:{reported:language(pageLanguage?.reported),requested:language(pageLanguage?.requested)}});
      if(['live','shared-cache','memory-cache','retained-web','retained-catalog'].includes(basis))item.basis=basis;
      const p=row.productComparison, rival=listing(p?.app?.appUrl,country);
      if(p?.status==='matched' && rival?.store===store && rival.id!==id && validRank(p.app.rank,observedDepth) &&
        p.app.rank!==rank && [p.evidence?.targetExcerpt,p.evidence?.competitorExcerpt].every(x=>typeof x==='string'&&x.trim()))
        item.comparisonCandidate={appUrl:rival.appUrl,rank:p.app.rank};
    } else {
      assert(rank==null,'No numeric rank on an unavailable row.');
      if(Number.isSafeInteger(row.retryAfterSeconds)&&row.retryAfterSeconds>0)item.retryAfterSeconds=row.retryAfterSeconds;
    }
    return item;
  };
  const row=data.observations?.[0], current=clean(row);
  if (current && ['retained','catalog'].includes(row.fallback) && row[row.fallback]) {
    current.fallback=row.fallback;
    current[row.fallback]=clean(row[row.fallback]);
  }
  const result={store,id,appUrl,country,observations:current?[current]:[],checkpoint};
  if(data.status==='needs-keyword')result.status='needs-keyword';
  if(notBefore)result.resume={notBefore,tool:'compare_public_keyword_ranks',
    arguments:{appUrl,country,keyword,continuation:'retry'}};
  if(Array.isArray(data.discovery?.candidates)) {
    result.discovery={candidates:data.discovery.candidates.slice(0,2).filter(c=>phraseOk(c?.keyword) &&
      ['title','description','extra'].includes(c.field) && typeof c.evidence==='string' && c.evidence.trim())
      .map(c=>({keyword:c.keyword,field:c.field,derived:c.derived===true,hasEvidence:true}))};
  }
  return result;
}

async function linkCheck(command, rest, request) {
  const flags=rest.filter(x=>x.startsWith('--'));
  const [subject,market,...extra]=rest.filter(x=>!x.startsWith('--'));
  assert(flags.includes('--allow-public') && flags.every(x=>['--allow-public','--wait'].includes(x)),
    'Approve the public listing and its search with --allow-public.');
  assert(subject && !extra.length && (command==='start'||!market),help);
  const scope=command==='resume'?(await saved(subject)).checkpoint:null;
  if(command==='resume')assert(scope?.version===1 && (scope.keyword===undefined||phraseOk(scope.keyword)),'Use a checkpoint from start or resume.');
  const url=URL.parse(scope?scope.appUrl:subject);
  const country=(scope?scope.country:market??(url?.hostname==='apps.apple.com'?url.pathname.match(/^\/([a-z]{2})\/app\//i)?.[1]:url?.searchParams.get('gl'))??'US')?.toUpperCase();
  const app=listing(url?.href,country);
  assert(app,'Use a public app link and supported country.');
  let keyword=scope?.keyword, notBefore=scope?.notBefore;
  let continuation=scope?(notBefore?'retry':'recheck'):undefined;
  if(scope && !notBefore)assert(keyword,'Supply an exact phrase with compare.');
  for(let attempt=0;attempt<3;attempt++){
    if(notBefore) {
      const delay=Date.parse(notBefore)-Date.now();
      assert(Number.isFinite(delay),'Invalid checkpoint time.');
      if(delay>0){
        assert(flags.includes('--wait') && delay<=240000,'Retry no earlier than '+notBefore+'. Keep your checkpoint.');
        await new Promise(resolve=>setTimeout(resolve,delay));
      }
    }
    const input={appUrl:app.appUrl,country,keyword,continuation};
    const response=await request('https://asodock.com/mcp/public',{method:'POST',redirect:'error',
      headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream','User-Agent':'ASODock-Skills/1.6.1'},
      body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'compare_public_keyword_ranks',arguments:input}}),
      signal:AbortSignal.timeout(45000)});
    const rpc=await response.json().catch(()=>null);
    const data=rpc?.result?.structuredContent;
    assert(response.ok && rpc?.id===1 && rpc.jsonrpc==='2.0' && data,'No usable response. Keep the prior file.');
    const row=data.observations?.[0],seed=data.discovery?.candidates?.[0];
    if(!keyword && seed) {
      assert(seed.evidence && ['title','description','extra'].includes(seed.field) && phraseOk(seed.keyword),'Missing listing evidence.');
      keyword=normalize(seed.keyword);
    }
    if(data.store||row)assert(data.store===app.store && data.id===app.id && data.country===country,'Listing scope mismatch.');
    if(row)assert(phraseOk(row.keyword) && normalize(row.keyword)===keyword && data.observations.length===1,'Phrase mismatch.');
    if(row) {
      for (const key of ['store','country','id']) assert(row[key]==null || row[key]===data[key],'Observation scope mismatch.');
      if(row.dataStatus!=='observed')assert(row.rank==null,'Unexpected rank for an unavailable row.');
      if(row.dataStatus==='outside-observed-range')assert(row.source && Number.isFinite(Date.parse(row.checkedAt)) &&
        Number.isSafeInteger(row.observedDepth) && row.observedDepth>0,'Missing observation depth, source or time.');
    }
    const language = new URL(app.appUrl).searchParams.get('hl');
    if(language && ['observed','outside-observed-range'].includes(row?.dataStatus))
      assert((row.locale ?? row.pageLanguage?.requested)===language,'Response language differs from requested language.');
    if(row?.dataStatus==='observed')assert(row.source && Number.isFinite(Date.parse(row.checkedAt)) &&
      Number.isSafeInteger(row.observedDepth) && validRank(row.rank,row.observedDepth),'Invalid rank evidence.');
    notBefore=data.resume?.notBefore;
    if(notBefore){ assert(Number.isFinite(Date.parse(notBefore)),'Invalid retry time.'); notBefore=new Date(notBefore).toISOString(); }
    assert(row || notBefore || data.status==='needs-keyword','No observation was returned.');
    if(data.resume){
      const next=data.resume.arguments;
      assert(notBefore && (!data.resume.tool || data.resume.tool==='compare_public_keyword_ranks') &&
        (!next || (listing(next.appUrl,country)?.appUrl===app.appUrl && next.country===country &&
          (next.keyword===keyword || (phraseOk(next.keyword) && normalize(next.keyword)===keyword)) &&
          next.continuation==='retry' && Object.keys(next).every(k=>['appUrl','country','keyword','continuation'].includes(k)))),
        'Retry scope mismatch. Keep the original request.');
    }
    const checkpoint={version:1,appUrl:app.appUrl,country,keyword,notBefore};
    if(!flags.includes('--wait') || !notBefore || attempt===2 || Date.parse(notBefore)-Date.now()>240000)
      return JSON.stringify(publicResult(data,checkpoint,app),null,2);
    continuation='retry';
  }
}

function releaseReview(data, flags) {
  const {store, country, id, observations, discovery, checkpoint} = data ?? {};
  const row=observations?.[0];
  assert(Array.isArray(observations) && observations.length===1 && phraseOk(row?.keyword), 'Choose one public observation.');
  const url=store==='ios'?'https://apps.apple.com/app/id'+id:'https://play.google.com/store/apps/details?id='+id;
  const app=listing(url,country);
  assert(app && app.id===id && app.store===store && ['id','store','country'].every(k=>row[k]==null||row[k]===data[k]),'Observation scope mismatch.');
  const phrase=normalize(row.keyword);
  for(const v of [data.appUrl,row.appUrl,checkpoint?.appUrl]) {
    if(v!=null)assert(listing(v,country)?.id===id,'Listing mismatch.');
  }
  if(checkpoint)assert(checkpoint.country===country && phraseOk(checkpoint.keyword) && normalize(checkpoint.keyword)===phrase,'Checkpoint mismatch.');
  const candidates=Array.isArray(discovery?.candidates)?discovery.candidates:[];
  if(candidates.length)assert(phraseOk(candidates[0]?.keyword)&&normalize(candidates[0].keyword)===phrase,'Discovery mismatch.');
  const pending=['deferred','missing','failed'].includes(row.dataStatus);
  const lines=['## Next release review',''];
  if(pending) {
    assert(row.rank==null,'Unexpected rank on an unavailable observation.');
    lines.push('Current position unavailable · '+text(row.dataStatus)+' · '+text(row.keyword)+' · '+store+' · '+id+' · '+country);
    const retry=data.resume?.notBefore ?? checkpoint?.notBefore;
    if(retry && Number.isFinite(Date.parse(retry)))lines.push('Retry only after '+new Date(retry).toISOString()+' with approval.');
  }
  const record=pending?(['retained','catalog'].includes(row.fallback)?row[row.fallback]:null):row;
  if(record) {
    assert(phraseOk(record.keyword) && normalize(record.keyword)===phrase,'Different fallback phrase.');
    const scope=listing(checkpoint?.appUrl??row.appUrl??data.appUrl??url,country);
    const language=new URL(scope.appUrl).searchParams.get('hl');
    if(language)assert((record.locale ?? record.pageLanguage?.requested)===language,'Different observation language.');
    const view=checkResponse({store,country,id,appUrl:scope.appUrl,observations:[record]});
    lines.push('',pending?'Historical or separate catalog evidence only. The requested web check is unresolved.':'Dated baseline for this search.',
      '',report(view,flags,true),'',view.outside?'Review relevance before another check. No rank was measured within this depth.':
      'Check coverage of “'+text(row.keyword)+'” in the proposed metadata before removing it.');
  }
  const next=candidates.slice(1).find(c=>phraseOk(c?.keyword)&&normalize(c.keyword)!==phrase &&
    ['title','description','extra'].includes(c.field)&&(c.hasEvidence===true||typeof c.evidence==='string'&&c.evidence.trim()));
  if(next)lines.push('', 'Candidate to check separately · '+text(next.keyword)+' (unmeasured) · '+next.field);
  lines.push('', 'Compare only a later reading from the same source, language and depth. Demand and impact remain unknown. No tracking was enabled.');
  return lines.join('\n');
}

export async function run(args, request = fetch) {
  if (!args.length || ['-h','--help'].includes(args[0])) return help;
  const [command,...rest] = args;
  if (command === 'start' || command === 'resume') return linkCheck(command,rest,request);
  if(command==='review'){
    assert(rest[0] && rest.slice(1).every(f=>f==='--link'),help);
    return releaseReview(await saved(rest[0]),new Set(rest.slice(1)));
  }
  if (command === 'diff' && rest.length === 2) return compare(checkResponse(await saved(rest[0])), checkResponse(await saved(rest[1])));
  const local = command === 'format', search = command === 'search';
  assert(local || search || command === 'compare', help);
  const flags = new Set(rest.slice(local ? 1 : 3));
  assert([...flags].every(f => (!local && ['--allow-public','--json',...(!search ? ['--snapshot'] : [])].includes(f)) || (!search && f === '--link')) &&
    ['--link','--json','--snapshot'].filter(f=>flags.has(f)).length <= 1,help);
  if (local) return report(checkResponse(await saved(rest[0])),flags,true);
  const [subject, market, keyword] = rest;
  const country = market?.toUpperCase();
  assert(countryOk(country) && phraseOk(keyword), 'Supply a two-letter country and one trimmed phrase of 1–80 characters.');
  assert(flags.has('--allow-public'),'Review the public listing, country and exact phrase. Add --allow-public to share them with ASODock.');
  const app = search ? { store:subject } : listing(subject,country);
  assert(['ios','android'].includes(app?.store),'Expected a public listing URL or search store ios/android.');
  const body = search ? {store:subject,country,keyword} : {appUrl:app.appUrl,country,keywords:[keyword],includeProductFit:true};
  const response = await request('https://asodock.com/api/v1/public/' + (search ? 'keyword' : 'ranks'),{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(30_000),redirect:'error'
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) fail('Lookup unavailable. HTTP ' + response.status + '. ' + retryHint(response.headers.get('retry-after'),data?.retryAfterSeconds));
  const view = checkResponse(data,{...app,country,keyword});
  if (flags.has('--snapshot')) return JSON.stringify(snapshot(view),null,2);
  return flags.has('--json') ? JSON.stringify(data,null,2) : report(view,flags,false);
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  try {
    const output=await run(process.argv.slice(2));
    if (['start','resume'].includes(process.argv[2]) &&
        !['observed','outside-observed-range'].includes(JSON.parse(output).observations?.[0]?.dataStatus))
      process.exitCode=2;
    console.log(output);
  }
  catch (error) {
    console.error('ASODock · ' + error.message);
    process.exitCode = 2;
  }
}
