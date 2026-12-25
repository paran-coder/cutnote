import {cancelNativeJob,nativePlan,nativePlanFileUrl,nativePlanHistory,nativePlanResult,nativeVideoModels} from './2026-11-19-native-bridge.mjs?v=0.6.3';

const scopes={ai:'AI 제작 컷만',all:'전체 재제작'};
const readiness={draft:'초안',review:'검토 필요',ready:'준비 완료'};
const strategy={remix:'원본 영상 참조',keyframes:'컷별 키프레임 참조',frames:'첫 프레임 / 처음과 끝 프레임',text:'텍스트 프롬프트'};
const executionStates={running:'실행 중',cancelling:'중단 대기',cancelled:'중단됨',interrupted:'중단됨',failed:'실패',error:'실패'};
const sessions=new Map();
const MiB=1024*1024;

function element(tag,text='',className=''){
  const node=document.createElement(tag);
  node.textContent=text;
  if(className)node.className=className;
  return node;
}

function button(text,handler){
  const node=element('button',text);
  node.type='button';
  node.onclick=handler;
  return node;
}

function label(text,control){
  const node=element('label',text);
  node.append(control);
  return node;
}

function details(text,...children){
  const node=element('details');
  node.append(element('summary',text),...children);
  return node;
}

function link(text,url){
  const a=element('a',text);
  a.href=url;
  a.target='_blank';
  a.rel='noopener noreferrer';
  return a;
}

function input(type,{maxLength,required=false}={}){
  const node=element('input');
  node.type=type;
  node.required=required;
  if(maxLength)node.maxLength=maxLength;
  return node;
}

function textarea(maxLength,value=''){
  const node=element('textarea');
  node.maxLength=maxLength;
  node.rows=4;
  node.value=value;
  return node;
}

function modelFacts(model,commit){
  const date=model.verified?.date||'기록 없음';
  const basis=model.verified?.basis||'근거 미기재';
  const info=element('div','', 'remake-model-facts');
  info.append(element('p',`능력 자료 확인 기록 · ${date} · ${basis} · ${model.local?'로컬 보충 자료':'원본 능력 지도'}`),
    element('p',`rea-video 원본 ${commit}`));
  if(model.sources.length){
    const list=element('ul');
    for(const url of model.sources){
      const item=element('li');
      item.append(link(new URL(url).hostname+' · '+new URL(url).pathname,url));
      list.append(item);
    }
    info.append(details('능력 자료 출처',list));
  }
  if(model.prompting){
    const raw=element('pre',JSON.stringify(model.prompting,null,2));
    info.append(details('모델 프롬프트 작성 규칙 원문',raw));
  }
  return info;
}

async function encodeImages(rows){
  const files=rows.map(row=>row.file.files[0]);
  if(files.some(file=>file?.size>3*MiB)||files.reduce((sum,file)=>sum+(file?.size??0),0)>8*MiB)
    throw Error('참조 이미지는 파일당 3 MiB, 전체 8 MiB까지 올릴 수 있습니다.');
  return Promise.all(rows.map(async({from,to},index)=>{
    const swap={from:from.value,to:to.value};
    const file=files[index];
    if(!file)return swap;
    const type=/\.jpe?g$/i.test(file.name)?'image/jpeg':/\.png$/i.test(file.name)?'image/png':'image/webp';
    const data=await new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(reader.result.split(',')[1]);
      reader.onerror=()=>reject(Error('참조 이미지를 읽을 수 없습니다.'));
      reader.readAsDataURL(file);
    });
    return {...swap,reference:{name:file.name,type,data}};
  }));
}

function settingsDialog(submit,disabled){
  const dialog=element('dialog','', 'remake-dialog');
  dialog.setAttribute('aria-label','리메이크 설정');
  const form=element('form'),heading=element('h2','리메이크 설정');
  const model=element('select');model.required=true;model.disabled=true;
  model.append(new Option('영상 모델 선택',''));
  const facts=element('div');
  const scope=element('select');
  for(const [value,text] of Object.entries(scopes))scope.append(new Option(text,value));
  const rows=element('div'),swaps=[];
  const add=button('교체 항목 추가',()=>{
    const row=element('fieldset','', 'remake-swap');
    row.append(element('legend','교체할 소재'));
    const from=input('text',{maxLength:500}),to=input('text',{required:true,maxLength:500}),file=input('file');
    file.accept='image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp';
    const pair={from,to,file};
    swaps.push(pair);
    row.append(label('기존 소재',from),label('교체할 소재',to),label('참조 이미지 (선택)',file),button('이 항목 삭제',()=>{
      swaps.splice(swaps.indexOf(pair),1);
      row.remove();
      add.disabled=false;
      add.focus();
    }));
    rows.append(row);
    add.disabled=swaps.length===20;
    from.focus();
  });
  const notes=textarea(8000);
  const url=input('url',{maxLength:2048}),date=input('date');
  const status=element('p','영상 모델을 읽는 중입니다.');status.setAttribute('role','status');
  const actions=element('div','', 'exports');
  const save=element('button','설정 저장 및 계획 생성','primary');save.type='submit';save.disabled=true;
  actions.append(button('닫기',()=>dialog.close()),save);
  form.append(heading,label('영상 모델',model),facts,label('재제작 범위',scope),rows,add,label('메모 (선택)',notes),
    details('공식자료 확인 기록 (선택)',label('공식자료 출처 URL',url),label('확인일',date)),
    element('p','기존 분석을 보존하고 복사본에서 로컬 rea-video plan을 실행합니다. 참조 이미지는 PC 브릿지로 전달됩니다.'),
    status,actions);
  dialog.append(form);
  form.onsubmit=async event=>{
    event.preventDefault();
    if(disabled()||!model.value)return;
    save.disabled=true;
    try{
      if(Boolean(url.value)!==Boolean(date.value))throw Error('공식자료 출처와 확인일을 함께 입력하세요.');
      const settings={model:model.value,generate:scope.value,notes:notes.value};
      if(url.value)settings.official={url:url.value,date:date.value};
      settings.swaps=await encodeImages(swaps);
      if(!dialog.open||!dialog.isConnected||disabled())return;
      dialog.close();
      void submit(settings);
    }catch(error){status.textContent=error.message;}
    finally{save.disabled=!model.value;}
  };
  let loading=false;
  async function load(){
    if(!model.disabled||loading)return;
    loading=true;
    try{
      const {models,originalCommit}=await nativeVideoModels();
      if(!dialog.open||!dialog.isConnected)return;
      for(const item of models){
        const option=new Option(item.name+(item.selectable?'':' · 지원 종료'),item.id);
        option.disabled=!item.selectable;
        model.append(option);
      }
      model.disabled=false;
      model.onchange=()=>{
        const selected=models.find(item=>item.id===model.value);
        facts.replaceChildren(...(selected?[modelFacts(selected,originalCommit)]:[]));
        save.disabled=!selected?.selectable;
      };
      status.textContent=models.some(item=>item.selectable)?'':'선택 가능한 영상 모델이 없습니다.';
    }catch(error){status.textContent='영상 모델을 읽지 못했습니다. '+error.message;}
    finally{loading=false;}
  }
  return {dialog,load};
}

function references(plan,unit){
  if(!unit.refs.length&&!unit.files.length)return element('p','이 단위에는 참조 파일이 없습니다.');
  const list=element('ul');
  for(const ref of unit.refs)list.append(element('li',ref.tag+' · '+(ref.what??'')));
  for(const file of unit.files){
    const item=element('li');
    item.append(link(file.split('/').at(-1),nativePlanFileUrl(plan.id,file)));
    list.append(item);
  }
  return details('참조 자료',list);
}

function planContent(plan,editPrompt){
  const {validation}=plan;
  const content=element('div','', 'remake-plan-content');
  const overview=element('div','', 'remake-plan-card');
  overview.append(element('h3',readiness[validation.state]),
    element('p',`${plan.model.name} · ${scopes[plan.generate]} · 최종 프롬프트 ${validation.ready}/${validation.total}개`),
    element('p',`원본 검사 · 오류 ${validation.errors}건 · 경고 ${validation.warnings}건`));
  if(!validation.total)overview.append(element('p','선택한 범위에 영상 모델로 생성할 단위가 없습니다.'));
  const types={shoot:'촬영',code:'코드 제작',local:'로컬 재구성',drive:'동작 참조',footage:'기존 영상',avatar:'아바타'};
  const routes=Object.entries(plan.routes).filter(([,count])=>count).map(([kind,count])=>types[kind]+' '+count+'건');
  if(routes.length)overview.append(element('p',routes.join(' · ')));
  const official=element('p','공식자료 사용자 확인 기록 · '+(plan.official?.date??'없음'));
  if(plan.official)official.append(' · ',link('확인한 자료',plan.official.url));
  overview.append(official,details('영상 모델 능력 자료',modelFacts(plan.model,plan.originalCommit)),
    link('계획 보고서 원문 열기',nativePlanFileUrl(plan.id,'report.html',{remake:true})));
  if(plan.swaps.length||plan.notes){
    const list=element('ul');
    for(const swap of plan.swaps){
      const item=element('li',(swap.from||'원본 소재')+' → '+swap.to);
      if(swap.reference)item.append(' · ',link(swap.reference.name,nativePlanFileUrl(plan.id,swap.reference.path)));
      list.append(item);
    }
    overview.append(details('교체 설정 및 메모',list,...(plan.notes?[element('p',plan.notes)]:[])));
  }
  content.append(overview);
  const checks=element('ul');
  for(const check of plan.checks)checks.append(element('li',`${check.level==='error'?'오류':'경고'}${check.unit?' · '+check.unit:''} · ${check.msg}`));
  const findings=element('section','', 'remake-plan-card');
  findings.append(element('h3','계획 확인사항'),plan.checks.length?checks:element('p','원본 검사에서 오류와 경고가 발견되지 않았습니다.'));
  content.append(findings);
  if(!plan.units.length)return content;
  const units=element('div','', 'remake-plan-units');
  for(const unit of plan.units){
    const card=element('section','', 'remake-plan-card');
    card.append(element('h4',`${unit.id} · ${strategy[unit.strategy]??'생성 단위'}`),
      element('p',`컷 ${unit.shots.join(', ')} · ${unit.start}–${unit.end}초 · 예정 생성 ${unit.calls}회`),
      references(plan,unit),details('원본 초안 프롬프트',element('pre',unit.draft)),
      element('h5','최종 프롬프트'),unit.finalPrompt?element('pre',unit.finalPrompt):element('p','아직 반영된 프롬프트가 없습니다.'),
      ...(editPrompt?[button('작업실에서 편집',()=>editPrompt(unit.id))]:[]));
    units.append(card);
  }
  content.append(element('h3','생성 단위'),units);
  return content;
}

export function remakeSettings(sourceId,{isCurrent,onPlanSelected,onEditPrompt,onProgress=()=>{},preferredPlan=()=>undefined}){
  const panel=element('div','', 'remake-settings');
  const status=element('p');status.setAttribute('role','status');
  const selector=element('select');
  const history=label('계획 기록 ',selector);
  const output=element('div');
  const working=button('계획 작업 중단',()=>{
    const session=sessions.get(sourceId);
    if(!valid()||!session||session.controller.signal.aborted)return;
    session.phase='계획 작업에 중단을 요청했습니다.';
    session.controller.abort();
    session.view.update();
  });
  working.hidden=true;
  let settingsView;
  const settings=button('리메이크 설정',()=>{
    if(sessions.has(sourceId))return;
    if(settingsView){settingsView.dialog.showModal();void settingsView.load();return;}
    settingsView=settingsDialog(value=>submit(sourceId,value),()=>!valid()||sessions.has(sourceId));
    panel.append(settingsView.dialog);
    settingsView.dialog.showModal();
    void settingsView.load();
  });
  const actions=element('div','', 'exports');
  actions.append(settings,history,working);
  panel.append(actions,status,output);
  history.hidden=true;
  let selection=0,historyRequest=0,rows=[];
  const valid=()=>panel.isConnected&&isCurrent();

  async function show(id){
    const view=++selection;
    output.replaceChildren();
    onPlanSelected(null);
    if(!id){status.textContent='';return;}
    const entry=rows.find(row=>row.id===id);
    if(entry?.state!=='done'){
      status.textContent=(executionStates[entry?.state]??'계획 확인 중')+(entry?.error?' · '+entry.error:'');
      if(['running','cancelling'].includes(entry?.state)){
        const stop=button('계획 작업 중단',async()=>{
          try{await cancelNativeJob(id);if(valid())await refresh(id);}
          catch(error){if(valid())status.textContent=error.message;}
        });
        stop.disabled=entry.state==='cancelling';
        output.append(stop,button('계획 기록 새로고침',()=>void refresh(id)));
      }
      return;
    }
    try{
      status.textContent='계획을 불러오는 중입니다.';
      const plan=await nativePlanResult(id);
      if(!valid()||view!==selection)return;
      output.replaceChildren(planContent(plan,onEditPrompt));
      onPlanSelected(plan);
      status.textContent='';
    }catch(error){if(valid()&&view===selection)status.textContent='계획을 불러오지 못했습니다. '+error.message;}
  }

  async function refresh(prefer,{render=true}={}){
    const request=++historyRequest;
    try{
      const {plans}=await nativePlanHistory(sourceId);
      if(!valid()||request!==historyRequest)return;
      rows=plans;
      selector.replaceChildren(new Option('기존 분석 가이드',''),...plans.map(plan=>new Option(
        `${new Date(plan.updated).toLocaleString('ko-KR')} · ${plan.model} · ${readiness[plan.validation?.state]??executionStates[plan.state]??'계획'}`,plan.id)));
      history.hidden=!plans.length;
      selector.value=prefer===''||plans.some(plan=>plan.id===prefer)?prefer:(plans.find(plan=>plan.state==='done')?.id??'');
      if(render)await show(selector.value);
    }catch(error){if(valid()&&request===historyRequest)status.textContent='계획 기록을 읽지 못했습니다. '+error.message;}
  }

  function attach(session){
    // Invalidates reads that started before the current view adopted the running job.
    selection++;
    historyRequest++;
    selector.disabled=settings.disabled=true;
    working.hidden=false;
    session.view={
      update(){
        if(!valid())return;
        working.disabled=session.controller.signal.aborted;
        status.textContent=session.phase;
        onProgress(session.phase);
      },
      async settle({plan,error}){
        if(!valid())return;
        try{
          if(plan){
            if(session.parentId===sourceId&&settingsView){settingsView.dialog.remove();settingsView=undefined;}
            await refresh(plan.id);
          }else{
            await refresh(selector.value,{render:false});
            if(valid()){
              status.textContent=session.controller.signal.aborted?session.phase:'계획 작업 실패 · '+error.message;
              onProgress(status.textContent,true);
            }
          }
        }finally{
          if(valid()){
            selector.disabled=settings.disabled=false;
            working.hidden=true;
          }
        }
      },
    };
    session.view.update();
  }

  async function submit(parentId,settingsValue){
    if(!valid()||settings.disabled||sessions.has(sourceId))return {error:Error('다른 계획 작업이 진행 중입니다. 끝난 뒤 다시 시도하세요.')};
    const controller=new AbortController();
    const session={controller,parentId,phase:'리메이크 계획 준비 중입니다.'};
    sessions.set(sourceId,session);
    attach(session);
    let outcome;
    try{
      const plan=await nativePlan(parentId,settingsValue,controller.signal,progress=>{
        if(controller.signal.aborted)return;
        session.phase=progress.phase;
        session.view.update();
      });
      outcome={plan};
    }catch(error){outcome={error};}
    sessions.delete(sourceId);
    await session.view.settle(outcome);
    return outcome;
  }

  selector.onchange=()=>void show(selector.value);
  queueMicrotask(()=>{
    if(!valid())return;
    const session=sessions.get(sourceId);
    if(session)attach(session);
    else void refresh(preferredPlan());
  });
  // The prompt studio saves its prompts through the same plan job and progress display.
  panel.savePrompts=submit;
  return panel;
}
