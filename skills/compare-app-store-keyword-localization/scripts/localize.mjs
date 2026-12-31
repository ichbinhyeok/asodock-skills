// Canonical implementation: ichbinhyeok/asodock-cli, localize.mjs.
// This skill keeps only app IDs and positions in external result lists.
import {realpathSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const endpoint='https://asodock.com/mcp/public';
const norm=s=>s.normalize('NFKC').trim().toLowerCase().replace(/\s+/gu,' ');
const validId=(store,id)=>typeof id==='string' && id.length<=180 &&
  (store==='ios'?/^\d{5,15}$/:/^[a-zA-Z]\w*(?:\.[a-zA-Z]\w*)+$/).test(id);
const phrase=s=>typeof s==='string' && s.trim()===s && s.length<=80 && /[\p{L}\p{N}]/u.test(s) && !/[\p{Cc}\p{Cf}]/u.test(s);
const market=s=>typeof s==='string' && /^[A-Z]{2}$/.test(s);
const family=s=>s.split(' · ')[0];
const escape=s=>String(s).replace(/[^\p{L}\p{M}\p{N} .:/-]/gu,c=>'&#'+c.codePointAt(0)+';');

function retry(value){
  const seconds=Number(value);
  if(Number.isSafeInteger(seconds)&&seconds>0&&seconds<=86400*365)
    return {retryAfterSeconds:seconds,notBefore:new Date(Date.now()+seconds*1000).toISOString()};
  if(typeof value==='string'&&Date.parse(value)>Date.now())return {notBefore:new Date(value).toISOString()};
  return {};
}

async function observation(input, appId, request, signal){
  const {store,country,keyword}=input;
  const pending=(status,details={})=>({...input,status,rank:null,...details});
  try {
    const response=await request(endpoint,{
      method:'POST',redirect:'error',signal:AbortSignal.any([AbortSignal.timeout(30000),...(signal?[signal]:[])]),
      headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream'},
      body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{
        name:'search_public_keyword_ranks',arguments:{store,country,keyword,resultLimit:30}}})
    });
    const rpc=await response.json().catch(()=>null);
    const row=rpc?.result?.structuredContent;
    const hint=retry(response.headers.get('retry-after')??row?.retryAfterSeconds??rpc?.retryAfterSeconds??row?.resume?.notBefore);
    if(response.status===429||row?.status===429||row?.dataStatus==='deferred'||hint.notBefore)
      return pending('limited',hint);
    if(!response.ok||rpc?.id!==1||rpc?.jsonrpc!=='2.0'||rpc.error||rpc.result?.isError||!row)
      return pending('lookup-failed',{httpStatus:response.status,...(Number.isInteger(row?.status)?{serviceStatus:row.status}:{}),...(row?.basis?{basis:row.basis}:{})});
    if(row.store!==store||row.country!==country||typeof row.keyword!=='string'||norm(row.keyword)!==norm(keyword))
      return pending('scope-mismatch');
    if(row.observedDepth===0 && !row.leaders?.length && !['failed','missing'].includes(row.dataStatus))return pending('empty');
    const {checkedAt,source,basis,searchUrl,observedDepth,leaders,pageLanguage,locale}=row;
    const url=URL.parse(searchUrl), apple=store==='ios';
    const correctSource=typeof source==='string'&&family(source)===(apple?'Apple App Store web':'Google Play web') &&
      !url?.hash && url?.searchParams.getAll(apple?'term':'q').length===1 &&
      [...url.searchParams.keys()].every(k=>(apple?['term']:['q','c','hl','gl']).includes(k)) &&
      url?.origin===(apple?'https://apps.apple.com':'https://play.google.com')&&!url.username&&!url.password&&
      (apple?url.pathname==='/'+country.toLowerCase()+'/iphone/search':url.pathname==='/store/search'&&url.searchParams.get('gl')===country)&&
      norm(url.searchParams.get(apple?'term':'q')??'')===norm(keyword);
    if(row.dataStatus!=='observed'||!correctSource||!Number.isFinite(Date.parse(checkedAt))||
       !Number.isSafeInteger(observedDepth)||observedDepth<1||!Array.isArray(leaders)||!leaders.length||
       leaders.length>Math.min(observedDepth,30)||new Set(leaders.map(x=>x.id)).size!==leaders.length||
       !leaders.every((x,i)=>validId(store,x.id)&&x.rank===i+1))
      return pending('unverified');
    const rank=leaders.find(x=>x.id===appId)?.rank??null;
    return {...input,rank,status:rank?'observed':leaders.length===observedDepth?'outside-observed-range':'outside-returned-ids',
      conflict:['different-page-language','conflicting-organic-positions'].includes(row.competitionCoverage?.status),
      checkedAt:new Date(checkedAt).toISOString(),source,basis:basis??'unknown',searchUrl:url.href,observedDepth,returnedDepth:leaders.length,
      language:pageLanguage?.reported??null,requestedLanguage:pageLanguage?.requested??locale??null,
      leaders:leaders.map(({id,rank})=>({id,rank}))};
  }catch(error){
    return pending(error.name==='TimeoutError'?'timeout':signal?.aborted?'cancelled':'lookup-failed');
  }
}

function overlap(a,b,appId){
  if(a.conflict||b.conflict)return {status:'conflicting-evidence',sharedTopTen:null};
  if(!(a.returnedDepth>=10 && b.returnedDepth>=10))return {status:'insufficient-depth',sharedTopTen:null};
  if(a.store!==b.store||family(a.source)!==family(b.source)||
     (a.country===b.country&&(a.source!==b.source||a.language!==b.language||a.requestedLanguage!==b.requestedLanguage)))
    return {status:'source-mismatch',sharedTopTen:null};
  const first=new Map(a.leaders.slice(0,10).map(x=>[x.id,x.rank]));
  const shared=[],newCompetitors=[];
  for(const row of b.leaders.slice(0,10)){
    if(first.has(row.id))shared.push({id:row.id,first:first.get(row.id),second:row.rank});
    else if(row.id!==appId)newCompetitors.push(row);
  }
  return {status:'compared',sharedTopTen:shared.length,shared,newCompetitors};
}

export async function localize({store,appId,baseCountry,country,topic,localKeyword,confirmPublic},request=fetch,signal){
  if(confirmPublic!==true)throw Error('Authorize all three public searches first. No request sent.');
  if(!['ios','android'].includes(store)||!validId(store,appId)||!market(baseCountry)||!market(country)||
     country===baseCountry||!phrase(topic)||!phrase(localKeyword)||norm(topic)===norm(localKeyword))
    throw Error('Use a matching app ID, two distinct country codes and two different public phrases.');
  const observations=[];
  for(const [cc,keyword] of [[baseCountry,topic],[country,topic],[country,localKeyword]]){
    const scope={store,country:cc,keyword};
    const blocked=observations.find(x=>x.status==='limited');
    observations.push(blocked||signal?.aborted?
      {...scope,status:blocked?'paused-after-limit':'cancelled',rank:null,notBefore:blocked?.notBefore}:
      await observation(scope,appId,request,signal));
  }
  return summarize({store,appId,baseCountry,country,topic,localKeyword,basis:'public-requests'},observations);
}

function summarize(scope,observations){
  const {appId}=scope;
  const [a,b,c]=observations;
  return {...scope,
    status:observations.every(x=>x.returnedDepth)?'complete':'partial',observations,
    markets:overlap(a,b,appId),phrases:overlap(b,c,appId),
    limits:'IDs in these results do not establish demand, translation quality, revenue or a change in rank.',
    next:'https://asodock.com/tools/keyword-recheck'};
}

function markdown(data){
  const lines=['### '+data.store+' · '+escape(data.appId),'',
    '| Market | Phrase | Page language | Rank | IDs / source depth | Source | Checked UTC | Basis or retry |',
    '|---|---|---|---|---|---|---|---|'];
  for(const row of data.observations)lines.push('| '+[row.country,escape(row.keyword),escape(row.language??'unknown'),
    row.rank?'#'+row.rank:row.status,row.returnedDepth?row.returnedDepth+' / '+row.observedDepth:'—',
    row.source?'['+escape(row.source)+']('+row.searchUrl.replace(/[()]/g,encodeURIChar)+')':'—',
    row.checkedAt??'—',escape(row.notBefore??row.basis??'—')].join(' | ')+' |');
  for(const [label,o] of [['Base → target, same phrase',data.markets],['Target, English → local',data.phrases]]){
    lines.push('',label+' · '+(o.sharedTopTen===null?'withheld ('+o.status+')':
      o.sharedTopTen+' shared top-ten IDs. Shared positions: '+(o.shared.map(x=>escape(x.id)+' #'+x.first+' / #'+x.second).join(', ')||'none')+
      '. New competitors: '+(o.newCompetitors.map(x=>escape(x.id)+' #'+x.rank).join(', ')||'none')+'.'));
  }
  return [...lines,'',data.limits,'[Review public phrases before enabling daily tracking]('+data.next+')'].join('\n');
}
const encodeURIChar=c=>c==='('? '%28':'%29';

export async function localCommand(args,request=fetch){
  if(args[0]==='sample'){
    const [,market,appId,...flags]=args;
    const {default:samples}=await import('./localization-samples.json',{with:{type:'json'}});
    if(!Object.hasOwn(samples,market)||!validId(samples[market].store,appId)||flags.some(x=>x!=='--json'))
      throw Error('Use sample JP IOS_ID or sample BR ANDROID_PACKAGE with optional --json.');
    const {observations,...scope}=samples[market];
    const rows=observations.map(({ids,...row})=>{
      const rank=ids.indexOf(appId)+1||null;
      return {...row,store:scope.store,basis:'saved-sample',observedDepth:ids.length,returnedDepth:ids.length,
        rank,status:rank?'observed':'outside-observed-range',leaders:ids.map((id,i)=>({id,rank:i+1}))};
    });
    const result=summarize({...scope,appId,basis:'saved-sample'},rows);
    return flags.includes('--json')?JSON.stringify(result,null,2):markdown(result);
  }
  const [store,appId,baseCountry,country,topic,localKeyword,...flags]=args;
  if(!flags.includes('--allow-public')||flags.some(x=>!['--allow-public','--json'].includes(x)))
    throw Error('Use STORE APP_ID BASE_COUNTRY TARGET_COUNTRY "English" "local" --allow-public [--json].');
  const result=await localize({store,appId,baseCountry,country,topic,localKeyword,confirmPublic:true},request);
  if(result.status==='partial')process.exitCode=2;
  return flags.includes('--json')?JSON.stringify(result,null,2):markdown(result);
}

if(process.argv[1]&&import.meta.url===pathToFileURL(realpathSync(process.argv[1])).href){
  try {console.log(await localCommand(process.argv.slice(2)));}
  catch(error){console.error(error.message);process.exitCode=2;}
}
