// Prompt studio data rules. No DOM, storage or network: every function changes only the object it is given.
export const promptLimit=16000;
export const topicLimits={subject:2000,tone:500,instructions:4000};
export const warnBytes=4*1024*1024;
export const blockBytes=6*1024*1024;

const object=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
const string=value=>typeof value==='string';
const finite=Number.isFinite;
const optional=(value,check)=>value===undefined||value===null||check(value);
const newId=()=>crypto.randomUUID();
const copy=value=>JSON.parse(JSON.stringify(value));

export function emptyStudio(){
  return {schema:1,topic:{subject:'',tone:'',instructions:''},activeSetup:null,setups:{},pending:null};
}
export const setupKey=plan=>plan.model.id+'|'+plan.unitRevision;
export const activeSetup=studio=>studio?.setups[studio.activeSetup]??null;
export const versionOf=(entry,id)=>entry?.versions.find(row=>row.id===id)??null;
export const activeVersion=entry=>versionOf(entry,entry?.activeId);
export function promptEntry(setup,unitId){
  if(!setup.units.some(unit=>unit.id===unitId))throw Error('현재 구성에 없는 생성 단위입니다.');
  return setup.prompts[unitId]??={activeId:null,draft:null,versions:[]};
}

function addVersion(entry,fields,{activate=false}={}){
  const text=String(fields.text??'').trim();
  if(!text||text.length>promptLimit)throw Error(`프롬프트는 1자 이상 ${promptLimit.toLocaleString('ko-KR')}자 이하로 입력하세요.`);
  const version={id:newId(),created:Date.now(),...fields,text};
  entry.versions.push(version);
  if(activate)entry.activeId=version.id;
  return version;
}

// Opens the unit layout of a finished plan. Prompts belong to a layout, so a new layout never inherits or loses text.
export function openPlan(studio,plan){
  const key=setupKey(plan);
  const setup=studio.setups[key]??={prompts:{},appliedPlanId:null};
  Object.assign(setup,{planId:plan.id,planRevision:plan.revision,sourceRevision:plan.sourceRevision,
    model:{id:plan.model.id,name:plan.model.name},generate:plan.generate,
    units:plan.units.map(({id,shots,start,end,strategy,refs})=>({id,shots:[...shots],start,end,strategy,
      refs:(refs??[]).map(ref=>({tag:ref.tag,what:ref.what??''}))}))});
  for(const unit of plan.units){
    const text=unit.finalPrompt?.trim();
    if(!text)continue;
    const entry=promptEntry(setup,unit.id);
    if(entry.versions.some(row=>row.text===text))continue;
    addVersion(entry,{origin:'plan',text,jobId:plan.id},{activate:!entry.activeId&&!entry.draft});
  }
  studio.activeSetup=key;
  return setup;
}

// AI results become versions. They are used right away only where the user has nothing yet.
export function importResult(setup,result){
  const added=[],proposed=[];
  for(const [unitId,row] of Object.entries(result.units??{})){
    if(!setup.units.some(unit=>unit.id===unitId))continue;
    const entry=promptEntry(setup,unitId);
    if(entry.versions.some(version=>version.jobId===result.id&&version.origin==='ai'))continue;
    const fresh=!entry.activeId&&!entry.draft;
    addVersion(entry,{origin:'ai',text:row.prompt,summaryKo:row.summaryKo??'',topic:copy(result.topic??{}),
      parentId:entry.activeId,jobId:result.id,provider:result.provider,aiModel:result.model??'',checks:copy(row.checks??[])},{activate:fresh});
    (fresh?added:proposed).push(unitId);
  }
  return {added,proposed};
}

// `expected` is the stamp this screen last saw. A different stamp means another tab is editing the same unit.
export function saveDraft(entry,{text,baseId,expected=null}){
  if(entry.draft&&entry.draft.stamp!==expected)return {conflict:true};
  if(text===(versionOf(entry,baseId)?.text??'')){entry.draft=null;return {stamp:null};}
  if(text.length>promptLimit)throw Error('프롬프트가 너무 깁니다.');
  entry.draft={text,baseId:baseId??null,updated:Date.now(),stamp:newId()};
  return {stamp:entry.draft.stamp};
}

// `seenActive` is the version in use when this screen was drawn. If another tab changed it, the text is kept but not used.
export function commitDraft(entry,{text,baseId,seenActive=null,expected=null,checks}){
  const activate=(entry.activeId??null)===(seenActive??null);
  const base=versionOf(entry,baseId);
  const version=base&&base.text===text.trim()?base:
    addVersion(entry,{origin:'user',text,parentId:baseId??null,summaryKo:base?.summaryKo??'',summaryStale:!!base?.summaryKo,checks:copy(checks??null)},{activate});
  if(activate)entry.activeId=version.id;
  if(!entry.draft||entry.draft.stamp===expected)entry.draft=null;
  return {version,activated:entry.activeId===version.id};
}

export function selectVersion(entry,id){
  if(!versionOf(entry,id))throw Error('저장된 버전을 찾지 못했습니다.');
  if(entry.draft)throw Error('저장 전 편집 내용을 먼저 버전으로 보관하거나 버리세요.');
  entry.activeId=id;
}

export function activePrompts(setup){
  return Object.fromEntries(setup.units.flatMap(({id})=>{
    const version=activeVersion(setup.prompts[id]);
    return version?[[id,version.text]]:[];
  }));
}
// A newer AI version than the one in use, not chosen yet.
export function hasProposal(entry){
  const last=entry?.versions.at(-1);
  return last?.origin==='ai'&&last.id!==entry.activeId;
}

// Screen shots count from 0, engine shots from 1. This is the only place that converts between them.
export function unitForShot(setup,index){return setup.units.find(unit=>unit.shots.includes(index+1))??null;}
export function shotsWithoutUnit(setup,total){
  const covered=new Set(setup.units.flatMap(unit=>unit.shots));
  return Array.from({length:total},(_,index)=>index).filter(index=>!covered.has(index+1));
}
export function shotRanges(numbers){
  const out=[];
  for(const n of [...numbers].sort((a,b)=>a-b)){
    const last=out.at(-1);
    if(last&&n===last[1]+1)last[1]=n;else out.push([n,n]);
  }
  return out.map(([from,to])=>from===to?String(from):from+'–'+to).join(', ');
}

export function studioBytes(project){
  const encoder=new TextEncoder();
  let total=0;
  for(const video of project?.videos??[])for(const run of video.runs??[])
    if(run.promptStudio)total+=encoder.encode(JSON.stringify(run.promptStudio)).length;
  return total;
}

// Shape check for restored backups. Unknown extra fields are kept so later versions stay readable.
export function validStudio(value){
  const checks=rows=>Array.isArray(rows)&&rows.every(row=>object(row)&&string(row.level)&&string(row.msg));
  const topic=row=>object(row)&&Object.keys(topicLimits).every(key=>optional(row[key],text=>string(text)&&text.length<=topicLimits[key]));
  const version=row=>object(row)&&string(row.id)&&!!row.id&&['ai','user','plan'].includes(row.origin)&&string(row.text)&&!!row.text&&
    row.text.length<=promptLimit&&finite(row.created)&&['summaryKo','parentId','jobId','provider','aiModel'].every(key=>optional(row[key],string))&&
    optional(row.topic,topic)&&optional(row.checks,checks);
  const entry=row=>object(row)&&Array.isArray(row.versions)&&row.versions.every(version)&&
    new Set(row.versions.map(item=>item.id)).size===row.versions.length&&
    optional(row.activeId,id=>row.versions.some(item=>item.id===id))&&
    optional(row.draft,draft=>object(draft)&&string(draft.text)&&draft.text.length<=promptLimit&&string(draft.stamp)&&
      optional(draft.baseId,id=>row.versions.some(item=>item.id===id)));
  const unit=row=>object(row)&&/^G[1-9]\d{0,5}$/.test(row.id)&&Array.isArray(row.shots)&&row.shots.every(n=>Number.isSafeInteger(n)&&n>0)&&
    finite(row.start)&&finite(row.end)&&Array.isArray(row.refs)&&row.refs.every(ref=>object(ref)&&string(ref.tag)&&string(ref.what));
  const setup=row=>object(row)&&string(row.planId)&&string(row.planRevision)&&object(row.model)&&string(row.model.id)&&string(row.model.name)&&
    Array.isArray(row.units)&&row.units.every(unit)&&object(row.prompts)&&Object.entries(row.prompts).every(([id,item])=>
      row.units.some(item=>item.id===id)&&entry(item));
  return object(value)&&value.schema===1&&topic(value.topic)&&object(value.setups)&&Object.values(value.setups).every(setup)&&
    optional(value.activeSetup,key=>string(key)&&Object.hasOwn(value.setups,key))&&
    optional(value.pending,row=>object(row)&&string(row.requestId)&&string(row.setupKey));
}

// Word-level comparison for reading, not for merging. Returns [kind,text] with kind 'same', 'removed' or 'added'.
export function diffWords(before,after){
  const a=before.match(/\s+|[^\s]+/g)??[],b=after.match(/\s+|[^\s]+/g)??[];
  let start=0,endA=a.length,endB=b.length;
  while(start<endA&&start<endB&&a[start]===b[start])start++;
  while(endA>start&&endB>start&&a[endA-1]===b[endB-1]){endA--;endB--;}
  const rows=endA-start,columns=endB-start,out=[];
  const push=(kind,text)=>{if(!text)return;if(out.at(-1)?.[0]===kind)out.at(-1)[1]+=text;else out.push([kind,text]);};
  push('same',a.slice(0,start).join(''));
  if(rows*columns>4_000_000){push('removed',a.slice(start,endA).join(''));push('added',b.slice(start,endB).join(''));}
  else{
    const width=columns+1,table=new Uint16Array((rows+1)*width);
    for(let i=rows-1;i>=0;i--)for(let j=columns-1;j>=0;j--)
      table[i*width+j]=a[start+i]===b[start+j]?table[(i+1)*width+j+1]+1:Math.max(table[(i+1)*width+j],table[i*width+j+1]);
    let i=0,j=0;
    while(i<rows||j<columns){
      if(i<rows&&j<columns&&a[start+i]===b[start+j]){push('same',a[start+i]);i++;j++;}
      else if(j>=columns||i<rows&&table[(i+1)*width+j]>=table[i*width+j+1])push('removed',a[start+i++]);
      else push('added',b[start+j++]);
    }
  }
  push('same',a.slice(endA).join(''));
  return out;
}
