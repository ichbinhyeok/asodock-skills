#!/usr/bin/env node
import {realpathSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {selectPhrase,combine,render} from './evidence.mjs';

export async function review(args,request=fetch){
  const [url,market,file,term,...flags]=args;
  if(!term || flags.some(v=>!['--allow-public','--json'].includes(v)) || new Set(flags).size!==flags.length)
    throw Error('Usage: review.mjs APP_URL COUNTRY REPORT PHRASE [--allow-public] [--json]');
  const {report,...scope}=await selectPhrase(url,market,file,term);
  if(!flags.includes('--allow-public'))return {preview:true,destination:'https://asodock.com/mcp/public',scope};
  const response=await request('https://asodock.com/mcp/public',{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(45000),
    headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream','User-Agent':'ASODock-Skills/report-review'},
    body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'compare_public_keyword_ranks',arguments:scope}})
  });
  const msg=await response.json().catch(()=>null);
  const data=msg?.result?.structuredContent;
  const row=data?.observations?.[0];
  const incomplete=msg?.result?.isError && ['deferred','failed'].includes(row?.dataStatus);
  if(!response.ok || msg?.id!==1 || msg?.jsonrpc!=='2.0' || msg.error || !data || (msg.result.isError && !incomplete)){
    const seconds=Number(response.headers.get('retry-after')??data?.retryAfterSeconds);
    throw Error('No verified lookup. HTTP '+response.status+(Number.isSafeInteger(seconds)&&seconds>0?' / retry after '+seconds+' seconds.':''));
  }
  const key=s=>s.normalize('NFC').trim().replace(/\s+/gu,' ').toLowerCase();
  if(typeof row?.keyword!=='string'||key(row.keyword)!==key(term))throw Error('Wrong response phrase.');
  const result=combine(scope.appUrl,market,report,null,null,[data]);
  const pending=!result.rows.some(r=>r.kind==='web'&&['observed','outside-observed-range'].includes(r.state));
  return {pending,output:flags.includes('--json')?JSON.stringify(result,null,2):render(result)};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(realpathSync(process.argv[1])).href){
  try{
    const r=await review(process.argv.slice(2));
    console.log(r.preview?JSON.stringify(r,null,2):r.output);
    if(r.pending)process.exitCode=2;
  }catch(e){console.error(e.message);process.exitCode=2;}
}
