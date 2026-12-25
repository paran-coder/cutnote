import {analysisProgress} from './2026-12-01-analysis-progress-v0.7.6.mjs';
import {createGuideNavigation} from './2026-12-01-guide-navigation-v0.7.5.mjs';
import {styleReportHtml} from './2026-11-30-design-system-v0.7.3.mjs';
import {wirePcSetup,connectorCurrent,setupVersion} from './2026-12-25-cutnote-pc-setup-v0.8.0.mjs';
import {activeAnalysisJob,followActiveAnalysis} from './2026-11-30-analysis-recovery-v0.6.3.mjs';
import {monitorBridgeHealth} from './2026-11-30-bridge-health-v0.6.3.mjs';
import {hasUserReview,effectiveProductionMix,reviewLabels,captureReview,completenessText} from './2026-11-30-user-review-v0.6.3.mjs';
import {pausePageMedia,installPlaybackGuards} from './2026-11-30-playback-guard-v0.6.2.mjs';
import {simpleRemakeGuide} from './2026-11-30-simple-remake-v0.6.1.mjs';
import {localRemakeActions} from './2026-11-29-remake-actions-v0.6.0.mjs?v=0.6.3';
import {koreanDisplay,provenanceLines} from './2026-11-29-analysis-status-v0.6.0.mjs';
import {evidenceKo} from "./2026-11-19-evidence-ko-v0.3.5.mjs";
import {replaceNodes} from "./2026-11-29-dom-list-v0.5.0.mjs";
import {guideState} from "./2026-11-19-guide-state-v0.3.6.mjs";
import {analyze} from "./2026-11-18-analysis.mjs";
import {backup, normalize, restore} from "./2026-11-18-project-backup.mjs";
import {frames} from "./2026-11-18-review-frames.mjs";
import {estimateProduction} from "./2026-11-19-production.mjs";
import {guide, packageVideo, markdownText} from "./2026-11-19-video-package.mjs?v=0.7.7";
import {audioText, measureAudio} from "./2026-11-19-audio-levels.mjs";
import {measureTemporalCuts, temporalLines} from "./2026-11-19-temporal-evidence.mjs";
import {subtitleEditor} from "./2026-11-19-subtitle-editor.mjs?v=0.7.7";
import {toSrt} from "./2026-11-19-subtitle-candidates.mjs";
import {runSubtitles,splitSubtitles,toAss,subtitleStyle} from "./2026-11-19-subtitle-timeline.mjs?v=0.3.5";
import {connectBridge,bridgeStatus,bridgeHealth,nativeFollowJob,nativeActivity,cancelNativeJob,nativeAnalysis,nativeResume,nativeRun,openNativeReport,nativePackage,nativeHistory,nativeResult,videoFingerprint,isFullVideoFingerprint,nativeReportUrl,nativeFile,nativeHtml,nativeLocalization,nativePromptPreview,nativePrompts,nativePromptCheck,nativePromptResult,nativeJobStatus} from "./2026-11-19-native-bridge.mjs?v=0.6.3";
import {remakeSettings} from "./2026-11-28-remake-settings-v0.5.0.mjs";
import {promptStudio} from "./2026-12-25-prompt-studio-v0.8.0.mjs";
import {emptyStudio,studioBytes} from "./2026-12-25-prompt-versions-v0.8.0.mjs";

const $ = (id) => document.getElementById(id);
installPlaybackGuards();
const guideNavigation=createGuideNavigation({workspace:$('workspace-view'),guide:$('guide-view'),pauseMedia:pausePageMedia,
  onChange:open=>{for(const link of document.querySelectorAll('.guide-button')){if(open)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');}},
  onError:error=>{$('status').textContent=error.message;}
});
const archivedRunNotice="백업에 저장된 분석입니다. 원본 보고서와 계획 파일은 같은 영상의 로컬 분석 결과를 가져온 뒤 사용할 수 있습니다.";
const localExportNotice="브라우저에 저장된 검토 기록입니다. 원본 엔진의 보고서·자산·계획 파일은 원본 내보내기에서 별도로 받을 수 있습니다.";
const actionMenus=[...document.querySelectorAll(".action-menu")];
document.addEventListener("click",event=>{
  for(const menu of actionMenus){
    if(!menu.contains(event.target)||event.target.closest(".menu-items button"))menu.open=false;
  }
},true);
document.addEventListener("keydown",event=>{
  if(event.key!=="Escape")return;
  for(const menu of actionMenus)if(menu.open){menu.open=false;menu.querySelector("summary").focus();}
});
for(const menu of actionMenus)menu.addEventListener("toggle",()=>{
  if(menu.open)for(const other of actionMenus)if(other!==menu)other.open=false;
});
const demo = {
  id:"example", name:"제품 소개 영상", duration:12,
  shots:[
    {start:0,end:2.5,label:"타이포그래피",evidence:"큰 제목이 중앙에 등장합니다. 예시 설명입니다.",route:"문구와 등장 타이밍을 모션 그래픽으로 재현합니다."},
    {start:2.5,end:7,label:"제품 데모",evidence:"제품 중심으로 화면 구성이 바뀝니다. 예시 설명입니다.",route:"제품 이미지를 준비하고 가까운 구도로 동작을 보여줍니다."},
    {start:7,end:12,label:"클로징 카드",evidence:"로고와 행동 유도 문구로 전환됩니다. 예시 설명입니다.",route:"로고와 문구를 순서대로 보여주는 종료 카드를 만듭니다."},
  ],
};
let projects = [];
let current = demo;
let selected = 0;
let videoUrl;
let busy = false;
let activeProject = null;
let activeVideo = null;
let editing = false;
let repeatVideo = false;
let analysisController;
const database = new Promise((resolve,reject) => {
  const request = indexedDB.open("rea-video-workspace",1);
  request.onupgradeneeded = () => request.result.createObjectStore("projects",{keyPath:"id"});
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
async function storage(mode,fn) {
  const db = await database;
  return new Promise((resolve,reject) => {
    const transaction = db.transaction("projects",mode);
    let request;
    transaction.oncomplete = () => resolve(request?.result);
    transaction.onabort = () => reject(transaction.error || request?.error || new Error("프로젝트 저장이 중단됐습니다."));
    try { request = fn(transaction.objectStore("projects")); }
    catch (error) { transaction.abort(); reject(error); }
  });
}

async function updateProject(id, change) {
  const db = await database;
  return new Promise((resolve,reject) => {
    const transaction = db.transaction("projects","readwrite");
    const store = transaction.objectStore("projects");
    const request = store.get(id);
    let updated;
    request.onsuccess = () => {
      if (!request.result) { transaction.abort(); return; }
      try {
        updated = normalize(request.result);
        change(updated);
        store.put(updated);
      } catch (error) { transaction.abort(); reject(error); }
    };
    transaction.oncomplete = () => resolve(updated);
    transaction.onabort = () => reject(transaction.error || new Error("프로젝트를 저장할 수 없습니다."));
  });
}

function element(tag,text,className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if(className) node.className = className;
  return node;
}
const range = (shot) => `${shot.start.toFixed(2)} – ${shot.end.toFixed(2)}초`;

function renderProjects() {
  replaceNodes($("projects"),[demo,...projects].map(project => {
    const button = element("button",project.name,"list-button");
    button.disabled = busy;
    button.setAttribute("aria-pressed",String((activeProject?.id ?? demo.id)===project.id));
    button.onclick = () => {guideNavigation.close({replace:true});openProject(project===demo ? null : project);};
    return button;
  }));
  const help=element("a","사용안내","list-button guide-button");
  help.href="./2026-11-19-user-guide.html";
  if(guideNavigation.isOpen)help.setAttribute("aria-current","page");
  $("projects").insertBefore(help,$("projects").children[1]??null);
}
function koText(text,native=current?.native){return koreanDisplay(native?.ko?.[text]??text);}
let localizationView=0;
async function prepareKorean(run,state,frame,button){
  const id=run.native.jobId,view=++localizationView;let shown=-1;
  const isCurrent=()=>view===localizationView&&current===run&&current.native?.jobId===id&&!current.native.detached;
  try{for(;;){
    if(!isCurrent())return;
    const result=await nativeLocalization(id);
    if(!isCurrent())return;
    run.native.ko=result.translations;
    if(shown!==result.count){
      const url=await nativeReportUrl(id,'remake');
      if(!isCurrent())return;
      shown=result.count;frame.src=url+'&revision='+shown;
      $('remake')._refreshGuide?.();
      replaceNodes($('native-summary-details'),nativeSummaryDetails(run.native));
      const description=run.shots[selected]?.nativeDetail?.review?.description;if(description&&$('cut-description'))$('cut-description').textContent=koText(description,run.native);
    }
    const translating=['running','cancelling'].includes(result.state);
    const terminalError=['failed','interrupted','error','cancelled'].includes(result.state);
    state.textContent=result.state==='done'?'한국어 리메이크 가이드입니다. 모델 미선택 시 초안이며 명령어·모델명은 원문을 유지합니다.':
      result.state==='cancelling'?'한국어 번역 중단 요청 · 종료 대기 중':
      translating?`한국어 준비 중 · ${result.count}/${result.total}개 문장 표시 가능`:
      terminalError?'번역 중단 · '+result.error:'저장된 한국어 안내와 원문을 표시합니다.';
    button.hidden=result.state==='done';
    button.disabled=result.state==='cancelling';
    button.dataset.jobId=translating?result.id??'':'';
    button.textContent=translating?'번역 중단':'전체 한국어 번역 시작';
    if(!translating)break;
    await new Promise(resolve=>setTimeout(resolve,2000));
  }}catch(error){
    if(!isCurrent())return;
    state.textContent='한국어 상태 확인 실패 · '+error.message+' · 원본 가이드를 표시합니다.';
    const url=await nativeReportUrl(id,'remake').catch(()=>null);
    if(isCurrent()&&url)frame.src=url;
  }
}
function evidenceNodes(items){
  const translated=[...new Set(items.map(text=>current?.native?.ko?.[text]??evidenceKo(text)).filter(Boolean))];
  const original=element('details','');original.append(element('summary','원본 측정 근거 보기 (원문)'));
  for(const text of items)original.append(element('p',text));
  return [...translated.map(text=>element('p',text)),...(!translated.length&&items.length?[element('p','추가 측정 근거가 있습니다. 아직 한국어 표시가 제공되지 않는 항목은 원문에서 확인할 수 있습니다.')]:[]),...(items.length?[original]:[])];
}
function simpleGuideView(run,options={}){
  return simpleRemakeGuide(run,{translate:text=>koText(text,run.native),onScene:index=>{
    document.querySelector('[data-tab="cuts"]')?.click();selectShot(index);
  },...options});
}
// One studio per analysis record. It survives redraws of the same record, so text being typed is not lost.
let studio=null,connectorState={current:true};
async function saveStudio(target,change){
  let value;
  const saved=await updateProject(target.projectId,project=>{
    const row=project.videos.find(video=>video.id===target.videoId)?.runs.find(item=>item.id===target.runId);
    if(!row)throw Error('이 분석 기록이 더 이상 없습니다.');
    row.promptStudio??=emptyStudio();
    value=change(row.promptStudio);
  });
  const row=saved.videos.find(video=>video.id===target.videoId).runs.find(item=>item.id===target.runId);
  projects=projects.map(item=>item.id===saved.id?saved:item);
  if(activeProject?.id===saved.id){activeProject=saved;activeVideo=saved.videos.find(video=>video.id===activeVideo?.id)??activeVideo;}
  if(current.id===target.runId)current.promptStudio=row.promptStudio;
  return {value,studio:structuredClone(row.promptStudio),bytes:studioBytes(saved)};
}
function studioFor(run,options={}){
  const detached=!run.native?.jobId||!!run.native.detached;
  const key=[activeProject.id,run.id,run.native?.jobId,detached,run.shots.length].join('|');
  if(studio?.key===key){studio.options=options;return studio.view;}
  closeStudio();
  const target={projectId:activeProject.id,videoId:activeVideo.id,runId:run.id};
  const mine=studio={key,options};
  mine.view=promptStudio(run,{detached,provider:run.native?.provider,connector:()=>connectorState,
    saveStudio:(_,change)=>saveStudio(target,change),
    onSettings:()=>mine.options.onSettings?.(),applyPrompts:(...values)=>mine.options.applyPrompts(...values),
    onScene:index=>{document.querySelector('[data-tab="cuts"]')?.click();selectShot(index);},
    bridge:{preview:nativePromptPreview,generate:nativePrompts,check:nativePromptCheck,result:nativePromptResult,status:nativeJobStatus,cancel:cancelNativeJob,
      describe:shot=>koText(shot.nativeDetail?.review?.description,run.native)||shotTitle(shot)}});
  return mine.view;
}
function closeStudio(){studio?.view.dispose();studio=null;}
function renderRemake(run){
  const keepStudio=activeProject&&activeVideo&&(run.native?.jobId||run.promptStudio);
  if(studio&&(!keepStudio||!studio.key.startsWith(activeProject.id+'|'+run.id+'|'+run.native?.jobId+'|')))closeStudio();
  if(run.native?.jobId&&!run.native.detached){
    const frame=element('iframe','');frame.id='remake-report-frame';frame.setAttribute('data-rea-report','');frame.title='원본 rea-video 리메이크 계획';frame.setAttribute('sandbox','allow-scripts allow-downloads');frame.referrerPolicy='no-referrer';
    const state=element('p','원본 보고서의 리메이크 계획입니다. 생성 모델과 교체할 소재를 정하지 않은 계획은 원본에서 초안으로 표시됩니다.');
    state.className='original-plan-note';
    const translate=element('button','전체 한국어 번역 시작');translate.hidden=true;
    translate.onclick=async()=>{
      if(translate.dataset.jobId){
        translate.disabled=true;
        state.textContent='한국어 번역 중단 요청 · 종료 대기 중';
        try{await cancelNativeJob(translate.dataset.jobId);void prepareKorean(run,state,frame,translate);}
        catch(error){state.textContent=error.message;translate.disabled=false;}
        return;
      }
      if(!confirm('이 영상의 분석 문장을 '+run.native.provider+' 구독 서비스로 보내 한국어로 번역할까요? 영상·이미지는 보내지 않습니다. 번역에 구독 사용량이 소모됩니다.'))return;
      const requestId=crypto.randomUUID();
      translate.dataset.jobId=requestId;
      translate.textContent='번역 중단';
      state.textContent='한국어 번역 준비 중';
      try{await nativeLocalization(run.native.jobId,true,requestId);void prepareKorean(run,state,frame,translate);}
      catch(error){state.textContent=error.message;translate.dataset.jobId='';translate.textContent='전체 한국어 번역 시작';translate.disabled=false;}
    };
    const original=element('details','', 'remake-original-guide');
    original.open=false;
    original.append(element('summary','원본 리메이크 보고서'),element('p','아래 원본 가이드의 제작 방식과 음성·음악 출처는 추정입니다. 효과음 개수도 실제 청취 전에는 후보 수로 해석하세요.'),state,translate,frame);
    const settings=remakeSettings(run.native.jobId,{
      isCurrent:()=>current.id===run.id&&current.native?.jobId===run.native.jobId,
      preferredPlan:()=>workshop?.planId(),
      onPlanSelected:plan=>{if(plan)void workshop?.openPlan(plan);},
      onEditPrompt:id=>workshop?.open(id),
      onProgress:(text,failed)=>workshop?.planProgress(text,failed),
    });
    const openSettings=()=>{technical.open=true;settings.querySelector('button')?.click();};
    const workshop=activeProject&&activeVideo?studioFor(run,{onSettings:openSettings,applyPrompts:(...values)=>settings.savePrompts(...values)}):null;
    const tools=localRemakeActions(run.native.jobId,{shots:run.shots.length,isCurrent:()=>current.id===run.id,onBusy:setBusy});
    const technical=element('details','', 'remake-technical');technical.append(element('summary','기술 상세'),element('p','제작 모델 설정, 로컬 제작 도구와 원본 보고서입니다. 필요한 작업만 펼쳐보세요.'),settings,tools,original);
    const view=()=>simpleGuideView(run,{
      onSettings:openSettings,
      onStudio:workshop?()=>workshop.open():undefined,
      onTools:()=>{technical.open=true;tools.open=true;tools.scrollIntoView({block:'start'});},
    });
    $('remake').replaceChildren(element('h2','리메이크 가이드'),view(),...(workshop?[workshop]:[]),technical);
    $('remake')._refreshGuide=()=>{if(current.id===run.id)$('remake-simple-guide')?.replaceWith(view());};
    technical.addEventListener('toggle',()=>{if(!technical.open)pausePageMedia();});
    let opened=false;
    original.addEventListener('toggle',()=>{
      if(!original.open){pausePageMedia();return;}if(opened)return;opened=true;
      void nativeReportUrl(run.native.jobId,'remake').then(url=>{if(current.id===run.id)frame.src=url;})
        .catch(()=>{if(current.id===run.id)state.textContent='원본 리메이크 보고서를 열 수 없습니다.';});
      void prepareKorean(run,state,frame,translate);
    });
    return;
  }
  const technical=element('details','', 'remake-technical');technical.append(element('summary','기술 상세'));
  const workshop=keepStudio?studioFor(run):null;
  for(const [index,shot] of run.shots.entries())technical.append(element('h3',`장면 ${index+1}`),element('p',guide(shot)));
  $('remake').replaceChildren(element('h2','리메이크 가이드'),simpleGuideView(run,workshop?{onStudio:()=>workshop.open()}:{}),...(workshop?[workshop]:[]),technical);
  $('remake')._refreshGuide=null;
}

let deletingProjectId=null;
$('delete-project').onclick=()=>{
  if(busy||!activeProject)return;
  deletingProjectId=activeProject.id;
  $('delete-description').textContent=`“${activeProject.name}” 프로젝트를 삭제할까요? 영상 ${activeProject.videos.length}개와 이 프로젝트의 분석 기록이 삭제됩니다.`;
  $('delete-dialog').showModal();
};
$('delete-cancel').onclick=()=>{$('delete-dialog').close();deletingProjectId=null;};
$('delete-confirm').onclick=async()=>{
  if(!deletingProjectId||busy)return;
  const id=deletingProjectId;$('delete-confirm').disabled=true;
  try{
    await storage('readwrite',store=>store.delete(id));
    projects=projects.filter(project=>project.id!==id);$('delete-dialog').close();deletingProjectId=null;
    openProject(projects[0]??null);$('status').textContent='프로젝트를 삭제했습니다.';
  }catch(error){$('delete-description').textContent='삭제 실패 · '+error.message;}
  finally{$('delete-confirm').disabled=false;}
};

function updateReviewPresentation(run){
  const edited=hasUserReview(run),summary=$('production-summary');
  if(summary&&run.native){
    const mix=effectiveProductionMix(run).map(row=>`${reviewLabels[row.label]??row.label} ${Math.round(row.ratio*100)}%`).join(' · ');
    summary.replaceChildren(element('p',(edited?'사용자 검토 반영 구성 · ':'제작 방식 구성(추정) · ')+(mix||'원본 보고서를 확인하세요.')),
      element('p','구성 비율은 분류된 영상 길이의 비율이며 실제 제작 도구를 확인한 확률이 아닙니다.'),
      element('p',edited?'사용자 수정 사항을 반영했습니다. 원본의 분류 점수는 수정한 판정의 정확도를 나타내지 않습니다.':`원본 분류 점수 ${Math.round((run.native.summary?.confidence??0)*100)}% · 불확실 표시 ${run.shots.filter(shot=>shot.automatic?.uncertain).length}컷`));
  }
  for(const [id,normal,review] of [['html','HTML 보고서','검토본 HTML 보고서'],['md','VIDEO.md','검토본 VIDEO.md'],['video-package','분석 패키지 다운로드','검토본 패키지 다운로드']])if($(id))$(id).textContent=edited?review:normal;
  for(const id of ['html-original','md-original','package-original'])if($(id))$(id).hidden=!run.native?.jobId||!!run.native.detached;
  if($('user-review-notice')){$('user-review-notice').hidden=!edited;$('user-review-notice').textContent='사용자 검토 반영본입니다. 기본 내보내기는 수정한 판정·메모·자막을 포함하고, 원본 보고서와 자산은 별도로 보존합니다.';}
  if($('analysis-completeness')){$('analysis-completeness').hidden=!run.native;$('analysis-completeness').textContent=run.native?completenessText(run.native.completeness):'';}
}

function executionReceipt(native){
  const execution=native.execution;
  const identity=native.jobId?`원본 작업 · ${native.jobId}`:'백업 분석 기록';
  const completed=execution?.completedAt?new Date(execution.completedAt):null;
  const saved=completed&&Number.isFinite(completed.getTime())?`저장 ${completed.toLocaleString('ko-KR')}`:'저장 시각 확인 중';
  return execution?`${identity} · ${execution.resumedFrom?'중단 작업 재개':'분석 기록'} · ${saved}`:`${identity} · ${saved}`;
}
function analysisProvenancePanel(native){
  const panel=element('details','');panel.id='native-provenance';panel.append(element('summary','분석 절차 확인'));
  for(const line of provenanceLines(native))panel.append(element('p',line));
  panel.append(element('p',native.subtitleInfo?.speech?.ok?'원본 음성 전사 결과가 있습니다. 전사는 실제 청취 검토나 음원 출처 확정을 의미하지 않습니다.':'음성 전사 미완료 · '+(native.subtitleInfo?.speech?.reason??'실행 정보 없음')),
    element('p','실제 청취 검토를 입증하는 기록은 없습니다. 음성·음악 출처와 효과음 후보는 확정 결과로 사용하지 마세요.'));
  return panel;
}

function nativeSummaryDetails(native){
  const nodes=[],story=native.story;
  const topic=(title,...content)=>{const section=element('section','','summary-topic');section.append(element('h3',title),...content);nodes.push(section);};
  if(story?.summary)topic('핵심 내용',element('p',koText(story.summary,native)));
  if(story?.hook)topic('도입부 구성',element('p',koText(story.hook,native)));
  if(story?.highlights?.length){const list=element('ul','');for(const point of story.highlights)list.append(element('li',koText(point,native)));topic('주요 표현 방식',list);}
  for(const [group,key,title] of [['camera','setups','카메라 구성'],['lighting','lighting_overall','전체 조명'],['grade','grade_overall','색감'],['editing','editing','편집']]){
    const value=native.aspects?.[group]?.[key];if(typeof value==='string'&&value.trim())topic(title,element('p',koText(value,native)));
  }
  return nodes;
}
async function loadOriginalReport(run){
  const frame=$('original-report-frame'),jobId=run.native?.detached?null:run.native?.jobId;
  if(!jobId||frame.dataset.loadedJob===jobId||frame.dataset.loadingJob===jobId)return;
  frame.dataset.loadingJob=jobId;$('original-report-state').textContent='원본 보고서를 불러오는 중';
  try{const url=await nativeReportUrl(jobId);if(current.id!==run.id||$('original-result').hidden)return;
    frame.src=url;frame.hidden=false;frame.dataset.loadedJob=jobId;$('original-report-state').textContent='원본 엔진 보고서입니다. 사용자 검토 반영본은 기본 내보내기에서 받을 수 있습니다.';
  }catch(error){if(current.id===run.id)$('original-report-state').textContent='원본 보고서 조회 실패 · '+error.message;}
  finally{if(frame.dataset.loadingJob===jobId)delete frame.dataset.loadingJob;}
}

function showAnalysis(project) {
  pausePageMedia();
  current = project;
  $("analysis-view").hidden=false;
  $("empty-analysis").hidden=true;
  $('workflow-notice').hidden=!project.native||project.native.workflow==='upstream-skill-v0.4.0';
  const reportId=project.native?.detached?null:project.native?.jobId;
  $("original-result").hidden=true;
  $("original-report-tab").hidden=!reportId;
  for(const tab of document.querySelectorAll('[data-tab]')){
    const selected=tab.dataset.tab==='cuts';$(tab.dataset.tab).hidden=!selected;tab.setAttribute('aria-pressed',String(selected));
  }
  $("original-report-frame").hidden=true;
  $("original-report-frame").removeAttribute("src");
  delete $('original-report-frame').dataset.loadedJob;
  if(reportId)$('original-report-state').textContent='원본 보고서 탭을 선택하면 보고서를 불러옵니다. 사용자 수정 사항은 원본에 덮어쓰지 않습니다.';
  const video = $("video");
  video.removeAttribute("src");
  video.load();
  if(videoUrl) URL.revokeObjectURL(videoUrl);
  videoUrl = project.file ? URL.createObjectURL(project.file) : undefined;
  if(videoUrl) video.src = videoUrl;
  video.hidden = !videoUrl;
  $("demo").hidden = !!videoUrl;
  $("count").textContent = project.shots.length;
  $("status").textContent = "";
  $("summary").replaceChildren(
    element("h2","전체 요약"),
    element("p",`${project.scope==="range" ? range(project)+" · " : ""}${project.duration.toFixed(2)}초 · ${project.shots.length}개 컷`),
    element("p",project.native ? "사용자 PC에서 원본 rea-video로 분석한 결과입니다." : project.id==="example" ? "작업공간 사용법을 보여주는 예시 프로젝트입니다." :
      `초당 ${project.fps}회 샘플링하여 색 분포와 밝기 변화를 측정했습니다. 제작 방식, 화면 내용, 오디오는 분석 대기 항목입니다.`),
  );
  if(project.native){
    if(project.native.detached)$("summary").append(element("p",archivedRunNotice));
    if(project.native.reviewState==="running"&&!project.native.detached)$("summary").append(element("p",`AI 검토 진행 중 · ${project.native.reviewedShots??0}/${project.shots.length}컷 반영. 미검토 컷은 원본 측정 후보입니다.`));
    if(project.native.reviewState==="interrupted")$("summary").append(element("p",`AI 검토 중단 · 반영된 ${project.native.reviewedShots??0}/${project.shots.length}컷과 원본 결과는 보존됐습니다.`));
    $('summary').append(analysisProvenancePanel(project.native));
    const receipt=element('p','');receipt.id='native-execution-receipt';receipt.textContent=executionReceipt(project.native);$('summary').append(receipt);
    const coverage=project.native.coverage;
    if(coverage){
      $("summary").append(element("p",`원본 AI 검토 반영 ${coverage.reviewed}/${coverage.total}컷 · 미반영 ${coverage.unreviewed}컷`));
      if(coverage.problems.length){
        const details=element('details',''),items=element('ul','');
        for(const problem of coverage.problems)items.append(element('li',problem));
        details.append(element('summary',`원본 검토 문제 ${coverage.problems.length}건`),items);
        $("summary").append(details);
      }
    }
    const production=element('section','');production.id='production-summary';$('summary').append(production);
    $('summary').append(element('p','분석 엔진 · 원본 rea-video / 화면 검토 · '+project.native.provider+(project.native.model?' / 모델 · '+project.native.model:'')));
    const details=element('section','');details.id='native-summary-details';details.append(...nativeSummaryDetails(project.native));$('summary').append(details);
    const original=element("details",""),label=element("summary","원본 요약 보기 (원문)");original.append(label,element("p",project.native.summary?.verdict||""));$("summary").append(original);
  }
  renderSubtitleResults(project);
  updateReviewPresentation(project);
  if(reportId)void nativeResult(reportId).then(data=>{
    if(current.id!==project.id)return;
    const fresh=nativeRun(data,project.native.jobId,project.native.provider,project.native.model);
    project.native.workflow=fresh.native.workflow;
    $('workflow-notice').hidden=project.native.workflow==='upstream-skill-v0.4.0';
    Object.assign(project.native,{story:fresh.native.story,aspects:fresh.native.aspects,cast:fresh.native.cast,ko:fresh.native.ko??project.native.ko});
    replaceNodes($('native-summary-details'),nativeSummaryDetails(project.native));
    const changedLanguage=project.native.subtitleInfo?.ocr?.lang!==fresh.native.subtitleInfo?.ocr?.lang;
    project.native.subtitleInfo=fresh.native.subtitleInfo;
    project.native.execution=fresh.native.execution;project.native.provenance=fresh.native.provenance;project.native.completeness=fresh.native.completeness;project.native.coverage=fresh.native.coverage;
    $('native-provenance')?.replaceWith(analysisProvenancePanel(project.native));
    if($('native-execution-receipt'))$('native-execution-receipt').textContent=executionReceipt(project.native);
    project.shots.forEach((shot,index)=>{if(fresh.shots[index])shot.nativeDetail=fresh.shots[index].nativeDetail;});
    if(!project.native.subtitleEdited&&(!runSubtitles(project).length||changedLanguage))project.shots.forEach((shot,index)=>{shot.subtitles=fresh.shots[index]?.subtitles??[];});
    renderSubtitleResults(project);updateReviewPresentation(project);
    $('remake')._refreshGuide?.();
  }).catch(()=>{});
  renderRemake(project);
  $("estimate").hidden = !project.file;
  $("measure-audio").hidden = !project.file;
  $("observe-motion").hidden = !project.file;
  $("subtitle-timeline").hidden = !project.file;
  $("native-analyze").hidden = !project.file;
  $("native-analyze").textContent = "영상 분석";
  $("native-report").hidden = true;
  renderProjects();
  selectShot(0,false);
}

function openProject(project, videoId, runId) {
  pausePageMedia();
  activeProject = project;
  $("title").textContent = project?.name ?? demo.name;
  $("kind").textContent = project ? "로컬 프로젝트" : "예시 분석";
  $("rename").hidden=!project;
  $("status").textContent = "";
  $("project-actions").hidden = $("library").hidden = !project;
  const videos = project?.videos ?? [];
  $("video-count").textContent = videos.length;
  $("empty-project").hidden = videos.length > 0;
  $("video-controls").hidden = !videos.length;
  replaceNodes($("video-select"),videos.map(video => new Option(video.name,video.id)));
  activeVideo = videos.find(video => video.id===videoId) ?? videos[0] ?? null;
  $("analysis-view").hidden = Boolean(project && !activeVideo);
  if (!project) showAnalysis(demo);
  else if (activeVideo) selectVideo(activeVideo,runId);
  else {
    current = {id:null,shots:[]};
    for(const id of ['analysis-completeness','user-review-notice'])$(id).hidden=true;
    $("empty-analysis").hidden=true;
    $("workflow-notice").hidden=true;
    $("native-analyze").hidden=true;
    for(const id of ["estimate","measure-audio","observe-motion"])$(id).hidden=true;
    frames(null,null,0,$("review-frames"),$("frame-status"));
    $("video").removeAttribute("src");
    $("video").load();
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    videoUrl = undefined;
  }
  renderProjects();
  if(project&&activeVideo)void importCompletedResult(project,activeVideo);
}
function attachRunningAnalysis(job,projectId,videoId){
  return followActiveAnalysis(job,{
    onStart:controller=>{analysisController=controller;setBusy(true);$('analysis-progress').hidden=false;$('progress').removeAttribute('value');$('stop-analysis').disabled=job.state==='cancelling';$('status').textContent='실행 중인 분석에 다시 연결했습니다 · 작업 '+job.id;},
    onProgress:status=>{$('status').textContent=(status.phase||'기존 분석 진행 중')+' · 작업 '+job.id;$('stop-analysis').disabled=status.state==='cancelling';},
    onResult:async result=>{
      const run=nativeRun(result.breakdown,job.id,result.provider??job.provider,result.model??job.model);let shownId=current.id;
      const updated=await updateProject(projectId,project=>{const video=project.videos.find(row=>row.id===videoId);if(!video)return;
        const index=video.runs.findIndex(row=>row.native?.jobId===job.id&&!row.native.detached);
        if(index>=0&&!hasUserReview(video.runs[index])){run.id=video.runs[index].id;video.runs[index]=run;}else video.runs.unshift(run);
        if(!shownId||current.native?.jobId===job.id&&!hasUserReview(current))shownId=run.id;
      });
      projects=projects.map(row=>row.id===updated.id?updated:row);
      if(activeProject?.id===projectId&&activeVideo?.id===videoId)showSaved(updated,videoId,shownId);
      $('status').textContent=completenessText(run.native.completeness)+' · 재연결한 작업 결과를 저장했습니다';
    },
    onError:(error,cancelled)=>{$('status').textContent=cancelled?'분석 중단 요청을 보냈습니다. 반영된 결과는 보존됩니다.':'기존 분석 조회 실패 · '+error.message;},
    onFinish:controller=>{if(analysisController===controller){analysisController=null;$('analysis-progress').hidden=true;setBusy(false);}},
  });
}

let importingResult=false;
async function importCompletedResult(project,video){
  if(importingResult||busy||!video?.file)return;
  importingResult=true;
  try{
    const {jobs}=await nativeHistory(undefined,[video.file.size]);
    if(jobs.some(job=>['running','cancelling'].includes(job.state)&&job.source?.size===video.file.size)&&activeProject?.id===project.id&&activeVideo?.id===video.id){
      const fingerprint=await videoFingerprint(video.file);
      if(busy||activeProject?.id!==project.id||activeVideo?.id!==video.id)return;
      const active=activeAnalysisJob(jobs,fingerprint,video.file.size);
      if(active){attachRunningAnalysis(active,project.id,video.id);return;}
    }
    const candidates=jobs.filter(job=>job.state==='done'&&job.hasResult!==false&&!job.source.range&&job.source.size===video.file.size&&!video.runs.some(run=>run.native?.jobId===job.id&&!run.native.detached));
    if(!candidates.length)return;
    const fingerprint=await videoFingerprint(video.file);
    const match=candidates.find(job=>job.source.fingerprint===fingerprint);
    if(!match)return;
    const data=await nativeResult(match.id);
    if(activeProject?.id!==project.id||activeVideo?.id!==video.id)return;
    const run=nativeRun(data,match.id,match.provider,match.model);
    const saved=await updateProject(project.id,item=>{const v=item.videos.find(row=>row.id===video.id);if(v&&!v.runs.some(row=>row.native?.jobId===match.id&&!row.native.detached))v.runs.unshift(run);});
    projects=projects.map(item=>item.id===saved.id?saved:item);
    if(activeProject?.id!==project.id||activeVideo?.id!==video.id)return;
    activeProject=saved;
    activeVideo=saved.videos.find(row=>row.id===video.id);
    replaceNodes($('history'),activeVideo.runs.map(item=>new Option(`${new Date(item.created).toLocaleString('ko-KR')} · ${item.scope==='range'?range(item):'전체'} · ${item.fps}회/초 · ${item.shots.length}컷`,item.id)));
    if(!current.id)selectVideo(activeVideo,run.id);else $('history').value=current.id;
    $('status').textContent=`새 분석 기록을 저장했습니다 · ${run.shots.length}컷 · 현재 선택한 기록과 화면은 유지됩니다.`;
  }catch{}finally{importingResult=false;}
}
setInterval(()=>{if(activeProject&&activeVideo)void importCompletedResult(activeProject,activeVideo);},15000);

function selectVideo(video, runId) {
  pausePageMedia();
  activeVideo = video;
  $("video-select").value = video.id;
  replaceNodes($("history"),video.runs.map(run => new Option(
    `${new Date(run.created).toLocaleString("ko-KR")} · ${run.scope==="range" ? range(run) : "전체"} · ${run.fps}회/초 · ${run.shots.length}컷`,run.id)));
  const run = video.runs.find(item => item.id === runId) ?? video.runs[0];
  if (!run) {
    current = {id:null,name:video.name,file:video.file,shots:[],fps:30};
    for(const id of ['analysis-completeness','user-review-notice'])$(id).hidden=true;
    $("history").replaceChildren(new Option("분석 전",""));
    $("analysis-view").hidden=true;
    $("empty-analysis").hidden=false;
    $("workflow-notice").hidden=true;
    $("original-report-frame").removeAttribute("src");
    $("native-analyze").hidden=false;
    for(const id of ["estimate","measure-audio","observe-motion"])$(id).hidden=true;
    frames(null,null,0,$("review-frames"),$("frame-status"));
    $("video").removeAttribute("src");
    $("video").load();
    if(videoUrl) URL.revokeObjectURL(videoUrl);
    videoUrl=undefined;
    return;
  }
  $("history").value = run.id;
  showAnalysis({...run,name:video.name,file:video.file});
}

function setBusy(value) {
  busy = value;
  for (const id of ["new","restore","add-video","rename","backup","delete-project","rerun","video-select","history","estimate","measure-audio","observe-motion","subtitle-timeline","native-analyze","bridge-connect"]) {
    $(id).disabled = value;
  }
  renderProjects();
}

function showSaved(project,videoId,runId) {
  projects = [project,...projects.filter(item => item.id!==project.id)];
  openProject(project,videoId,runId);
}

function renderSubtitleResults(run){
  const target=$("subtitle-results"),cues=runSubtitles(run);
  $("srt").hidden=$("ass").hidden=!cues.length;
  target.replaceChildren();
  if(!cues.length){
    target.append(element("p","추출된 자막이 없습니다. 자막 결과 0건입니다."));
    if(run.native?.subtitleInfo)target.append(element("p",run.native.subtitleInfo.speech?.reason==="not_installed"?"현재 원본 실행 환경에 음성 인식(ASR)이 설치되지 않았고, 화면 자막(OCR) 결과도 없습니다. 편집 창은 자동 분석 자막을 새로 생성하지 않습니다.":"원본 분석에 저장된 자막이 없습니다. OCR·음성 인식 실행 상태를 원본 보고서에서 확인하세요."));
    return;
  }
  const language={ko:'한국어·영어',zh:'중국어·영어',ja:'일본어'}[run.native?.subtitleInfo?.ocr?.lang]??'이전 기본 모델';
  const asr=cues.every(cue=>cue.source==='rea-video-asr');
  target.append(element("p",asr?`대사 전사 후보 ${cues.length}개 · 원본 로컬 ASR`:`자막 후보 ${cues.length}개 · 원본 OCR 분류 · ${language}`),element("p",asr?'화면 자막이 없어 원본 음성 전사를 표시합니다. 자동 전사이며 말하지 않은 단어가 섞일 수 있습니다.':'화면 글자를 추출한 결과이며 대사 전사가 아닙니다. 로고·크레딧이 자막으로 분류될 수 있으므로 내용을 확인하세요.'));
  const table=element("table","");
  for(const cue of cues){const row=element("tr","");row.append(element("td",range(cue)),element("td",cue.text));table.append(row);}
  target.append(table);
}
function selectShot(index,seek=true) {
  selected = index;
  const shot = current.shots[index];
  renderSubtitleSummary(shot);
  $("scene").textContent = shot.label;
  $("demo-time").textContent = range(shot);
  const description=element('p',koText(shot.nativeDetail?.review?.description)|| (shot.nativeDetail?'원본 측정과 AI 검토 근거는 아래에 구분해 표시합니다.':shot.evidence));description.id='cut-description';
  const difference=shot.nativeDetail?.reviewDifference;
  $("evidence").replaceChildren(element("h3",shotTitle(shot)),element("p",range(shot)),description,
    ...(difference?[element('p',`판정 차이 있음 · 원본 최종: ${difference.final} / AI 화면 검토: ${difference.review}. 원본 융합 규칙에 따른 최종 판정을 유지했으며, 근거를 비교해 확인하세요.`)]:[]));
  $("review-panel").hidden = !videoUrl;
  replaceNodes($("automatic-evidence"),[
    element("h3",shot.automatic?.kind ? `추정 · ${shot.automatic.kind}${shot.automatic.uncertain?" · 불확실":""}` : "제작 방식 AI 검토 전"),
    ...(shot.automatic?.source!=="rea-video" ? [element("p","브라우저 측정만으로 AI 영상·실사·3D 제작 방식을 판정할 수 없습니다. 영상 분석에서 AI 검토를 실행하세요.")] : []),
    ...(shot.automatic?.source==="rea-video" ? [element("p",`원본 rea-video · 신뢰도 ${Math.round((shot.automatic.confidence??0)*100)}% · ${({fused_agent:"도구·AI 검토 결합",agent:"AI 시각 검토",deterministic:"도구 측정",fused_vlm:"도구·시각 모델 결합",vlm:"시각 모델"})[shot.automatic.reviewed]||"원본 판정"}`)] : []),
    ...evidenceNodes(shot.automatic?.evidence??[]),
    ...(shot.graphics?.evidence??[]).map(item=>element("p","그래픽 관찰 · "+item)),
    ...(shot.audio ? [element("p",audioText(shot.audio))] : [])]);
  $("temporal-evidence").hidden = !shot.temporal;
  replaceNodes($("temporal-evidence"),[element("h3","연속 프레임 관찰"),
    ...(shot.temporal ? temporalLines(shot.temporal).map(item=>element("p",item)) : [])]);
  $("review-kind").value = shot.review?.kind ?? "";
  $("review-camera").value = shot.review?.camera ?? "";
  $("review-note").value = shot.review?.note ?? "";
  $("review-status").textContent = "";
  frames(videoUrl,shot,current.fps,$("review-frames"),$("frame-status"));
  if(seek && videoUrl) $("video").currentTime = shot.start;
  for(const [id,timeline] of [["shots",false],["timeline",true]]) {
    const container = $(id);
    if(container.childElementCount!==current.shots.length || !seek) {
      replaceNodes(container,current.shots.map((item,n) => {
        const button = element("button",timeline ? String(n+1) : `컷 ${n+1} · ${shotTitle(item)}`,timeline ? "" : "list-button");
        if(!timeline) button.append(element("small",range(item)));
        if(timeline) button.style.flexGrow = String(item.end-item.start);
        button.setAttribute("aria-label",`컷 ${n+1}, ${range(item)}`);
        button.onclick = () => selectShot(n);
        return button;
      }));
    }
    Array.from(container.children).forEach((button,n) => button.setAttribute("aria-pressed",String(n===selected)));
  }
}

function shotTitle(shot) {
  if(shot.review?.kind)return `${shot.review.kind} · 사용자 판정`;
  if(shot.automatic?.kind)return `${shot.automatic.kind} 추정`;
  return shot.automatic ? "제작 방식 AI 검토 전" : shot.label;
}

function renderSubtitleSummary(shot) {
  const count=shot.subtitles?.length??0;
  $("subtitle-summary").textContent=count?`저장한 자막 ${count}개`:"";
  $("srt").hidden=!current.shots.some(item=>item.subtitles?.length);
  $("ass").hidden=$("srt").hidden;
}

const openSubtitles=subtitleEditor($("subtitle-dialog"),async ({projectId,videoId,runId,index,timeline},subtitles,style)=>{
  const project=await updateProject(projectId,item=>{
    const run=item.videos.find(video=>video.id===videoId).runs.find(run=>run.id===runId);
    if(timeline){
      const split=splitSubtitles(run.shots,subtitles);
      run.shots.forEach((shot,n)=>{shot.subtitles=split[n];});
      run.subtitleStyle=subtitleStyle(style);
    }else run.shots[index].subtitles=subtitles;
    if(run.native)run.native.subtitleEdited=true;
  });
  projects=projects.map(item=>item.id===projectId?project:item);
  activeProject=project;
  activeVideo=project.videos.find(video=>video.id===videoId);
  const saved=activeVideo.runs.find(run=>run.id===runId);
  current.shots=saved.shots;
  if(saved.native)current.native=saved.native;
  current.subtitleStyle=saved.subtitleStyle;
  renderSubtitleResults(current);updateReviewPresentation(current);
  renderSubtitleSummary(current.shots[selected]);
  $("status").textContent="자막을 저장했습니다.";
});
$("subtitle-timeline").onclick=()=>{
  if(busy||!activeVideo)return;
  const start=current.shots[0].start,end=current.shots.at(-1).end;
  openSubtitles({projectId:activeProject.id,videoId:activeVideo.id,runId:current.id,timeline:true,
    shot:{start,end,subtitles:runSubtitles(current)},file:activeVideo.file,style:current.subtitleStyle,
    seek:time=>{$("video").currentTime=time;}});
};
$("open-subtitles").onclick=()=>{
  if(busy||!activeVideo)return;
  openSubtitles({projectId:activeProject.id,videoId:activeVideo.id,runId:current.id,index:selected,
    shot:current.shots[selected],file:activeVideo.file,seek:time=>{$("video").currentTime=time;}});
};

$("review-form").onsubmit = async event => {
  event.preventDefault();
  if (busy || !activeVideo) return;
  const projectId = activeProject.id;
  const videoId = activeVideo.id;
  const runId = current.id;
  const index = selected;
  const review = {
    kind:$("review-kind").value,
    camera:$("review-camera").value.trim(),
    note:$("review-note").value.trim(),
    updated:Date.now(),
  };
  setBusy(true);
  $("review-save").disabled = true;
  try {
    const project = await updateProject(projectId,item => {
      item.videos.find(video => video.id===videoId).runs.find(run => run.id===runId).shots[index].review = review;
    });
    projects = projects.map(item => item.id===projectId ? project : item);
    activeProject = project;
    activeVideo = project.videos.find(video => video.id===videoId);
    current.shots = activeVideo.runs.find(run => run.id===runId).shots;
    renderRemake(current);updateReviewPresentation(current);
    if (selected===index) $("review-status").textContent = "검토를 저장했습니다.";
    selectShot(selected,false);
    if(selected===index)$("review-status").textContent="검토를 저장했습니다.";
  } catch (error) {
    if (selected===index) $("review-status").textContent = "검토 저장 실패 · " + error.message;
  } finally {
    $("review-save").disabled = false;
    setBusy(false);
  }
};

document.querySelectorAll("[data-tab]").forEach(button => {
  button.onclick = () => {
    if(button.getAttribute?.("aria-pressed")!=="true")pausePageMedia();
    document.querySelectorAll("[data-tab]").forEach(tab => {
      $(tab.dataset.tab).hidden = tab!==button;
      tab.setAttribute("aria-pressed",String(tab===button));
    });
    if(button.dataset.tab==='original-result')void loadOriginalReport(current);
  };
});
$("video-select").onchange = () => selectVideo(activeProject.videos.find(video => video.id===$("video-select").value));
$("history").onchange = () => selectVideo(activeVideo,$("history").value);

function projectDialog(rename) {
  editing = rename;
  $("project-dialog-title").textContent = rename ? "프로젝트 이름 변경" : "새 프로젝트";
  $("project-name").value = rename ? activeProject.name : "";
  $("project-dialog").showModal();
}
$("new").onclick = () => projectDialog(false);
$("rename").onclick = () => projectDialog(true);
$("project-cancel").onclick = () => $("project-dialog").close();
$("project-form").onsubmit = async event => {
  event.preventDefault();
  const name = $("project-name").value.trim();
  if (!name) { $("project-name").value = ""; $("project-name").reportValidity(); return; }
  $("project-dialog").close();
  setBusy(true);
  try {
    if (editing) {
      const project = await updateProject(activeProject.id, item => { item.name = name; });
      showSaved(project,activeVideo?.id,current.id);
    } else {
      const project = {id:crypto.randomUUID(),name,created:Date.now(),videos:[]};
      await storage("readwrite",store => store.add(project));
      showSaved(project);
    }
  } catch (error) { $("status").textContent = `저장 실패 · ${error.message}`; }
  finally { setBusy(false); }
};

function analysisDialog(repeat) {
  repeatVideo = repeat;
  $("source").closest("label").hidden = repeat;
  $("run").disabled = !repeat;
  $("picker-source-state").textContent=repeat?"":"파일을 선택하면 영상이 프로젝트에 저장됩니다.";
  if (repeat) $("fps").value = current.fps;
  const isRange = repeat && current.scope === "range";
  $("scope").value = isRange ? "range" : "all";
  $("range-fields").hidden = !isRange;
  $("range-start").value = isRange ? current.start : 0;
  $("range-end").value = isRange ? current.end : "";
  $("native-mode").value="force";
  if(repeat&&current.native?.completeness?.unreviewed>0)$("native-mode").value="resume";
  updateNativeMode();
  $("picker").querySelector("h2").textContent="영상 분석";
  $("picker").showModal();
  updateEngineFields();
}
function updateNativeMode(){
  const mode=$("native-mode").value;
  $("review-mode-note").textContent={
    auto:"같은 영상·설정의 저장된 결과만 엽니다. 일치 기록이 없어도 AI 분석을 시작하지 않습니다.",
    resume:"영상과 측정 설정이 같은 중단 작업을 찾아 새 기록으로 이어갑니다.",
    force:"선택한 설정으로 처음부터 측정합니다. 기존 결과는 보존됩니다.",
  }[mode];
  $("run").textContent={auto:"저장된 결과 열기",resume:"중단 작업 재개",force:"새로 전체 분석"}[mode];
}
$("native-mode").onchange=updateNativeMode;
function updateEngineFields(){
  const native=$("analysis-engine").value==="native";
  $("native-options").hidden=!native;
  $("fps").closest("label").hidden=native;
  $("scope").disabled=native;
  if(native){$("scope").value="all";$("range-fields").hidden=true;}
}
$("analysis-engine").onchange=updateEngineFields;
$("add-video").onclick = () => analysisDialog(false);
$("source").onchange = async () => {
  const file=$("source").files[0],projectId=activeProject?.id;
  $("source").value="";
  if(!file||!projectId||busy)return;
  if(!file.size){$("picker-source-state").textContent="비어 있는 파일입니다. 다른 영상을 선택하세요.";return;}
  const video={id:crypto.randomUUID(),name:file.name,file,runs:[]};
  setBusy(true);
  $("run").disabled=true;
  $("picker-source-state").textContent="영상을 프로젝트에 저장하는 중";
  try{
    const project=await updateProject(projectId,item=>item.videos.unshift(video));
    showSaved(project,video.id);
    repeatVideo=true;
    $("source").closest("label").hidden=true;
    $("picker-source-state").textContent="영상을 저장했습니다. 분석을 시작하거나 이 창을 닫을 수 있습니다.";
    $("status").textContent="영상을 프로젝트에 저장했습니다.";
    $("run").disabled=false;
  }catch(error){
    const message=error.name==="QuotaExceededError"?"브라우저 저장 공간이 부족합니다.":"영상 저장 실패 · "+error.message;
    $("picker-source-state").textContent=message;
    $("status").textContent=message;
  }finally{setBusy(false);}
};
$("rerun").onclick = () => analysisDialog(true);
$("cancel").onclick = () => $("picker").close();
$("scope").onchange = () => { $("range-fields").hidden = $("scope").value !== "range"; };
$("stop-analysis").onclick = () => {
  analysisController?.abort();
  $("stop-analysis").disabled = true;
  $("status").textContent="중단 요청 중";
};

function openBridgePanel(){ $('bridge-dialog').hidden=false;$('bridge-dialog').scrollIntoView({block:'nearest'}); }
function closeBridgePanel(){ $('bridge-dialog').hidden=true;stopSetupPolling(); }
Object.defineProperty($('bridge-dialog'),'open',{get:()=>!$('bridge-dialog').hidden});
$("bridge-connect").onclick=async()=>{
  $('bridge-provider').value=$('native-provider').value;
  try{if(displayEnvironment(await connectBridge()))openBridgePanel();else closeBridgePanel();}
  catch(error){displayBridgeError(error);openBridgePanel();}
};
$('bridge-provider').onchange=()=>{$('native-provider').value=$('bridge-provider').value;};
$('native-provider').addEventListener('change',()=>{$('bridge-provider').value=$('native-provider').value;});
let setupPolling;
function stopSetupPolling(){clearInterval(setupPolling);setupPolling=undefined;}
wirePcSetup({button:$('bridge-download'),status:$('bridge-setup-detail'),origin:()=>location.origin,provider:()=>$('bridge-provider').value,tryConnect:connectBridge,onConnected:status=>{displayEnvironment(status);closeBridgePanel();},
  save:(cmd,name)=>{const url=URL.createObjectURL(new Blob([cmd],{type:'application/octet-stream'}));const anchor=document.createElement('a');anchor.href=url;anchor.download=name;document.body.append(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);},
  onDownloaded:()=>{stopSetupPolling();const deadline=Date.now()+30*60*1000;let checking=false;
    setupPolling=setInterval(async()=>{if(Date.now()>deadline){stopSetupPolling();return;}if(checking)return;checking=true;
      try{
        if(displayEnvironment(await connectBridge())){$('bridge-setup-detail').textContent='이전 버전 PC 도구가 아직 연결되어 있습니다. 받은 CMD를 실행하면 새 버전으로 바뀌며, 진행 중인 작업이 있으면 끝난 뒤 다시 실행하세요.';return;}
        $('bridge-setup-detail').textContent='실제 PC 연결이 확인되었습니다. 로그인 상태를 확인한 뒤 영상 분석을 직접 시작하세요.';stopSetupPolling();if(pendingNative)$('bridge-check').click();else closeBridgePanel();}catch{/* Waiting is not installation progress. Retry stays visible. */}finally{checking=false;}
    },4000);
  }
});
$('bridge-dialog').addEventListener('close',stopSetupPolling);
$("bridge-close").onclick=()=>{pendingNative=null;closeBridgePanel();};
$("bridge-dialog").addEventListener('cancel',()=>{pendingNative=null;});
let syncingHistory=false;
async function syncNativeHistory(){
  if(syncingHistory||busy)return;
  syncingHistory=true;
  $("bridge-sync").disabled=true;
  let added=0;
  try{
    const sizes=projects.flatMap(project=>(project.videos??[]).map(video=>video.file?.size));
    const {jobs}=await nativeHistory(undefined,sizes);
    for(const project of [...projects])for(const video of project.videos??[]){
      const candidates=jobs.filter(job=>job.hasResult!==false&&job.state!=='running'&&job.state!=='cancelling'&&
        job.source.size===video.file?.size&&!video.runs.some(run=>run.native?.jobId===job.id&&!run.native.detached));
      if(!candidates.length)continue;
      const fingerprint=await videoFingerprint(video.file);
      for(const job of candidates.filter(job=>job.source.fingerprint===fingerprint)){
        const run=nativeRun(await nativeResult(job.id),job.id,job.provider,job.model);
        if(job.source.range)run.scope="range";
        if(!projects.some(item=>item.id===project.id))continue;
        let inserted=false;
        const updated=await updateProject(project.id,saved=>{
          const target=saved.videos.find(item=>item.id===video.id);
          if(target&&!target.runs.some(item=>item.native?.jobId===job.id&&!item.native.detached)){target.runs.unshift(run);inserted=true;}
        });
        projects=projects.map(item=>item.id===updated.id?updated:item);
        if(inserted)added++;
        if(activeProject?.id!==updated.id)continue;
        activeProject=updated;
        if(activeVideo?.id!==video.id)continue;
        activeVideo=updated.videos.find(item=>item.id===video.id);
        if(!current.id){selectVideo(activeVideo);continue;}
        replaceNodes($("history"),activeVideo.runs.map(item=>new Option(
          `${new Date(item.created).toLocaleString("ko-KR")} · ${item.scope==="range"?range(item):"전체"} · ${item.fps}회/초 · ${item.shots.length}컷`,item.id)));
        $("history").value=current.id;
      }
    }
    const message=added?`로컬 분석 ${added}건을 프로젝트에 추가했습니다.`:"새로 가져올 같은 영상의 로컬 분석이 없습니다.";
    $("bridge-detail").textContent=message;
    if($("bridge-dialog").open)$("status").textContent=message;
  }catch(error){$("bridge-detail").textContent="로컬 결과 가져오기 · "+error.message;}
  finally{syncingHistory=false;$("bridge-sync").disabled=false;}
}
$("bridge-sync").onclick=syncNativeHistory;
let connectorOutdated=false;
const connectedText=()=>connectorOutdated?'연결됨 · 업데이트 있음':'연결됨';
// Returns true when the connected PC tool is older than this page.
function displayEnvironment(status){
  connectorOutdated=!connectorCurrent(status.connectorVersion);
  connectorState={current:!connectorOutdated,providers:{codex:!!status.codex?.loggedIn,claude:!!status.claude.loggedIn}};
  studio?.view.refresh();
  const python=status.python ? `Python ${status.python.version}` : "Python 3.12 이상 설치 필요";
  const ffmpeg=status.ffmpeg?"FFmpeg 확인":"FFmpeg 설치 필요";
  const engine=status.reaVideo?"rea-video 확인":"rea-video 설치 필요";
  const claude=status.claude.loggedIn?"Claude 구독 로그인 확인":"Claude 로그인 필요";
  const codex=status.codex?.loggedIn ? `Codex 구독 · ${status.codex.model}` :
    status.codexInstalled?"Codex 로그인 확인 필요":"Codex 설치 필요";
  const asr=status.asr?.packageAvailable?(status.asr.modelsCached?'ASR 의존성·모델 확인':'ASR 모델 다운로드 필요'):'ASR 선택 구성요소 확인 필요';
  const chosen=$('native-provider').value==='claude'?claude:codex;
  const update=connectorOutdated?[`PC 도구 업데이트 필요 (${status.connectorVersion??'이전 버전'} → ${setupVersion})`]:[];
  const text=[...update,python,ffmpeg,engine,asr,chosen].join(' · ');
  $("bridge-state").textContent=connectedText();$("bridge-connect").classList.add("connected");$("bridge-detail").textContent=text;
  return connectorOutdated;
}
function displayBridgeError(error){
  const mismatch=error?.code==="BRIDGE_VERSION_MISMATCH";
  $("bridge-state").textContent=mismatch?"브릿지 업데이트 필요":"연결안됨";
  $("bridge-connect").classList.remove("connected");
  $("bridge-detail").textContent=mismatch?error.message:"로컬 브릿지를 찾지 못했습니다. 브릿지를 실행한 뒤 다시 시도하세요. 설치 방법은 사용안내에서 확인할 수 있습니다.";
}
$("bridge-check").onclick=async()=>{
  $("bridge-check").disabled=true;
  $("bridge-detail").textContent="PC 설치와 로그인 상태를 확인하는 중";
  try{displayEnvironment(await connectBridge());
    if(pendingNative)closeBridgePanel();
    if(pendingNative){const job=pendingNative;pendingNative=null;await runNative(...job);}
  }
  catch(error){displayBridgeError(error);}
  finally{$("bridge-check").disabled=false;}
};
void bridgeStatus().then(displayEnvironment).catch(displayBridgeError);
monitorBridgeHealth({probe:async()=>{await bridgeHealth();return {activity:(await nativeActivity()).jobs};},onState:state=>{
  if(state.connected){if(!pendingNative&&!setupPolling&&!connectorOutdated)closeBridgePanel();$('bridge-state').textContent=connectedText();$('bridge-connect').classList.add('connected');
    const jobs=state.activity??[];$('active-job-notice').hidden=!jobs.length;
    const names={action:'로컬 재제작',prompt:'프롬프트 작성',plan:'리메이크 계획',localization:'한국어 표시',analysis:'영상 분석',resume:'분석 재개',review:'AI 검토'};
    $('active-job-notice').textContent=jobs.map(job=>`${names[job.kind]??'영상 분석'} 진행 중 · ${job.sourceName??''} · ${job.phase??''}`).join(' / ');
  }else{displayBridgeError(state.error);if(!$('active-job-notice').hidden)$('active-job-notice').textContent='실행 상태를 확인할 수 없습니다. 로컬 연결을 확인하세요.';}
}});
$("native-report").onclick=async()=>{
  try{await openNativeReport(current.native.jobId);}
  catch(error){$("status").textContent="보고서 열기 실패 · "+error.message;}
};
let pendingNative=null;
$("native-analyze").onclick=()=>{
  if(busy||!activeVideo)return;
  $("analysis-engine").value="native";
  analysisDialog(true);
};
async function runNative(file,videoId,projectId,{provider,ocrLang,stems,mode,selectedJobId}){
  if(busy)return;
  const controller=analysisController=new AbortController();
  const signal=controller.signal;
  const partialId=crypto.randomUUID();let partialSaved=false;
  setBusy(true);$("analysis-progress").hidden=false;$("progress").removeAttribute("value");$("stop-analysis").disabled=false;
  $("status").textContent="저장된 분석 기록을 확인하는 중";
  try{
    let jobs;
    try{({jobs}=await nativeHistory(signal,[file.size]));}
    catch(error){
      signal.throwIfAborted();
      if(!(error instanceof TypeError))throw error;
      pendingNative=[file,videoId,projectId,{provider,ocrLang,stems,mode,selectedJobId}];
      $('bridge-provider').value=provider;
      $("bridge-detail").textContent="로컬 브릿지를 실행하면 선택한 영상의 작업을 시작할 수 있습니다.";
      openBridgePanel();
      return;
    }
    $("status").textContent="영상 전체의 식별값을 확인하는 중";
    const fingerprint=await videoFingerprint(file,signal);
    signal.throwIfAborted();
    const sameVideo=jobs.filter(job=>!job.source.range&&job.source.size===file.size&&job.source.fingerprint===fingerprint);
    const matches=sameVideo.filter(job=>job.stems===stems&&(job.ocrLang||"ko")===ocrLang);
    const prefer=candidates=>candidates.find(job=>job.id===selectedJobId)??candidates[0];
    const completed=prefer(matches.filter(job=>job.state==="done"&&job.hasResult!==false));
    if(mode==="auto"&&!completed)throw Error("같은 영상·설정의 저장된 결과가 없습니다. 새 분석을 원하면 새로 전체 분석을 선택하세요.");
    const interrupted=prefer(matches.filter(job=>job.canResume));
    const legacy=jobs.some(job=>!job.source.range&&job.source.name===file.name&&job.source.size===file.size&&!isFullVideoFingerprint(job.source.fingerprint));
    if((mode==="auto"&&!completed&&!interrupted||mode==="resume"&&!interrupted)&&legacy)
      throw Error("이전 분석 기록의 영상 전체 식별값을 확인할 수 없습니다. 전체 다시 분석을 선택하세요.");
    if(mode==="resume"&&!interrupted)throw Error(prefer(matches.filter(job=>job.resumeUnavailable))?.resumeUnavailable||
      "선택한 OCR·오디오 분리 설정과 일치하는 재개 가능 작업이 없습니다.");
    if(mode==="auto"&&!completed&&interrupted)throw Error("이어갈 수 있는 작업이 있습니다. 중단된 작업 재개 또는 전체 다시 분석을 선택하세요.");
    if(mode==="auto"&&!completed&&sameVideo.some(job=>job.state==="done"||job.canResume))
      throw Error("저장된 기록과 OCR 또는 오디오 분리 설정이 다릅니다. 전체 다시 분석을 선택하세요.");
    const started=Date.now();
    let lastRevision=-1;
    const progress=async status=>{
      const seconds=Math.floor((Date.now()-started)/1000);
      if(status.hasResult&&status.state==="running"&&status.resultRevision!==lastRevision){
        const data=await nativeResult(status.jobId);
        const partial=nativeRun(data,status.jobId,status.provider??provider,status.model);partial.id=partialId;
        partial.native.reviewState="running";partial.native.reviewedShots=status.reviewedShots??0;
        const updated=await updateProject(projectId,item=>{
          const video=item.videos.find(row=>row.id===videoId);
          if(!video)return;
          const index=video.runs.findIndex(row=>row.id===partialId);
          if(index<0)video.runs.unshift(partial);else video.runs[index]=partial;
        });
        partialSaved=true;lastRevision=status.resultRevision;showSaved(updated,videoId,partialId);
      }
      const step=analysisProgress(status);
      $("status").textContent=step+(status.model?` · ${status.model}`:"")+` · 경과 ${Math.floor(seconds/60)}분 ${seconds%60}초`;
    };
    let result;
    if(mode==="auto"&&completed){
      result={jobId:completed.id,provider:completed.provider,model:completed.model,reused:true,breakdown:await nativeResult(completed.id)};
    }else if(mode==="resume"){
      result=await nativeResume(interrupted.id,provider,signal,progress,ocrLang,stems);
    }else{
      result=await nativeAnalysis(file,provider,stems,signal,progress,ocrLang,{mode,fingerprint});
    }
    signal.throwIfAborted();
    const run=nativeRun(result.breakdown,result.jobId,result.provider??provider,result.model);
    if(partialSaved)run.id=partialId;
    let shownRunId=run.id;
    const project=await updateProject(projectId,item=>{
      const video=item.videos.find(video=>video.id===videoId);
      if(video){
        const existing=video.runs.find(row=>row.native?.jobId===result.jobId&&!row.native.detached&&row.id!==partialId);
        if(result.reused&&existing){shownRunId=existing.id;return;}
        const index=video.runs.findIndex(row=>row.id===run.id);
        if(index<0)video.runs.unshift(run);else video.runs[index]=run;
      }
      else item.videos.unshift({id:videoId,name:file.name,file,runs:[run]});
    });
    showSaved(project,videoId,shownRunId);
    const coverage=run.native.coverage;
    $("status").textContent=(result.reused?"저장된 분석 결과를 열었습니다":completenessText(run.native.completeness))+
      ` · 작업 ${result.jobId} · ${run.shots.length}컷`+(coverage?` · AI 검토 반영 ${coverage.reviewed}/${coverage.total}컷`:"");
  }catch(error){
    if(partialSaved){
      const saved=await updateProject(projectId,item=>{
        const run=item.videos.find(row=>row.id===videoId)?.runs.find(row=>row.id===partialId);
        if(run)run.native.reviewState="interrupted";
      });showSaved(saved,videoId,partialId);
    }
    $("status").textContent=signal.aborted?"로컬 분석 중단 요청을 보냈습니다. 반영된 결과는 보존됩니다.":"로컬 분석 실패 · "+error.message;
  }
  finally{analysisController=null;$("analysis-progress").hidden=true;setBusy(false);}
}
async function enrichCuts(field, measure, running, finished) {
  if (busy || !activeVideo) return;
  const {id:projectId}=activeProject, {id:videoId,file}=activeVideo, {id:runId,shots}=current;
  const controller=analysisController=new AbortController();
  setBusy(true);
  $("analysis-progress").hidden=false;
  $("stop-analysis").disabled=false;
  $("progress").removeAttribute("value");
  $("status").textContent=running;
  try {
    const results=await measure(file,shots,(n,total)=>{
      $("progress").max=total;
      $("progress").value=n;
      $("status").textContent=`${running} · ${n} / ${total}컷`;
    },controller.signal);
    controller.signal.throwIfAborted();
    $("stop-analysis").disabled=true;
    const project=await updateProject(projectId,item=>{
      const run=item.videos.find(video=>video.id===videoId).runs.find(run=>run.id===runId);
      run.shots.forEach((shot,index)=>{shot[field]=results[index];});
    });
    showSaved(project,videoId,runId);
    $("status").textContent=finished(results);
  } catch(error) {
    $("status").textContent=controller.signal.aborted ? "추가 분석을 중단했습니다." : `추가 분석 실패 · ${error.message}`;
  } finally {
    analysisController=null;
    $("analysis-progress").hidden=true;
    setBusy(false);
  }
}
$("estimate").onclick=()=>enrichCuts("graphics",estimateProduction,"그래픽 단서 측정 중",results=>{
  const count=results.filter(x=>x.kind).length;
  return `그래픽 후보 ${count}컷 · 관찰 근거 ${results.length}컷 저장 · AI 판정은 유지됩니다.`;
});
$("measure-audio").onclick=()=>enrichCuts("audio",measureAudio,"오디오 레벨 측정 중",results=>
  results[0]?.status==="no-track" ? "오디오 트랙이 없습니다." : `오디오 레벨을 ${results.filter(x=>x.status==="measured").length}컷에 저장했습니다.`);
$("observe-motion").onclick=()=>enrichCuts("temporal",measureTemporalCuts,"연속 프레임 측정 중",results=>
  `연속 프레임 관찰 근거를 ${results.filter(x=>x.compared).length}컷에 저장했습니다.`);
function transitionEvidence(edge) {
  const type = {jump:"점프컷 후보",dissolve:"디졸브 후보",wipe:"와이프 후보"}[edge.kind];
  if (type) return `${type} · 검토 필요. 앞뒤 프레임을 비교해 실제 전환인지 확인하세요.`;
  return `경계 점수 ${edge.score.toFixed(2)} · 밝기가 변한 영역 ${Math.round(edge.changed*100)}%.`;
}
$("run").onclick = async () => {
  const file = repeatVideo ? activeVideo.file : $("source").files[0];
  if(!file) { $("source").reportValidity(); return; }
  const projectId = activeProject.id;
  const videoId = repeatVideo ? activeVideo.id : crypto.randomUUID();
  if($("analysis-engine").value==="native"){
    if($("scope").value==="range"){
      $("status").textContent="원본 엔진은 현재 전체 영상 분석을 지원합니다. 구간 컷 검출은 브라우저 엔진을 선택하세요.";
      return;
    }
    $("picker").close();$("source").value="";
    await runNative(file,videoId,projectId,{
      provider:$("native-provider").value,ocrLang:$("ocr-language").value,
      stems:$("native-stems").checked,mode:$("native-mode").value,
      selectedJobId:repeatVideo?current?.native?.jobId:undefined,
    });
    return;
  }
  const fps = Number($("fps").value);
  const scope = $("scope").value;
  const start = scope==="range" ? $("range-start").valueAsNumber : 0;
  const end = scope==="range" ? $("range-end").valueAsNumber : undefined;
  if (scope==="range" && (!Number.isFinite(start) || !Number.isFinite(end) || start<0 || end-start<=.5/fps)) {
    $("range-end").setCustomValidity("끝 시각은 시작 시각보다 커야 합니다.");
    $("range-end").reportValidity();
    $("range-end").setCustomValidity("");
    return;
  }
  $("picker").close();
  $("source").value = "";
  setBusy(true);
  const controller = analysisController = new AbortController();
  $("analysis-progress").hidden = false;
  $("stop-analysis").disabled = false;
  $("progress").removeAttribute("value");
  $("status").textContent = "영상 프레임을 읽는 중입니다.";
  try {
    const result = await analyze(file,fps,(count,total,mode) => {
      $("progress").max = total;
      $("progress").value = count;
      $("status").textContent = `${mode==="sequential" ? "순차" : "호환 모드"} 분석 중 · ${Math.min(100,Math.round(100*count/total))}%`;
    },{start,end,signal:controller.signal});
    controller.signal.throwIfAborted();
    $("stop-analysis").disabled = true;
    $("status").textContent = "분석 결과를 프로젝트에 저장하는 중";
    const edges = [{time:result.start},...result.cuts,{time:result.end}];
    const shots = edges.slice(0,-1).map((edge,index) => ({
      start:edge.time,end:edges[index+1].time,label:"제작 방식 미판정",
      evidence:index ? transitionEvidence(edge) : "분석 구간의 시작 프레임입니다.",
      route:"이 구간의 길이와 컷 위치를 재현에 참고하세요. 제작 방식은 화면 검토 후 결정합니다.",
    }));
    const run = {id:crypto.randomUUID(),created:Date.now(),fps,shots,duration:result.duration,start:result.start,end:result.end,scope};
    const project = await updateProject(projectId,item => {
      const video = item.videos.find(entry => entry.id === videoId);
      if (video) video.runs.unshift(run);
      else item.videos.unshift({id:videoId,name:file.name,file,runs:[run]});
    });
    showSaved(project,videoId,run.id);
    $("status").textContent = `${shots.length}개 컷 검출 완료 · 프로젝트에 저장됨`;
  } catch(error) {
    $("status").textContent = controller.signal.aborted ? "분석을 중단했습니다." :
      error.name==="QuotaExceededError" ? "분석은 끝났지만 브라우저 저장 공간이 부족합니다." : `분석 또는 저장 실패 · ${error.message}`;
  } finally {
    analysisController = null;
    $("analysis-progress").hidden = true;
    setBusy(false);
  }
};

function download(data,type,name) {
  const url = URL.createObjectURL(new Blob([data],{type}));
  const link = element("a","");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url),1000);
}

for(const [id,type,convert] of [['srt','application/x-subrip;charset=utf-8',run=>toSrt(runSubtitles(run))],['ass','text/plain;charset=utf-8',run=>toAss(runSubtitles(run),run.subtitleStyle)]]){
  $(id).onclick=async()=>{const run=current;$(id).disabled=true;
    try{const reviewed=hasUserReview(run)?await captureReview(run):null;download(convert(reviewed??run),type,reviewed?'subtitles-review-'+reviewed.reviewRevision.slice(7,19)+'.'+id:'subtitles.'+id);}
    catch(error){if(current.id===run.id)$('status').textContent='자막 다운로드 실패 · '+error.message;}
    finally{$(id).disabled=false;}
  };
}

$("video-package").onclick = async () => {
  const run=current;
  if(!run.shots.length)return;
  const duration=$("video").duration;
  $("video-package").disabled=true;
  try {
    let blob;
    const reviewed=hasUserReview(run)?await captureReview(run):null;
    if(!reviewed&&run.native?.jobId&&!run.native.detached)blob=await nativePackage(run.native.jobId).catch(()=>undefined);
    const fallback=!blob;
    blob??=packageVideo({...reviewed??run,sourceDuration:reviewed?.sourceDuration??(Number.isFinite(duration)?duration:run.sourceDuration),exportNotice:reviewed?.exportNotice??(run.native?localExportNotice:undefined)},{reviewSnapshot:reviewed});
    download(blob,"application/zip",reviewed?"VIDEO-review-"+reviewed.reviewRevision.slice(7,19)+".zip":fallback&&run.native?"VIDEO-md-local.zip":"VIDEO-md.zip");
    if(current.id===run.id)$("status").textContent=reviewed?"검토본 패키지 다운로드를 시작했습니다. 원본 자산은 원본 패키지에서 받을 수 있습니다." :fallback&&run.native?"로컬 분석 패키지 다운로드를 시작했습니다. "+localExportNotice:"분석 패키지 다운로드를 시작했습니다.";
  }
  catch(error) {if(current.id===run.id)$("status").textContent=error.message;}
  finally{$("video-package").disabled=false;}
};

$("backup").onclick = () => {
  try {
    download(backup(activeProject),"application/octet-stream",`${activeProject.name.replace(/[<>:"/\\|?*]/g,"_")}.reaproject`);
  } catch(error) { $("status").textContent="백업 실패 · "+error.message; }
};
$("restore").onclick = () => $("backup-file").click();
$("backup-file").onchange = async () => {
  const file = $("backup-file").files[0];
  $("backup-file").value = "";
  if (!file||busy) return;
  setBusy(true);
  try {
    const project = await restore(file);
    await storage("readwrite",store => store.add(project));
    showSaved(project);
    $("status").textContent = "프로젝트를 복원했습니다.";
  } catch (error) { $("status").textContent = `복원 실패 · ${error.message}`; }
  finally { setBusy(false); }
};

function reviewText(review) {
  return [`사용자 판정 ${review.kind || "미판정"}`,review.camera && `카메라 ${review.camera}`,review.note].filter(Boolean).join(" · ");
}

function localHtml(run) {
  const report = document.implementation.createHTMLDocument(run.name);
  const charset = report.createElement("meta");
  charset.setAttribute("charset","utf-8");
  const csp=report.createElement("meta");
  csp.httpEquiv="Content-Security-Policy";
  csp.content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'";
  report.head.prepend(charset,csp);
  report.documentElement.lang="ko";
  report.body.append(element("h1",run.name),element("p",`${run.duration.toFixed(2)}초 · ${run.shots.length}개 컷`));
  if(run.reviewRevision)report.body.append(element("p",run.exportNotice));
  if(run.native)report.body.append(element("p",localExportNotice),...nativeSummaryDetails(run.native),
    element("p",run.native.summary?.verdict??""));
  run.shots.forEach((shot,index) => report.body.append(
    element("h2",`컷 ${index+1} · ${range(shot)} · ${shot.label}`),
    element("p",shot.evidence),element("p",guide(shot)),
    ...(shot.automatic ? [element("p",`자동 추정 · ${shot.automatic.kind || "판정 보류"}`),...(shot.automatic.evidence??[]).map(line=>element("p",line))] : []),
    ...(shot.audio ? [element("p",audioText(shot.audio))] : []),
    ...(shot.temporal ? temporalLines(shot.temporal).map(line=>element("p",line)) : []),
    ...(shot.subtitles??[]).map(cue=>element("p",`자막 ${range(cue)} · ${cue.text}`)),
    ...(shot.review ? [element("p",reviewText(shot.review))] : [])));
  return styleReportHtml("<!doctype html>"+report.documentElement.outerHTML);
}

function localMarkdown(run) {
  const contents = [`# ${markdownText(run.name)}`,"",run.exportNotice??(run.native?localExportNotice:"Cutnote 웹 미리보기 · 컷 분석 요약"),""];
  if(run.native)contents.push(...[run.native.summary?.verdict,run.native.story?.summary].filter(Boolean).map(markdownText),"");
  contents.push(...run.shots.map((shot,index) =>
    `- 컷 ${index+1} (${range(shot)}) · ${[shot.label,shot.evidence,guide(shot)].map(markdownText).join(" · ")}`));
  run.shots.forEach((shot,index) => { if (shot.review) contents.push("", "## 컷 " + (index+1) + " 검토", markdownText(reviewText(shot.review))); });
  run.shots.forEach((shot,index) => {
    if (shot.temporal) contents.push("", "## 컷 " + (index+1) + " 연속 프레임 관찰", ...temporalLines(shot.temporal).map(line=>"- "+markdownText(line)));
    if (shot.subtitles?.length) contents.push("", "## 컷 " + (index+1) + " 자막",
      ...shot.subtitles.map(cue=>`- ${range(cue)} · ${markdownText(cue.text)}`));
  });
  return contents.join("\n")+"\n";
}

function reportDownload(id,type,filename,localName,original,local) {
  $(id).onclick=async()=>{
    const run=current;
    if(!run.shots.length)return;
    $(id).disabled=true;
    $("status").textContent="보고서 파일을 준비하는 중";
    try{
      const reviewed=hasUserReview(run)?await captureReview(run):null;
      const result=!reviewed&&run.native?.jobId&&!run.native.detached?await original(run.native.jobId).catch(()=>null):null;
      download(result?.data??local(reviewed??run),type,reviewed?filename.replace(/(\.[^.]+)$/,'-review-'+reviewed.reviewRevision.slice(7,19)+'$1'):!result&&run.native?localName:filename);
      if(current.id!==run.id)return;
      $("status").textContent=reviewed?"사용자 수정 사항을 포함한 검토본 다운로드를 시작했습니다.":!result&&run.native?"로컬 보고서 다운로드를 시작했습니다. "+localExportNotice:
        result?.missingAssets?"HTML 다운로드를 시작했습니다. 보고서에 빠진 자산이 표시됩니다.":"보고서 다운로드를 시작했습니다.";
    }catch(error){if(current.id===run.id)$("status").textContent="보고서 다운로드 실패 · "+error.message;}
    finally{$(id).disabled=false;}
  };
}
reportDownload("html","text/html;charset=utf-8","report.html","report-local.html",nativeHtml,localHtml);
reportDownload("md","text/markdown;charset=utf-8","VIDEO.md","VIDEO-local.md",async id=>({data:await nativeFile(id,"VIDEO.md")}),localMarkdown);

for(const [id,filename,load] of [['html-original','report-original.html',async job=>(await nativeHtml(job)).data],['md-original','VIDEO-original.md',job=>nativeFile(job,'VIDEO.md')],['package-original','analysis-original.zip',nativePackage]]){
  $(id).onclick=async()=>{const run=current;if(!run.native?.jobId||run.native.detached)return;$(id).disabled=true;
    try{const data=await load(run.native.jobId);download(data,id==='package-original'?'application/zip':id==='html-original'?'text/html;charset=utf-8':'text/markdown;charset=utf-8',filename);}
    catch(error){if(current.id===run.id)$('status').textContent='원본 다운로드 실패 · '+error.message;}
    finally{$(id).disabled=false;}
  };
}

openProject(null);
storage("readonly",store => store.getAll()).then(items => {
  projects = [...projects,...items.filter(item => !projects.some(project => project.id===item.id)).map(normalize)].sort((a,b)=>b.created-a.created);
  renderProjects();
}).catch(error => {
  $("status").textContent = "저장된 프로젝트를 읽지 못했습니다. 프로젝트가 삭제된 것은 아닐 수 있으니 브라우저 데이터를 지우지 말고 페이지를 새로고침하세요 · " + (error?.message ?? "브라우저 저장소 오류");
});

// A direct #guide visit and browser Back/Forward use the same in-page view.
guideNavigation.restore();
