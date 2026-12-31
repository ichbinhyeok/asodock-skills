// This function is also embedded, without imports, in n8n Code nodes.
export function reviewSheet(rows, allowPublic=false, response) {
  if (!Array.isArray(rows) || !rows.length || rows.length>5000) throw Error('Supply 1–5000 JSON rows.');
  const schema='asodock.sheet.v1';
  const key = s => String(s??'').normalize('NFKC').toLowerCase().trim().replace(/\s+/g,' ');
  const clean = s => typeof s==='string' && s===s.trim() && s.length>0 && !/[\p{Cc}]/u.test(s);
  const integer = s => ['number','string'].includes(typeof s) && /^[1-9][0-9]*$/.test(String(s)) &&
    Number.isSafeInteger(Number(s)) ? Number(s) : null;
  const date = s => typeof s==='string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(s)
    && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s.slice(0,10);
  function scope(row) {
    if (!row || typeof row!=='object' || Array.isArray(row)) throw Error('Each row must be a JSON object.');
    if (row.asodock != null && row.asodock?.schema!==schema) throw Error('Rename the existing asodock column before joining.');
    const url = row.appUrl, country=String(row.country??'').toUpperCase(), keyword=row.keyword;
    if (!clean(url) || !/^[A-Z]{2}$/.test(country) || !clean(keyword) || keyword.length>80) return null;
    const apple=/^https:\/\/apps\.apple\.com\/(?:[a-z]{2}\/)?app\/(?:[^/?#]+\/)?id([0-9]+)\/?(?:[?#].*)?$/i.exec(url);
    const play=/^https:\/\/play\.google\.com\/store\/apps\/details\?([^#]+)/i.exec(url);
    const ids=play?.[1].split('&').filter(s=>s.startsWith('id='));
    const id=apple?.[1] ?? (ids?.length===1 ? ids[0].slice(3) : '');
    if (!apple && !/^[A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)+$/.test(id)) return null;
    const store=apple?'ios':'android';
    if ((row.store && row.store!==store) || (row.appId && String(row.appId)!==id)) return null;
    const appUrl=apple?'https://apps.apple.com/'+country.toLowerCase()+'/app/id'+id :
      'https://play.google.com/store/apps/details?id='+id+'&gl='+country;
    return {appUrl,id,store,country,keyword};
  }

  function extract(value,s) {
    if (!value || typeof value!=='object') return {error:'missing-observation'};
    const v=value.structuredContent??value;
    const found=Array.isArray(v.observations) ? v.observations.filter(r=>key(r?.keyword)===key(s.keyword)) : [v];
    if (found.length!==1) return {error:found.length?'ambiguous-observation':'missing-observation'};
    const r=found[0];
    if (!r || key(r.keyword)!==key(s.keyword) ||
      ['store','country','id'].some(field=>String(v[field]??r[field])!==s[field] || String(r[field]??v[field])!==s[field])) {
      return {error:'scope-mismatch'};
    }
    const status=r.dataStatus, depth=integer(r.observedDepth), rank=integer(r.rank);
    if (status!=='observed' && status!=='outside-observed-range') {
      return {error:['failed','deferred','lookup-unavailable'].includes(status)?status:'incomplete',
        retry:integer(r.retryAfterSeconds??v.retryAfterSeconds)};
    }
    if (!date(r.checkedAt) || !depth || !clean(r.source) || (status==='observed' ? !rank || rank>depth : r.rank!=null))
      return {error:'incomplete'};
    return {reading:{...s,source:r.source,checkedAt:r.checkedAt,observedDepth:depth,rank,dataStatus:status,
      language:r.language||r.pageLanguage?.reported||r.locale||null,basis:r.basis??null}};
  }

  const approved = new Map();
  let first;
  const pending = rows.map(row=>{
    const s=scope(row);
    if (!s) return {state:'invalid-scope'};
    const old=row.asodock?.lastSuccess;
    const baseline=old ?? {...s,rank:row.rank,checkedAt:row.checkedAt,source:row.source,
      observedDepth:row.observedDepth,language:row.language,dataStatus:row.dataStatus||'observed'};
    const {reading:last,error}=extract(baseline,s);
    const previous=last?.rank ? last : null;
    if (old && (error || !previous?.rank)) return {state:'baseline-mismatch',s};
    if (row.evidence!=null && row.evidence!=='') return {s,previous,saved:true};
    if (!['missing','recheck'].includes(row.request) || (row.request==='missing' && previous))
      return {s,previous,state:previous?.rank?'already-covered':'not-selected'};
    if (!allowPublic || row.allowPublic!==true) return {s,previous,state:'approval-required'};
    first??=s;
    if (s.appUrl!==first.appUrl || s.country!==first.country) return {s,previous,state:'separate-batch'};
    const term=key(s.keyword);
    if (!approved.has(term) && approved.size>=5) return {s,previous,state:'separate-batch'};
    approved.set(term,approved.get(term)??s.keyword);
    return {s,previous,live:true};
  });
  const request=first ? {appUrl:first.appUrl,country:first.country,keywords:[...approved.values()]} : null;
  if (request && response===undefined) return {request};
  const emitted=new Set(), changes=[];
  const reviewed=rows.map((row,index)=>{
    const {state,s,previous,saved,live}=pending[index];
    const out = {schema,scope:s??null,status:state,lastSuccess:previous??null,lastSuccessAt:previous?.checkedAt??null,
      current:null,lastRead:row.asodock?.lastRead??null,change:null,retryAfterSeconds:null};
    const finish = status => ({...row,asodock:{...out,status}});
    if (state) return finish(state);
    if (row.includeLink===true) {
      const sample=['1499198946','org.fossify.calendar','org.isoron.uhabits','com.oristats.habitbull'].includes(s.id);
      out.recheckUrl='https://asodock.com/tools/'+(s.store==='ios'?'app-store':'google-play')+
        '-keyword-rank-checker?app='+encodeURIComponent(s.appUrl)+'&country='+s.country+'&keyword='+encodeURIComponent(s.keyword)+
        '&utm_source=github&utm_medium=sheet&utm_campaign=rank_review'+(sample?'&sample=1':'');
    }
    const data=saved?row.evidence:response?.body;
    if (live) {
      out.retryAfterSeconds=integer(response?.headers?.['retry-after']??data?.retryAfterSeconds);
      if (response?.statusCode!==200) return finish(response?.statusCode===429?'rate-limited':'lookup-unavailable');
    }
    const {reading:now,error,retry}=extract(data,s);
    if (error) {
      out.retryAfterSeconds=retry??out.retryAfterSeconds;
      return finish(error);
    }
    out.current=now;
    const seen=row.asodock?.lastRead;
    if (seen && date(seen.checkedAt) && seen.source===now.source && seen.language===now.language &&
      seen.id===s.id && seen.store===s.store && seen.country===s.country && key(seen.keyword)===key(s.keyword) &&
      Date.parse(seen.checkedAt)>=Date.parse(now.checkedAt)) {
      out.current=seen;
      return finish('already-reviewed');
    }
    out.lastRead=now;
    if (previous) {
      if (previous.source!==now.source) return finish('source-changed');
      if (previous.language!==now.language) return finish('language-changed');
      if (Date.parse(now.checkedAt)<=Date.parse(previous.checkedAt)) return finish('stale-observation');
      if (now.rank===null && now.observedDepth<previous.rank) return finish('insufficient-depth');
    }
    if (now.rank===null) return finish('outside-observed-range');
    if (previous && previous.observedDepth!==now.observedDepth) return finish('depth-changed');
    out.lastSuccess=now;
    out.lastSuccessAt=now.checkedAt;
    if (!previous) return finish('baseline-added');
    if (previous.rank===now.rank) return finish('unchanged');
    const unique=JSON.stringify([s.store,s.id,s.country,key(s.keyword),now.source,now.language,now.checkedAt]);
    if (emitted.has(unique)) return finish('duplicate-observation');
    emitted.add(unique);
    const change={from:previous.rank,to:now.rank,direction:now.rank<previous.rank?'up':'down',
      positions:Math.abs(now.rank-previous.rank),previousAt:previous.checkedAt};
    out.change=change;
    changes.push({...now,...change});
    return finish('changed');
  });
  return {request,reviewed,changes};
}

export async function runSheet(rows,{allowPublic=false,changesOnly=false,request=fetch}={}) {
  let result=reviewSheet(rows,allowPublic);
  if (result.request) {
    let response;
    try {
      const r=await request('https://asodock.com/api/v1/public/ranks',{
        method:'POST',headers:{'Content-Type':'application/json'},redirect:'error',
        signal:AbortSignal.timeout(30000),body:JSON.stringify(result.request)
      });
      response={statusCode:r.status,body:await r.json().catch(()=>null),headers:{'retry-after':r.headers.get('retry-after')}};
    } catch { response={statusCode:0}; }
    result=reviewSheet(rows,allowPublic,response);
  }
  return changesOnly?result.changes:result.reviewed;
}
