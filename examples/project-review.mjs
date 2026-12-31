// Run on your own machine. This example never executes app configuration.
import {lstatSync,readFileSync} from 'node:fs';
import {join} from 'node:path';

function text(file){
  const stat=lstatSync(file);
  if(!stat.isFile()||stat.size>512000)throw Error('Expected a regular text file under 500 KB.');
  const value=readFileSync(file,'utf8').replace(/^\uFEFF/,'');
  if(value.includes('\uFFFD')||value.includes('\0'))throw Error('Expected UTF-8.');
  return value;
}

function fields(type,path,locale){
  if(type==='expo'){
    const info=JSON.parse(text(path)).apple?.info?.[locale];
    if(!Array.isArray(info?.keywords)||!info.keywords.every(x=>typeof x==='string'))throw Error();
    return {title:info.title,subtitle:info.subtitle,keywords:info.keywords.join(' ')};
  }
  const files=type==='ios'?['name','subtitle','keywords']:['title','short_description','full_description'];
  return Object.fromEntries(files.map(key=>[key,text(join(path,locale,key+'.txt'))]));
}

const words=s=>s.normalize('NFKC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu)??[];
try{
  const [type,locale,before,after,phrase,...extra]=process.argv.slice(2);
  if(!['expo','ios','android'].includes(type)||!/^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i.test(locale)||
     !phrase||!words(phrase).length||extra.length)throw Error();
  function locate(path){
    const values=Object.entries(fields(type,path,locale));
    if(!values.every(([,value])=>typeof value==='string'))throw Error();
    return [...new Set(words(phrase))].map(word=>({word,fields:values.filter(([,v])=>words(v).includes(word)).map(([key])=>key)}));
  }
  const start=locate(before),end=locate(after),lost=end.filter(x=>!x.fields.length).map(x=>x.word);
  const status=start.some(x=>!x.fields.length)?'incomplete-before':lost.length?'recheck':'kept';
  console.log(JSON.stringify({type,locale,status,start,end,recheck:status==='recheck'?[phrase]:[]},null,2));
}catch{
  console.error('Supply type, locale, two complete metadata paths and one phrase. Missing fields require manual input or a separate public check.');
  process.exitCode=2;
}
