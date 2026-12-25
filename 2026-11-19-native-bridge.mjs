import {nativeSubtitleCues} from './2026-11-29-analysis-status-v0.6.0.mjs';
const endpoint="http://127.0.0.1:43187";
let token=sessionStorage.getItem("rea-bridge-token")||"";
let verifiedProtocol=false;

async function checkProtocol(signal){
  verifiedProtocol=false;
  const response=await fetch(endpoint+"/protocol",{method:"GET",cache:"no-store",signal});
  const info=response.ok?await response.json().catch(()=>null):null;
  signal?.throwIfAborted();
  if(info?.app!=="rea-video-bridge"||info.protocol!==7||info.version!=="0.6.3")
    throw Object.assign(Error("실행 중인 브릿지가 컷노트(Cutnote) 연결 도구와 호환되지 않습니다. 진행 중인 작업이 끝난 뒤 컷노트 PC 연결 도구를 다시 실행하세요."),{code:"BRIDGE_VERSION_MISMATCH"});
  verifiedProtocol=true;
}

async function request(route,options={}){
  if(!verifiedProtocol)await checkProtocol(options.signal);
  const response=await fetch(endpoint+route,{...options,headers:{...options.headers,Authorization:"Bearer "+token}});
  const value=await response.json();
  if(!response.ok)throw Object.assign(Error(value.error||"브릿지 요청 실패"),{status:response.status,...value});
  return value;
}

async function connectToken(signal){
  await checkProtocol(signal);
  const response=await fetch(endpoint+"/connect",{method:"POST",headers:{"Content-Type":"application/json"},signal});
  const value=await response.json();
  if(!response.ok)throw Error(value.error||"자동 연결 실패");
  token=value.token;
  sessionStorage.setItem("rea-bridge-token",token);
}

export async function connectBridge(code){
  const previous=token;
  try{
    if(code){await checkProtocol();token=code.trim();}
    else await connectToken();
    const status=await request("/status");
    sessionStorage.setItem("rea-bridge-token",token);
    return status;
  }catch(error){token=previous;throw error;}
}
export async function bridgeStatus(){
  await checkProtocol();
  try{return await request("/status");}
  catch{return connectBridge();}
}
async function sessionRequest(route,options={}){
  try{return await request(route,options);}
  catch(error){
    if(error.status!==401)throw error;
    await connectToken(options.signal);
    return request(route,options);
  }
}
export function nativeHistory(signal,sourceSizes=[]){
  const sizes=new Set(sourceSizes.filter(size=>Number.isSafeInteger(size)&&size>0));
  if(!sizes.size)return sessionRequest("/history",{signal});
  const query=new URLSearchParams();
  for(const size of sizes)query.append("sourceSize",size);
  return sessionRequest("/history/identity?"+query,{method:"POST",signal});
}
export function nativeLocalization(id,start=false,requestId=crypto.randomUUID()){
  return sessionRequest('/jobs/'+id+'/localization'+(start?'?confirmed=1&id='+encodeURIComponent(requestId):''),{method:start?'POST':'GET'});
}
export function nativeResult(id){return request("/jobs/"+id+"/result");}
const fingerprintChunkSize=1024*1024;
const videoFingerprints=new WeakMap();
export const isFullVideoFingerprint=value=>typeof value==="string"&&/^rea-video-v1:[a-f0-9]{64}$/.test(value);

export async function videoFingerprint(file,signal){
  signal?.throwIfAborted();
  const cached=videoFingerprints.get(file);
  if(cached)return cached;
  const hash=async bytes=>new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
  // Match the bridge's size-seeded chain of 1 MiB chunk digests.
  let digest=await hash(new TextEncoder().encode("rea-video-v1:"+file.size+"\n"));
  const pair=new Uint8Array(64);
  for(let start=0;start<file.size;start+=fingerprintChunkSize){
    signal?.throwIfAborted();
    const chunk=await file.slice(start,start+fingerprintChunkSize).arrayBuffer();
    pair.set(digest);
    pair.set(await hash(chunk),32);
    digest=await hash(pair);
  }
  signal?.throwIfAborted();
  const fingerprint="rea-video-v1:"+[...digest].map(byte=>byte.toString(16).padStart(2,"0")).join("");
  videoFingerprints.set(file,fingerprint);
  return fingerprint;
}
export function openNativeReport(id){return request("/jobs/"+id+"/file",{method:"POST"});}
export async function nativeReportUrl(id,section){
  await connectToken();
  return endpoint+"/jobs/"+id+"/file?path=report.html&access_token="+encodeURIComponent(token)+(section==='remake'?'&section=remake&lang=ko':'&lang=ko');
}
export async function nativeFile(id,file){
  await bridgeStatus();
  const response=await fetch(endpoint+"/jobs/"+id+"/file?path="+encodeURIComponent(file),{headers:{Authorization:"Bearer "+token}});
  if(!response.ok)throw Error("원본 파일을 가져오지 못했습니다.");
  return response.text();
}
export async function nativeHtml(id){
  await bridgeStatus();
  const response=await fetch(endpoint+'/jobs/'+id+'/file?path=report.html&download=1',{headers:{Authorization:'Bearer '+token}});
  if(!response.ok)throw Error('HTML 보고서 다운로드 실패');
  return {data:await response.blob(),missingAssets:Number(response.headers.get("X-REA-Missing-Assets")??0)};
}
export async function nativePackage(id){
  await bridgeStatus();
  const response=await fetch(endpoint+"/jobs/"+id+"/package",{headers:{Authorization:"Bearer "+token}});
  if(!response.ok)throw Error((await response.json()).error||"원본 패키지 생성 실패");
  return response.blob();
}
export function cancelNativeJob(id){return sessionRequest('/jobs/'+id+'/cancel',{method:'POST'});}
export function nativeVideoModels(){return sessionRequest('/models/video');}
export function nativePlanHistory(sourceId){return sessionRequest('/jobs/'+sourceId+'/plan');}
export function nativePlanResult(id){return sessionRequest('/jobs/'+id+'/result');}
export function nativePlanFileUrl(id,file,{remake=false}={}){
  const query=new URLSearchParams({path:file,access_token:token});
  if(remake)query.set('section','remake');
  return endpoint+'/jobs/'+id+'/file?'+query;
}
const jsonPost=payload=>({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
// Text-only prompt jobs. Results stay readable after a cancelled or partly failed job.
export function nativePromptPreview(planId,payload){return sessionRequest('/jobs/'+planId+'/prompts?preview=1',jsonPost(payload));}
export function nativePrompts(planId,requestId,payload){return sessionRequest('/jobs/'+planId+'/prompts?confirmed=1&id='+requestId,jsonPost(payload));}
export function nativePromptCheck(planId,payload){return sessionRequest('/jobs/'+planId+'/prompt-check',jsonPost(payload));}
export function nativePromptResult(id){return sessionRequest('/jobs/'+id+'/result');}
export async function nativePlan(parentId,settings,signal,progress){
  const id=crypto.randomUUID();
  const result=await runJob(id,signal,progress,()=>sessionRequest('/jobs/'+parentId+'/plan?id='+id,{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(settings),signal,
  }));
  return result.breakdown;
}

async function pollJob(id,signal,progress){
  while(true){
    signal.throwIfAborted();
    const status=await request('/jobs/'+id,{signal});
    await progress({...status,jobId:id});
    if(status.state==='done')return {
      jobId:id,model:status.model,provider:status.provider,coverage:status.coverage,
      breakdown:await request('/jobs/'+id+'/result',{signal}),
    };
    if(['failed','interrupted','error','cancelled'].includes(status.state))throw Error(status.error||'작업이 중단됐습니다.');
    await new Promise((resolve,reject)=>{
      const stop=()=>{clearTimeout(timer);reject(signal.reason);};
      const timer=setTimeout(()=>{signal.removeEventListener('abort',stop);resolve();},1000);
      signal.addEventListener('abort',stop,{once:true});
      if(signal.aborted)stop();
    });
  }
}

async function runJob(id,signal,progress,start){
  const cancel=()=>void cancelNativeJob(id).catch(()=>{});
  signal.addEventListener("abort",cancel,{once:true});
  try{
    signal.throwIfAborted();
    const submitted=start?await start():{id};
    if(signal.aborted&&submitted.id!==id&&!submitted.reused)void cancelNativeJob(submitted.id).catch(()=>{});
    signal.throwIfAborted();
    const result=await pollJob(submitted.id,signal,progress);
    return {...result,reused:submitted.reused===true};
  }finally{signal.removeEventListener("abort",cancel);}
}

export async function nativeAnalysis(file,provider,stems,signal,progress,ocrLang='ko',{mode='auto',fingerprint}={}){
  signal.throwIfAborted();
  const sourceHash=fingerprint??await videoFingerprint(file,signal);
  const id=crypto.randomUUID();
  const query=new URLSearchParams({id,provider,stems:String(Number(stems)),name:file.name,
    fingerprint:sourceHash,sourceSize:String(file.size),ocrLang,mode});
  return runJob(id,signal,progress,()=>request('/jobs?'+query,{
    method:'POST',body:file,signal,headers:{'Content-Type':'application/octet-stream'},
  }));
}

export function nativeResume(sourceId,provider,signal,progress,ocrLang='ko',stems=true){
  const id=crypto.randomUUID();
  const query=new URLSearchParams({id,provider,ocrLang,stems:String(Number(stems))});
  return runJob(id,signal,progress,()=>request('/jobs/'+sourceId+'/resume?'+query,{method:'POST',signal}));
}

export function nativeReview(sourceId,provider,signal,progress,ocrLang='ko',stems=true){
  const id=crypto.randomUUID();
  const query=new URLSearchParams({id,provider,ocrLang,stems:String(Number(stems))});
  return runJob(id,signal,progress,()=>request('/jobs/'+sourceId+'/review?'+query,{method:'POST',signal}));
}

export function nativeRun(data,jobId,provider,model){
  const labels={live_action:"실사",ai_video:"AI 영상",cg_3d:"3D",code_render:"코드 / 모션 그래픽",
    avatar:"아바타",screen_capture:"화면 녹화",still_motion:"정지 이미지 모션",static_hold:"정지 화면",
    anim_2d:"2D 애니메이션",stop_motion:"스톱모션",film_footage:"영화 / 방송"};
  const subtitleCues=nativeSubtitleCues(data);
  const shots=data.shots.map(shot=>({
    start:shot.start,end:shot.end,label:labels[shot.base?.label]||"검토 필요",
    subtitles:subtitleCues.filter(cue=>cue.start<shot.end&&cue.end>shot.start)
      .map(cue=>({...cue,start:Math.max(shot.start,cue.start),end:Math.min(shot.end,cue.end)})),
    evidence:(shot.base?.evidence??[]).join("\n"),
    route:shot.replication?.note || "원본 보고서의 리메이크 계획을 확인하세요.",
    nativeDetail:{replication:shot.replication,aspects:shot.aspects,narrative:shot.narrative,review:shot.review,
      reviewDifference:(()=>{const probabilities=shot.review?.raw_probs??shot.review?.label_probs;const label=probabilities&&Object.keys(probabilities).sort((a,b)=>probabilities[b]-probabilities[a])[0];return label&&label!==shot.base?.label?{final:labels[shot.base?.label]??shot.base?.label,review:labels[label]??label}:null;})()},
    automatic:{kind:labels[shot.base?.label]||"",confidence:shot.base?.confidence,
      evidence:[...(shot.base?.evidence??[]),...[shot.base?.uncertain,shot.base?.disputed].filter(Boolean)],
      source:"rea-video",reviewed:shot.base?.decided_by,uncertain:!!shot.base?.uncertain||!!shot.base?.disputed},
  }));
  const nativeFps=data.source?.fps;
  const fps=[24,30,60].includes(nativeFps)?nativeFps:30;
  return {id:crypto.randomUUID(),created:Date.now(),fps,duration:shots.at(-1).end-shots[0].start,
    start:shots[0].start,end:shots.at(-1).end,scope:"all",shots,native:{jobId,provider,model,workflow:data._bridge?.workflow,execution:data._bridge?.execution,provenance:data._bridge?.provenance,ko:data._bridge?.ko,coverage:data._bridge?.coverage,completeness:data._bridge?.completeness,summary:data.summary,story:data.review_story,aspects:data.review_aspects,cast:data.review_cast,source:data.source,subtitleInfo:{ocr:data.packaging?.ocr,speech:data.speech},audio:{tempo:data.audio?.tempo_bpm,hasAudio:data.audio?.has_audio}}};
}

export function nativeActionHistory(id){return sessionRequest('/jobs/'+id+'/action');}
export async function nativeLocalAction(id,kind,input,signal,progress){
 const requestId=crypto.randomUUID();
 const result=await runJob(requestId,signal,progress,()=>sessionRequest('/jobs/'+id+'/action?kind='+encodeURIComponent(kind)+'&id='+requestId,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input),signal}));
 return {id:result.jobId,...result.breakdown};
}

export async function bridgeHealth(signal){await checkProtocol(signal);return {connected:true};}
export function nativeJobStatus(id,signal){return sessionRequest('/jobs/'+id,{signal});}
export function nativeFollowJob(id,signal,progress){return runJob(id,signal,progress);}

export function nativeActivity(){return sessionRequest('/activity');}
