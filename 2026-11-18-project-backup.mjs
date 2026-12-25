import {validStudio} from './2026-12-25-prompt-versions-v0.8.0.mjs';

export function normalize(project) {
  if (project.videos) return project;
  return {
    id: project.id, name: project.name, created: project.created,
    videos: [{
      id: project.id, name: project.name, file: project.file,
      runs: [{id: project.id, created: project.created, fps: project.fps, shots: project.shots, duration: project.duration}],
    }],
  };
}

const magic = "REA-PROJECT-1";
const metadataLimit = 16*1024*1024;
const invalid = () => new Error("올바른 컷노트(Cutnote) 프로젝트 백업 파일을 선택하세요.");
const tooLarge = () => new Error("프로젝트 백업의 분석 데이터가 16 MiB 제한을 초과합니다.");
const object = value => !!value && typeof value === "object" && !Array.isArray(value);
const string = value => typeof value === "string";
const finite = Number.isFinite;
const textArray = value => Array.isArray(value) && value.every(string);
const optional = (value, check) => value == null || check(value);
const fields = (value, shape) => object(value) && Object.entries(shape).every(([key, check]) => optional(value[key],check));
const records = (value, check) => Array.isArray(value) && value.every(check);
const fileName = value => string(value) && value.trim() && !/[\\/\u0000-\u001f]/u.test(value) && ![".",".."].includes(value);
const jobId = value => string(value) && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);

function validTree(value,depth=0) {
  if(depth>64) return false;
  if(Array.isArray(value)) return value.every(item=>validTree(item,depth+1));
  if(object(value)) return Object.entries(value).every(([key,item]) =>
    !["__proto__","constructor","prototype","toString","valueOf"].includes(key) && validTree(item,depth+1));
  return value===null || string(value) || typeof value==="boolean" || finite(value);
}

function uniqueIds(items,seen=new Set()) {
  for (const item of items) {
    if (!object(item)) return false;
    if (!Object.hasOwn(item,"id")) continue; // Older backups omitted video IDs.
    if (!string(item.id) || !item.id || seen.has(item.id)) return false;
    seen.add(item.id);
  }
  return true;
}

export function backup(project) {
  const files = project.videos.map(video => video.file);
  const metadata = JSON.stringify({
    format: magic,
    name: project.name,
    videos: project.videos.map(({id, name, file, runs}) => ({id, name, type: file.type, size: file.size, runs})),
  });
  const bytes = new TextEncoder().encode(metadata);
  if (bytes.length > metadataLimit) throw tooLarge();
  const length = new DataView(new ArrayBuffer(4));
  length.setUint32(0, bytes.length);
  return new Blob([length.buffer, bytes, ...files], {type:"application/octet-stream"});
}

function validNative(value) {
  return fields(value,{
    jobId,provider:string,model:string,workflow:string,reviewState:string,reviewedShots:finite,
    completeness:row=>fields(row,{status:string,reviewed:finite,total:finite,unreviewed:finite,uncertainShots:finite,problems:textArray,reasons:textArray,readingEvidence:object}),
    execution:row=>fields(row,{completedAt:finite,resumedFrom:jobId}),
    provenance:row=>fields(row,{meaning:string,reviewCommandCompleted:value=>typeof value==='boolean',applyReviewCommandCompleted:value=>typeof value==='boolean',
      documents:items=>records(items,item=>fields(item,{file:string,status:string,sha256:string,deliveredAt:string}))}),
    ko:map=>object(map)&&Object.values(map).every(string),
    coverage:row=>fields(row,{reviewed:finite,total:finite,unreviewed:finite})&&textArray(row.problems),
    summary:row=>fields(row,{verdict:string,confidence:finite,
      production_mix:items=>records(items,item=>object(item)&&string(item.label)&&finite(item.ratio))}),
    story:row=>fields(row,{summary:string,hook:string,highlights:textArray}),
    aspects:object,source:object,subtitleInfo:row=>fields(row,{ocr:object,speech:object}),audio:object,
  });
}

function validShot(shot) {
  return fields(shot,{
    subtitles:items=>records(items,cue=>object(cue)&&finite(cue.start)&&finite(cue.end)&&
      cue.start>=shot.start&&cue.end<=shot.end&&cue.end>cue.start&&string(cue.text)&&
      optional(cue.sourceCueId,value=>string(value)||finite(value))),
    automatic:row=>fields(row,{kind:string,confidence:finite,evidence:textArray,source:string,reviewed:string}),
    graphics:row=>fields(row,{evidence:textArray}),
    review:row=>fields(row,{kind:string,camera:string,note:string}),
    audio:row=>fields(row,{status:string,peak:finite,rms:finite}),
    temporal:row=>fields(row,{compared:finite,repeatedRatio:finite,medianLumaDifference:finite,matchedMotionPairs:finite}),
    nativeDetail:row=>fields(row,{
      replication:rep=>fields(rep,{note:string,local:object}),
      review:review=>fields(review,{description:string,replication:rep=>fields(rep,{image_prompt:string,video_prompt:string}),
        label_probs:map=>object(map)&&Object.values(map).every(finite)}),
      reviewDifference:diff=>fields(diff,{final:string,review:string}),
    }),
  });
}

function validRun(run) {
  const start = run?.start ?? 0;
  const end = run?.end ?? run?.duration;
  if (!object(run) || ![24,30,60].includes(run.fps) || !finite(run.created)
      || !finite(run.duration) || !finite(start) || !finite(end)
      || start<0 || end<=start || Math.abs(end-start-run.duration)>1e-8
      || !["range","all",undefined].includes(run.scope) || (run.scope==="range"&&(!finite(run.start)||!finite(run.end)))
      || !optional(run.sourceDuration,finite)
      || (run.subtitleStyle!==undefined&&!fields(run.subtitleStyle,{font:string,size:finite,color:string}))
      || !optional(run.native,validNative)
      || !optional(run.promptStudio,validStudio)
      || !Array.isArray(run.shots) || !run.shots.length) return false;
  return run.shots.every((shot,index) => shot && Number.isFinite(shot.start) && Number.isFinite(shot.end)
    && shot.start === (index ? run.shots[index-1].end : start)
    && shot.end > shot.start && shot.end <= end
    && ["label","evidence","route"].every(key => string(shot[key])) && validShot(shot))
    && run.shots.at(-1).end === end;
}

export async function restore(file) {
  if (!(file instanceof Blob) || file.size < 4) throw invalid();
  const length = new DataView(await file.slice(0,4).arrayBuffer()).getUint32(0);
  if (!length || length > file.size-4) throw invalid();
  if (length > metadataLimit) throw tooLarge();
  let data;
  try { data = JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(await file.slice(4,4+length).arrayBuffer())); }
  catch { throw invalid(); }
  if (data?.format !== magic || !string(data.name) || !data.name.trim() ||
      !Array.isArray(data.videos) || !uniqueIds(data.videos) || !validTree(data)) throw invalid();
  let offset = 4+length;
  const runIds=new Set();
  const videos = data.videos.map(video => {
    if (!fileName(video.name) || !Number.isSafeInteger(video.size)
        || video.size <= 0 || video.size > file.size-offset
        || (video.type!==undefined&&(!string(video.type)||!/^(?:[\x20-\x7e]{0,128})$/.test(video.type)))
        || !Array.isArray(video.runs) || !uniqueIds(video.runs,runIds) || !video.runs.every(validRun)) throw invalid();
    const source = new File([file.slice(offset,offset+video.size)],video.name,{type: typeof video.type === "string" ? video.type : ""});
    offset += video.size;
    return {
      id:crypto.randomUUID(), name:video.name, file:source,
      // Archived job IDs are provenance. Never use one as a live local binding when importing a file.
      runs:video.runs.map(run => ({...run,id:crypto.randomUUID(),...(run.native?{native:{...run.native,detached:true}}:{})})),
    };
  });
  if (offset !== file.size) throw invalid();
  return {id:crypto.randomUUID(), name:data.name.trim(), created:Date.now(), videos};
}
