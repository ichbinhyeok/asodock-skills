#!/usr/bin/env node
import {lstat,readFile,writeFile,mkdir} from 'node:fs/promises';
import {realpathSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {coverage} from './release.mjs';
import {run,checkResponse,snapshot} from './rank.mjs';

const ensure=(ok,message)=>{ if(!ok) throw Error(message); };
const helper='.agents/skills/asodock-release-check/scripts/asc.mjs';
const config='.asc/asodock.json';
const offline='asodock-aso-audit',online='asodock-public-rank';
const step=(description,name,args)=>({description,steps:[{name,run:'node '+helper+' '+args}]});
export const workflows={
  [offline]:step('Check App Store keyword coverage in local ASC metadata and prepare a tracking read. Offline.','coverage','audit'),
  'asodock-saved-rank':step('Read an earlier rank for this exact app, country and query. Offline. No current position.','saved','saved'),
  [online]:step('Send the approved public iOS app ID, country and keyword to ASODock once. No enrollment.','position','rank --allow-public')
};

async function local(root,relative,dir=false) {
  let path=root;
  const parts=relative.split('/');
  for(const [i,part] of parts.entries()){
    path=join(path,part);
    const f=await lstat(path).catch(()=>null);
    ensure(f&&!f.isSymbolicLink()&&((dir||i<parts.length-1)?f.isDirectory():f.isFile()&&f.size<=2_000_000),
      'Expected a local '+(dir?'directory':'file up to 2 MB')+' at '+relative+'. No symbolic links.');
  }
  return path;
}
async function json(root,file) {
  const raw=await readFile(await local(root,file),'utf8');
  let value;
  try {value=JSON.parse(raw.replace(/^\uFEFF/,''));} catch {throw Error('Invalid JSON in '+file);}
  ensure(value&&typeof value==='object'&&!Array.isArray(value),'Expected a JSON object in '+file);
  return value;
}
function scope(input) {
  const {appId,country,locale,version,keyword}=input;
  ensure(Object.keys(input).length===5 && [appId,country,locale,version,keyword].every(v=>typeof v==='string') &&
    /^\d{5,15}$/.test(appId)&&/^[A-Z]{2}$/.test(country)&&/^[a-z]{2,3}(?:-[A-Za-z]{2,4}){0,2}$/.test(locale)&&
    /^\d{1,6}(?:\.\d{1,6}){0,2}$/.test(version)&&keyword.trim()===keyword&&keyword.length<=80&&
    /[\p{L}\p{N}]/u.test(keyword)&&!/[\p{Cc}\p{Cf}]/u.test(keyword)&&!/^[-=+@]/.test(keyword),
    'Confirm exactly appId, country, locale, version and one public keyword in '+config+'.');
  const region=locale.split('-').slice(1).find(x=>/^[A-Z]{2}$/.test(x));
  ensure(!region||region===country,'The locale region differs from the storefront. Review separately.');
  return {appUrl:'https://apps.apple.com/'+country.toLowerCase()+'/app/id'+appId,country,locale,version,keyword};
}
export async function bridge(args,root=process.cwd(),request=fetch){
  const [mode,flag]=args;
  const reports=flag==='--reports'&&args.length===2&&['preview','install','separate'].includes(mode);
  const selected=reports?{...workflows,'asodock-report':step(
    'Check a selected keyword in a Marketing Skills, Appeeky or ASC audit table against local fields. Offline.','report','report'
  )}:workflows;
  ensure(reports||args.length===1&&['saved','report','audit','preview','install','separate'].includes(mode)||
    args.length===2&&mode==='rank'&&flag==='--allow-public',
    'Use preview, install or separate with optional --reports, audit, report, saved or rank --allow-public. No lookup without explicit approval.');
  if(mode==='preview') return {workflows:selected};
  if(mode==='install'||mode==='separate'){
    await local(root,helper);
    if(reports)await local(root,'.agents/skills/asodock-rank-evidence/scripts/evidence.mjs');
    await mkdir(join(root,'.asc')).catch(e=>{if(e.code!=='EEXIST')throw e;});
    const dir=await local(root,'.asc',true);
    const name=mode==='install'?'workflow.json':'asodock-workflow.json';
    await writeFile(join(dir,name),JSON.stringify({workflows:selected},null,2)+'\n',{flag:'wx',mode:0o600})
      .catch(e=>{if(e.code==='EEXIST') throw Error('File already exists. Preserve it. Use separate or review preview for a manual merge.');throw e;});
    return {created:'.asc/'+name,defaultDiscovery:mode==='install'};
  }
  const {appUrl,country,locale,version,keyword}=scope(await json(root,config));
  if(mode==='saved'){
    const file=await json(root,'.asc/asodock-saved.json');
    const view=checkResponse(file);
    ensure(view.app?.appUrl===appUrl&&view.country===country&&view.r.keyword===keyword,
      'Saved evidence does not match the exact app, country and keyword.');
    ensure(Date.parse(view.r.checkedAt)<=Date.now(),'Saved observation is in the future.');
    const reading=snapshot(view);
    const page=view.r.pageLanguage?.reported;
    return {
      basis:'saved-only', currentRank:null, metadataLocale:locale,
      pageLanguageComparison:!page?'unknown':page===locale?'same':'different',
      saved:reading, tracking:'unverified',
      note:'Historical observation only. Keep the original source, time and depth. The current position is unknown.'
    };
  }
  if(mode==='rank'){
    return JSON.parse(await run(['compare',appUrl,country,keyword,'--allow-public','--snapshot'],request));
  }
  if(mode==='report'){
    const file=await local(root,'.asc/asodock-report.md');
    const {selectPhrase}=await import('../../asodock-rank-evidence/scripts/evidence.mjs');
    await selectPhrase(appUrl,country,file,keyword);
  }
  const info=await json(root,'metadata/app-info/'+locale+'.json');
  const versionData=await json(root,'metadata/version/'+version+'/'+locale+'.json');
  for(const data of [info,versionData]){
    ensure((data.appId==null||String(data.appId)===appUrl.split('/id').at(-1))&&
      (data.locale==null||data.locale===locale)&&(data.platform==null||data.platform==='IOS'),
      'Metadata identifiers conflict with the selected app, locale or platform.');
  }
  ensure(versionData.version==null||versionData.version===version,'Wrong metadata version.');
  const fields={title:info.name,subtitle:info.subtitle,keywordField:versionData.keywords};
  const missing=Object.keys(fields).filter(key=>typeof fields[key]!=='string');
  const state=coverage('ios',fields,fields,keyword);
  return {
    scope:{appUrl,country,locale,version,keyword},coverage:state,missing,
    ...(mode==='report'?{selectedPhraseInReport:true}:{}),
    method:'Literal field and word checks only. No popularity, organic rank or plural inference.',
    tracking:'unverified',
    privateRead:{tool:'get_tracking',arguments:{appUrl,country,keywords:[keyword]}},
    publicPreview:{appUrl,country,keyword},
    next:'Check existing tracking only with authorized workspace access. Keep untracked markets unavailable. A separate public snapshot requires approval and cannot replace tracked history.'
  };
}
if(process.argv[1]&&import.meta.url===pathToFileURL(realpathSync(process.argv[1])).href){
  try {console.log(JSON.stringify(await bridge(process.argv.slice(2)),null,2));}
  catch(e){console.error('ASODock · '+e.message);process.exitCode=2;}
}
