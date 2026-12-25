// Prompt studio screen. Data rules live in prompt-versions; storage and the local bridge are passed in by the workspace.
import {activePrompts,activeSetup,activeVersion,blockBytes,commitDraft,diffWords,emptyStudio,hasProposal,importResult,openPlan,
  promptEntry,promptLimit,saveDraft,selectVersion,shotRanges,shotsWithoutUnit,topicLimits,unitForShot,versionOf,warnBytes}
  from './2026-12-25-prompt-versions-v0.8.0.mjs';
import {sceneCategory} from './2026-11-30-simple-remake-v0.6.1.mjs';

const scopes={ai:'AI 제작 컷만',all:'전체 재제작'};
const providers={codex:'Codex · ChatGPT 구독',claude:'Claude Code 구독'};
const origins={ai:'AI 작성',user:'내 수정',plan:'기존 계획'};
const kinds={shoot:'실사',ai:'AI 영상',three:'3D',draw:'2D 애니메이션',stop:'스톱모션',graphic:'코드 / 모션 그래픽',screen:'화면 녹화',still:'정지 이미지',footage:'기존 영상',unknown:'제작 방식 미확인'};
const pageSize=12,saveDelay=1500;
const ended=['done','failed','cancelled','interrupted','error'];

const make=(tag,text='',className='')=>{const node=document.createElement(tag);node.textContent=text;if(className)node.className=className;return node;};
const button=(text,handler,className)=>{const node=make('button',text,className);node.type='button';node.onclick=handler;return node;};
const field=(text,control,className)=>{const node=make('label',text,className);node.append(control);return node;};
const live=className=>{const node=make('p','',className);node.setAttribute('role','status');return node;};
const box=(tag,className,...nodes)=>{const node=make(tag,'',className);node.append(...nodes);return node;};
const folded=(text,...nodes)=>box('details','',make('summary',text),...nodes);
const clock=seconds=>`${Math.floor(seconds/60)}:${String(Math.floor(seconds%60)).padStart(2,'0')}`;
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));

const checkTexts=[
  [/refers to image (\d+) but only (\d+) are sent/,'이미지 $1번을 언급했지만 실제로 보내는 이미지는 $2장입니다.'],
  [/refers to video (\d+) but only (\d+) are sent/,'영상 $1번을 언급했지만 실제로 보내는 영상은 $2개입니다.'],
  [/(\d+) Chinese characters, over this model's (\d+)/,'중국어가 $1자로 이 모델의 한도 $2자를 넘습니다.'],
  [/(\d+) characters, over this model's (\d+)/,'$1자로 이 모델의 한도 $2자를 넘습니다.'],
  [/missing “(.+)”/,'이 모델에 필요한 “$1” 표시가 없습니다.'],
  [/should be in English/,'이 모델의 프롬프트는 대사와 화면 문구를 빼고 영어로 써야 합니다.'],
  [/numbers (\d+) shots but the unit has (\d+)/,'프롬프트에 적힌 컷은 $1개인데 이 단위는 $2개입니다.'],
  [/is only ([\d.]+)s: unstable/,'$1초로 짧아 결과가 불안정할 수 있습니다. 더 길게 만든 뒤 자르거나 앞뒤 컷과 합치세요.'],
];
export function checkText(message){
  for(const [pattern,text] of checkTexts){const match=message.match(pattern);if(match)return text.replace(/\$(\d)/g,(_,n)=>match[n]);}
  return message;
}

export function promptStudio(run,{detached=false,saveStudio,bridge,provider,connector=()=>({current:true}),onSettings,onScene=()=>{},applyPrompts}={}){
  let studio=structuredClone(run.promptStudio??emptyStudio());
  let bytes=0,disposed=false,plan=null,checked=new Set(),shown=pageSize,openUnit=null,view=null,following=null,busy=false;
  let edit=null,timer=null,topicTimer=null,queue=Promise.resolve();
  const root=make('section','','prompt-studio');root.id='prompt-studio';root.setAttribute('aria-labelledby','prompt-studio-title');
  const title=make('h2','프롬프트 작업실');title.id='prompt-studio-title';title.tabIndex=-1;
  const head=make('div','','studio-setup'),notice=live('studio-notice'),body=make('div','','studio-body');
  const setup=()=>activeSetup(studio);
  const entry=id=>setup()?.prompts[id]??null;
  const say=(text,error=false)=>{notice.textContent=text;notice.classList.toggle('studio-error',error);};

  // Saves run one after another and always start from what is stored, so another tab's versions are never lost.
  function save(change){
    const work=queue.then(async()=>{
      const result=await saveStudio(run.id,stored=>change(stored));
      studio=result.studio;bytes=result.bytes;
      return result.value;
    });
    queue=work.catch(()=>{});
    return work;
  }
  const failed=error=>say('저장하지 못했습니다. 화면의 내용을 복사해 두세요. '+error.message,true);

  // ---- topic
  const topicFields={
    subject:Object.assign(make('textarea'),{rows:2,maxLength:topicLimits.subject,placeholder:'예: 20대 여성 바리스타와 파란 머그컵'}),
    tone:Object.assign(make('textarea'),{rows:2,maxLength:topicLimits.tone,placeholder:'예: 따뜻하고 차분하게'}),
    instructions:Object.assign(make('textarea'),{rows:3,maxLength:topicLimits.instructions,placeholder:'예: 배경은 밝은 주방으로, 로고는 넣지 않기'}),
  };
  const topic=()=>Object.fromEntries(Object.entries(topicFields).map(([key,node])=>[key,node.value.trim()]));
  async function flushTopic(){
    if(topicTimer===null)return;
    clearTimeout(topicTimer);topicTimer=null;
    const value=topic();
    await save(stored=>{stored.topic=value;});
  }
  for(const [key,node] of Object.entries(topicFields)){
    node.value=studio.topic?.[key]??'';
    node.oninput=()=>{clearTimeout(topicTimer);topicTimer=setTimeout(()=>void flushTopic().catch(failed),saveDelay);renderActions();};
  }
  const topicArea=box('section','studio-step',make('h3','제작 주제'),
    make('p','하나만 적어도 만들 수 있습니다. 비워 둔 부분은 분석된 영상의 구성에 맞춰 AI가 정합니다.','studio-hint'),
    box('div','studio-topic',field('등장 인물 / 상품',topicFields.subject),field('톤',topicFields.tone),field('지시',topicFields.instructions,'studio-wide')));

  // ---- unit list
  const unitList=make('ul','','studio-units'),unitNote=live('studio-hint'),uncovered=make('details'),more=button('단위 더 보기',()=>{shown+=pageSize;renderUnits();});
  const findShot=Object.assign(make('input'),{type:'number',min:1,max:run.shots.length,inputMode:'numeric'});
  const setChecked=ids=>{checked=new Set(ids);renderUnits();renderActions();};
  const generate=button('프롬프트 생성',()=>void confirmGenerate([...checked]),'primary');
  const generateNote=make('p','','studio-hint');
  const providerSelect=make('select');
  for(const [value,text] of Object.entries(providers))providerSelect.append(new Option(text,value));
  providerSelect.value=providers[provider]?provider:'codex';
  providerSelect.onchange=()=>renderActions();
  findShot.onchange=()=>{
    const number=Number(findShot.value);
    if(!findShot.value||!setup())return;
    if(!Number.isInteger(number)||number<1||number>run.shots.length){unitNote.textContent=`1부터 ${run.shots.length} 사이의 컷 번호를 입력하세요.`;return;}
    const unit=unitForShot(setup(),number-1);
    if(!unit){unitNote.textContent=`컷 ${number}은 생성 단위에 없습니다 · ${reason(number-1)}`;return;}
    checked.add(unit.id);
    shown=Math.max(shown,Math.ceil((setup().units.indexOf(unit)+1)/pageSize)*pageSize);
    renderUnits();renderActions();void show(unit.id);
    unitNote.textContent=unit.shots.length>1?`컷 ${number}은 ${unit.id}(컷 ${shotRanges(unit.shots)})에 포함되어 함께 만듭니다.`:`컷 ${number}은 ${unit.id}입니다.`;
  };
  const unitArea=box('section','studio-step',make('h3','만들 단위'),
    box('div','studio-tools',button('프롬프트 없는 단위',()=>setChecked(setup().units.filter(unit=>!entry(unit.id)?.versions.length).map(unit=>unit.id))),
      button('전체',()=>setChecked(setup().units.map(unit=>unit.id))),button('해제',()=>setChecked([])),field('컷 번호로 찾기 ',findShot,'studio-find')),
    unitNote,unitList,more,uncovered,box('div','studio-generate',field('작성할 AI ',providerSelect),generate),generateNote);

  function reason(index){
    const shot=run.shots[index],kind=sceneCategory({...shot,review:undefined}),name=kinds[kind];
    if(['shoot','stop','footage'].includes(kind)&&setup().generate!=='all')return `${name} 컷입니다. 구성에서 ‘전체 재제작’을 고르면 포함됩니다.`;
    if(['graphic','screen','still'].includes(kind))return `${name} 컷은 영상 프롬프트로 만들지 않습니다.`;
    return `${name} 컷이지만 현재 계획에서는 다른 방법으로 만듭니다.`;
  }
  function unitState(unit){
    const row=entry(unit.id),version=activeVersion(row),tags=[];
    if(row?.draft)tags.push('저장 전 편집');
    if(hasProposal(row))tags.push('새 제안 있음');
    if(version?.checks?.some(check=>check.level==='error'))tags.push('수정 필요');
    return (version?`${origins[version.origin]} · v${row.versions.indexOf(version)+1}`:row?.versions.length?'사용할 버전 선택 전':row?.draft?'':'프롬프트 없음')+(tags.length?(version||row?.versions.length?' · ':'')+tags.join(' · '):'');
  }
  function renderUnits(){
    const units=setup()?.units??[];
    unitList.replaceChildren(...units.slice(0,shown).map(unit=>{
      const box=make('input');box.type='checkbox';box.checked=checked.has(unit.id);box.disabled=detached;
      box.setAttribute('aria-label',`${unit.id} 선택`);
      box.onchange=()=>{if(box.checked)checked.add(unit.id);else checked.delete(unit.id);renderActions();};
      const open=button('',()=>void show(unit.id,{focus:true}),'studio-unit');
      open.setAttribute('aria-pressed',String(openUnit===unit.id));
      open.append(make('strong',unit.id),make('span','컷 '+shotRanges(unit.shots)),make('span',`${clock(unit.start)}–${clock(unit.end)}`,'studio-time'),make('span',unitState(unit),'studio-state'));
      const item=make('li');item.append(box,open);return item;
    }));
    more.hidden=units.length<=shown;more.textContent=`단위 더 보기 (${Math.min(shown,units.length)}/${units.length})`;
    const outside=setup()?shotsWithoutUnit(setup(),run.shots.length):[];
    uncovered.hidden=!outside.length;
    const groups=new Map();
    for(const index of outside){const text=reason(index);groups.set(text,[...(groups.get(text)??[]),index+1]);}
    uncovered.replaceChildren(make('summary',`단위에 없는 컷 ${outside.length}개 보기`),...[...groups].map(([text,shots])=>make('p',`컷 ${shotRanges(shots)} · ${text}`)));
  }

  // ---- editor
  const text=Object.assign(make('textarea'),{rows:12,maxLength:promptLimit,spellcheck:false}),versionSelect=make('select'),editState=live('studio-hint');
  const editorTitle=make('h3'),context=make('div','','studio-context'),facts=make('div','','studio-facts'),compare=make('div','','studio-compare');
  const saveVersion=button('버전으로 저장',()=>void commit(),'primary');
  const copyOne=button('복사',()=>{
    const count=setup().units.find(unit=>unit.id===openUnit)?.refs.length;
    void copy(text.value,'프롬프트를 복사했습니다.'+(count?` 영상 모델에 참조 자료 ${count}개도 함께 넣으세요.`:''));
  });
  const compareButton=button('이전 버전과 비교',()=>{compare.hidden=!compare.hidden;renderCompare();});
  const useVersion=button('이 버전 사용',()=>void use());
  const discard=button('편집 버리기',()=>void dropDraft());
  const recheck=button('검사',()=>void check());
  const editor=box('section','studio-step studio-editor',editorTitle,field('버전 ',versionSelect,'studio-version'),
    box('div','studio-columns',context,box('div','',field('프롬프트',text,'studio-prompt'),editState,box('div','studio-tools',saveVersion,copyOne,compareButton,useVersion,discard,recheck),facts)),compare);
  text.oninput=()=>{
    if(!edit){
      const row=entry(openUnit);
      edit={unitId:openUnit,setupKey:studio.activeSetup,baseId:view==='draft'?row?.draft?.baseId??null:view,stamp:row?.draft?.stamp??null,seenActive:row?.activeId??null};
    }
    edit.text=text.value;edit.dirty=true;
    clearTimeout(timer);timer=setTimeout(()=>void flushEdit().catch(failed),saveDelay);
    editState.textContent='편집 중 · 잠시 후 자동 저장됩니다.';renderEditorButtons();
  };
  versionSelect.onchange=async()=>{
    const wanted=versionSelect.value;
    try{await flushEdit();}catch(error){failed(error);renderEditor();return;}
    view=wanted;edit=null;renderEditor();
  };
  async function flushEdit(){
    if(!edit?.dirty)return;
    clearTimeout(timer);
    const mine=edit,value=mine.text;mine.dirty=false;
    try{
      const outcome=await save(stored=>{
        const row=promptEntry(stored.setups[mine.setupKey],mine.unitId);
        const result=saveDraft(row,{text:value,baseId:mine.baseId,expected:mine.stamp});
        // Another tab holds a draft for this unit: keep this text as its own version instead of replacing either one.
        return result.conflict&&value.trim()?{conflict:commitDraft(row,{text:value,baseId:mine.baseId,seenActive:'another tab'}).version.id}:result;
      });
      if(edit!==mine)return;
      if(outcome.conflict){
        edit=null;view=typeof outcome.conflict==='string'?outcome.conflict:defaultView();renderEditor();renderUnits();
        say('다른 탭에서 같은 단위를 편집하고 있습니다. 이 탭의 내용은 별도 버전으로 보관했습니다.');return;
      }
      mine.stamp=outcome.stamp;
      if(mine.dirty)return;
      view=outcome.stamp?'draft':mine.baseId;
      renderVersions();renderEditorButtons();renderUnits();renderFoot();
      editState.textContent=outcome.stamp?'편집 내용을 임시 저장했습니다. 사용하려면 버전으로 저장하세요.':'';
    }catch(error){mine.dirty=true;throw error;}
  }
  const defaultView=()=>{const row=entry(openUnit);return row?.draft?'draft':row?.activeId??row?.versions.at(-1)?.id??null;};
  const viewed=()=>{const row=entry(openUnit);return view==='draft'?row?.draft??null:versionOf(row,view);};
  async function show(id,{focus=false}={}){
    if(openUnit!==id){
      try{await flushEdit();}catch(error){failed(error);return;}
      openUnit=id;view=defaultView();edit=null;compare.hidden=true;
    }
    renderUnits();renderEditor();
    if(focus){editor.scrollIntoView?.({block:'nearest'});text.focus?.();}
  }
  function renderVersions(){
    const row=entry(openUnit),options=[];
    if(row?.draft)options.push(new Option('편집 중인 내용','draft'));
    for(const [index,version] of [...(row?.versions??[]).entries()].reverse())options.push(new Option(
      `v${index+1} · ${origins[version.origin]}${version.id===row.activeId?' · 사용 중':''} · ${new Date(version.created).toLocaleString('ko-KR')}`,version.id));
    versionSelect.replaceChildren(...options);
    versionSelect.disabled=!options.length;
    if(!options.length)versionSelect.append(new Option('저장된 버전 없음',''));
    versionSelect.value=view??'';
  }
  function renderEditorButtons(){
    const row=entry(openUnit),draft=!!row?.draft||!!edit?.dirty;
    text.readOnly=!!row?.draft&&view!=='draft'&&!edit;
    saveVersion.disabled=!text.value.trim()||!(edit?.dirty||view==='draft');
    copyOne.disabled=!text.value.trim();
    useVersion.hidden=view==='draft'||!!edit?.dirty||!view||view===row?.activeId;
    discard.hidden=!draft||view!=='draft'&&!edit?.dirty;
    compareButton.hidden=(row?.versions.length??0)+(draft?1:0)<2;
    recheck.hidden=detached;recheck.disabled=!text.value.trim()||!connector().current||!setup()?.planId;
  }
  function renderFacts(){
    const row=entry(openUnit),shownRow=viewed(),version=view==='draft'?versionOf(row,shownRow?.baseId):shownRow,stale=view==='draft'||version?.summaryStale;
    facts.replaceChildren();
    if(version?.summaryKo)facts.append(make('h4',stale?'한국어 요약 (수정 전 내용)':'한국어 요약'),make('p',version.summaryKo));
    if(view!=='draft'&&version){
      facts.append(make('h4','검사 결과'));
      if(!version.checks)facts.append(make('p','아직 검사하지 않았습니다.'));
      else if(!version.checks.length)facts.append(make('p','자동 검사에서 발견된 문제가 없습니다. 생성 품질을 보장하는 결과는 아닙니다.'));
      else facts.append(box('ul','',...version.checks.map(item=>make('li',`${item.level==='error'?'수정 필요':'확인'} · ${checkText(item.msg)}`))));
    }
  }
  function renderContext(){
    const unit=setup().units.find(item=>item.id===openUnit),planned=plan?.id===setup().planId?plan.units.find(item=>item.id===openUnit):null;
    const cuts=make('ol');
    for(const number of unit.shots){
      const shot=run.shots[number-1],item=make('li');
      item.append(button(`컷 ${number}`,()=>onScene(number-1),'studio-link'),make('span',` ${shot?bridge.describe(shot):'분석 기록 없음'}`));cuts.append(item);
    }
    const refs=unit.refs.length?box('ul','',...unit.refs.map(ref=>make('li',ref.tag+' · '+ref.what))):make('p','이 단위에는 참조 자료가 없습니다.');
    const summary=folded(`원본 컷 요약 · ${unit.shots.length}개`,cuts);summary.open=true;
    context.replaceChildren(summary,folded('참조 자료',refs),...(planned?.draft?[folded('엔진 초안 원문',make('pre',planned.draft))]:[]),
      ...(planned&&plan.model.prompting?[folded('이 모델의 작성 규칙과 주의사항 (원문)',make('pre',JSON.stringify(plan.model.prompting,null,2)))]:[]));
  }
  function renderCompare(){
    if(compare.hidden)return;
    const row=entry(openUnit),shownRow=viewed(),index=view==='draft'?row.versions.length:row.versions.findIndex(item=>item.id===view);
    const before=versionOf(row,shownRow?.parentId??shownRow?.baseId)??row.versions[index-1]??row.versions.find(item=>item.id!==view);
    if(!before){compare.replaceChildren(make('p','비교할 이전 버전이 없습니다.'));return;}
    const result=make('pre');
    for(const [kind,part] of diffWords(before.text,text.value))result.append(make({same:'span',removed:'del',added:'ins'}[kind],part));
    compare.replaceChildren(make('h4',`v${row.versions.indexOf(before)+1}과 비교`),make('p','줄 그은 부분은 빠진 내용, 밑줄 부분은 새로 들어간 내용입니다.','studio-hint'),result);
  }
  function renderEditor(){
    const unit=setup()?.units.find(item=>item.id===openUnit);
    editor.hidden=!unit;
    if(!unit)return;
    if(!edit?.dirty){
      const shownRow=viewed();
      if(text.value!==(shownRow?.text??''))text.value=shownRow?.text??'';
      editState.textContent=view==='draft'?'버전으로 저장하지 않은 편집 내용입니다.':entry(openUnit)?.draft?'저장 전 편집 내용이 있어 이 버전은 읽기만 할 수 있습니다.':'';
    }
    editorTitle.textContent=`${unit.id} 편집`;
    renderVersions();renderEditorButtons();renderContext();renderFacts();renderCompare();
  }
  async function commit(){
    clearTimeout(timer);
    const row=entry(openUnit),mine=edit??{unitId:openUnit,setupKey:studio.activeSetup,baseId:row?.draft?.baseId??null,stamp:row?.draft?.stamp??null,seenActive:row?.activeId??null};
    const value=text.value;mine.dirty=false;
    try{
      const result=await save(stored=>{
        const {version,activated}=commitDraft(promptEntry(stored.setups[mine.setupKey],mine.unitId),{text:value,baseId:mine.baseId,seenActive:mine.seenActive,expected:mine.stamp});
        return {id:version.id,activated};
      });
      edit=null;view=result.id;renderAll();
      say(result.activated?'새 버전으로 저장하고 사용합니다.':'다른 탭에서 사용 버전이 바뀌어, 이 내용은 새 버전으로만 보관했습니다.');
      if(!detached&&connector().current)await check({quiet:true});
    }catch(error){mine.text=value;mine.dirty=true;edit=mine;failed(error);}
  }
  async function dropDraft(){
    if(!confirm('저장하지 않은 편집 내용을 버릴까요? 저장된 버전은 그대로 남습니다.'))return;
    clearTimeout(timer);
    const key=studio.activeSetup,id=openUnit;edit=null;
    try{await save(stored=>{promptEntry(stored.setups[key],id).draft=null;});view=defaultView();renderAll();}catch(error){failed(error);}
  }
  async function use(){
    const key=studio.activeSetup,id=openUnit,wanted=view,row=entry(id);
    const keep=row?.draft?confirm('저장 전 편집 내용이 있습니다. 새 버전으로 보관한 뒤 선택한 버전을 사용할까요?'):true;
    if(!keep)return;
    try{
      await save(stored=>{
        const item=promptEntry(stored.setups[key],id);
        if(item.draft)commitDraft(item,{text:item.draft.text,baseId:item.draft.baseId,seenActive:'keep current',expected:item.draft.stamp});
        selectVersion(item,wanted);
      });
      edit=null;renderAll();say('선택한 버전을 사용합니다. 다른 버전은 그대로 보관됩니다.');
    }catch(error){failed(error);}
  }
  async function check({quiet=false}={}){
    const target=setup(),key=studio.activeSetup,id=openUnit,value=text.value;
    recheck.disabled=true;
    try{
      if(!quiet)await flushEdit();
      const {units}=await bridge.check(target.planId,{baseRevision:target.planRevision,prompts:{[id]:value}});
      const checks=units[id]??[];
      await save(stored=>{for(const version of stored.setups[key].prompts[id]?.versions??[])if(version.text===value.trim())version.checks=checks;});
      if(openUnit===id){renderFacts();renderUnits();}
      if(!quiet)say(checks.length?checks.map(item=>checkText(item.msg)).join(' '):'자동 검사에서 발견된 문제가 없습니다.');
    }catch(error){if(!quiet)say('검사하지 못했습니다. '+error.message,true);}
    finally{renderEditorButtons();}
  }
  async function copy(value,done){
    try{await navigator.clipboard.writeText(value);say(done);}
    catch{say('복사하지 못했습니다. 입력칸의 내용을 직접 선택해 복사하세요.',true);}
  }

  // ---- generation
  const progress=make('div','','studio-progress'),progressText=live(''),stop=button('생성 중단',async()=>{
    stop.disabled=true;
    try{await bridge.cancel(studio.pending.requestId);progressText.textContent='중단을 요청했습니다. 이미 사용한 구독 사용량은 돌아오지 않습니다.';}
    catch(error){progressText.textContent='중단하지 못했습니다. '+error.message;stop.disabled=false;}
  });
  progress.append(progressText,stop);progress.hidden=true;
  function renderActions(){
    const count=checked.size,state=connector(),login=state.providers?.[providerSelect.value],written=Object.values(topic()).some(Boolean);
    for(const option of providerSelect.options)option.disabled=option.value!==providerSelect.value&&state.providers?.[option.value]===false;
    generate.textContent=count?`선택한 ${count}개 단위 프롬프트 생성`:'프롬프트 생성';
    const why=detached?'백업에서 복원한 기록입니다. 편집과 복사는 할 수 있으며, 새로 만들려면 로컬 분석 결과를 연결하세요.':
      !state.current?'PC 도구 업데이트 필요 · 연결 설정에서 최신 PC 도구를 설치하면 프롬프트를 만들 수 있습니다. 편집과 복사는 지금도 할 수 있습니다.':
      studio.pending||busy?'프롬프트를 만들고 있습니다.':
      bytes>blockBytes?'이 프로젝트의 프롬프트 기록이 6 MiB를 넘어 새로 만들 수 없습니다. 백업한 뒤 새 프로젝트에서 이어가세요.':
      login===false?`${providers[providerSelect.value]} 로그인이 필요합니다.`:
      !written?'제작 주제를 하나 이상 입력하세요.':!count?'만들 단위를 선택하세요.':'';
    generate.disabled=!!why;
    generateNote.textContent=why||(bytes>warnBytes?'이 프로젝트의 프롬프트 기록이 4 MiB를 넘었습니다. 백업해 두는 것이 좋습니다.':'영상과 이미지는 보내지 않습니다. 보내기 전에 내용을 확인할 수 있습니다.');
  }
  async function confirmGenerate(ids){
    const target=setup(),key=studio.activeSetup,wanted=target.units.filter(unit=>ids.includes(unit.id));
    if(busy||studio.pending||!wanted.length)return;
    busy=true;renderActions();say('');
    try{
      await flushTopic();await flushEdit();
      const payload={baseRevision:target.planRevision,provider:providerSelect.value,topic:topic(),unitIds:wanted.map(unit=>unit.id)};
      const {requests}=await bridge.preview(target.planId,payload);
      if(disposed)return;
      const cuts=new Set(wanted.flatMap(unit=>unit.shots)).size;
      const dialog=make('dialog','','remake-dialog studio-dialog');dialog.setAttribute('aria-label','보낼 내용 확인');
      const answer=await new Promise(resolve=>{
        dialog.append(make('h2','보낼 내용 확인'),
          make('p',`선택한 ${wanted.length}개 단위(컷 ${cuts}개)의 분석 문장, 영상 전체의 인물·스타일 요약과 입력한 주제를 ${providers[payload.provider]} 서비스로 보내 프롬프트를 만듭니다.`),
          make('p','영상과 이미지는 보내지 않습니다. 분석 문장에 인물 묘사나 화면 문구가 포함될 수 있습니다.'),
          make('p',`AI 요청은 ${requests.length}회이며 구독 사용량이 소모됩니다.`),
          folded('보낼 내용 보기',...requests.map((request,index)=>folded(`요청 ${index+1} · ${request.unitIds.join(', ')}`,make('pre',request.text)))),
          box('div','exports',button('보내고 만들기',()=>{resolve(true);dialog.close();},'primary'),button('취소',()=>dialog.close())));
        dialog.onclose=()=>{resolve(false);dialog.remove();};
        root.append(dialog);dialog.showModal();
      });
      if(!answer||disposed)return;
      const requestId=crypto.randomUUID();
      await save(stored=>{
        if(stored.pending)throw Error('다른 탭에서 프롬프트를 만들고 있습니다.');
        stored.pending={requestId,setupKey:key,planId:target.planId,unitIds:payload.unitIds};
      });
      try{await bridge.generate(target.planId,requestId,payload);}
      catch(error){
        // Without an HTTP answer the job may still have started, so its state is checked before giving up.
        if(error.status){await clearPending(requestId);throw error;}
      }
      void follow();
    }catch(error){say('프롬프트를 만들지 못했습니다. '+error.message,true);}
    finally{busy=false;renderActions();}
  }
  const clearPending=requestId=>save(stored=>{if(stored.pending?.requestId===requestId)stored.pending=null;});
  async function follow(){
    const pending=studio.pending;
    if(!pending||detached||following===pending.requestId)return;
    following=pending.requestId;progress.hidden=false;stop.disabled=false;progressText.textContent='프롬프트 작성 상태를 확인하는 중입니다.';renderActions();
    let completed=0,status;
    const take=async()=>{
      const result=await bridge.result(pending.requestId);
      const imported=await save(stored=>{const target=stored.setups[pending.setupKey];return target?importResult(target,result):{added:[],proposed:[]};});
      if(!disposed){if(!edit?.dirty&&view!=='draft'&&!viewed())view=defaultView();renderAll();}
      return {result,imported};
    };
    const proposed=new Set(),count=imported=>{for(const id of imported.proposed)proposed.add(id);};
    while(!disposed){
      try{
        status=await bridge.status(pending.requestId);
        if(disposed)return;
        progressText.textContent=status.phase||'프롬프트 작성 중';
        if(ended.includes(status.state)){
          const {result,imported}=await take();count(imported);
          await clearPending(pending.requestId);
          if(disposed)return;
          const missing=result.missing??[],parts=[],made=Object.keys(result.units??{}).length;
          if(made)parts.push(`${made}개 단위의 프롬프트를 만들었습니다.`);
          if(proposed.size)parts.push(`그중 ${proposed.size}개는 기존 내용을 그대로 두고 새 제안으로 보관했습니다.`);
          if(status.state!=='done')parts.push(status.error||'작업이 끝나지 않았습니다.');
          say(parts.join(' ')||'프롬프트 작성을 마쳤습니다.',status.state!=='done');
          if(missing.length&&studio.activeSetup===pending.setupKey){notice.append(' ',button(`남은 ${missing.length}개 단위만 다시 만들기`,()=>{setChecked(missing);void confirmGenerate(missing);}));}
          else if(!missing.length)checked=new Set();
          break;
        }
        const finished=status.promptRun?.completed??0;
        if(finished>completed){completed=finished;count((await take()).imported);}
        await pause(1500);
      }catch(error){
        if(disposed)return;
        if(error.status===404){await clearPending(pending.requestId).catch(()=>{});say('PC 도구에 이 생성 기록이 없습니다. 다시 만들 수 있습니다.',true);break;}
        progressText.textContent='PC 도구 연결을 기다리는 중입니다. 연결되면 이어서 확인합니다. '+error.message;
        await pause(4000);
      }
    }
    following=null;progress.hidden=true;
    if(!disposed)renderAll({keepNotice:true});
  }

  // ---- whole video
  const copyAll=button('사용 중인 프롬프트 모두 복사',()=>{
    const prompts=activePrompts(setup());
    const drafts=setup().units.filter(unit=>entry(unit.id)?.draft).length;
    void copy(setup().units.filter(unit=>prompts[unit.id]).map(unit=>`[${unit.id} · 컷 ${shotRanges(unit.shots)}]\n${prompts[unit.id]}`).join('\n\n'),
      `프롬프트 ${Object.keys(prompts).length}개를 복사했습니다.${drafts?` 버전으로 저장하지 않은 편집 ${drafts}개는 포함하지 않았습니다.`:''}`);
  });
  const apply=button('계획에 반영',async()=>{
    const target=setup(),key=studio.activeSetup;
    apply.disabled=true;busy=true;renderActions();
    try{
      await flushEdit();
      const finalPrompts=activePrompts(setup());
      say('계획에 반영하는 중입니다. 분석 자료를 복사해 새 계획을 만들기 때문에 시간이 걸릴 수 있습니다.');
      const {plan:next,error}=await applyPrompts(target.planId,{model:target.model.id,baseRevision:target.planRevision,finalPrompts});
      if(error)throw error;
      await save(stored=>{if(stored.setups[key])stored.setups[key].appliedPlanId=next.id;});
      if(!disposed)say(`사용 중인 프롬프트 ${Object.keys(finalPrompts).length}개를 새 계획에 반영했습니다. 이전 계획은 그대로 보관됩니다.`);
    }catch(error){if(!disposed)say('계획에 반영하지 못했습니다. '+error.message,true);}
    finally{busy=false;if(!disposed)renderAll({keepNotice:true});}
  });
  const applyState=make('p','','studio-hint'),foot=box('div','studio-foot',box('div','studio-tools',copyAll,apply),applyState);
  function renderFoot(){
    const target=setup(),prompts=target?activePrompts(target):{},count=Object.keys(prompts).length;
    copyAll.disabled=!count;apply.disabled=!count||busy||detached||!!studio.pending;apply.hidden=detached;
    const same=plan&&plan.id===target?.planId&&plan.units.every(unit=>(unit.finalPrompt??'').trim()===(prompts[unit.id]??''));
    applyState.textContent=!count?'':same?`계획에 반영됨 · 프롬프트 ${count}/${target.units.length}개`:`사용 중인 프롬프트 ${count}/${target.units.length}개${detached?'':' · 아직 계획에 반영하지 않은 내용이 있습니다.'}`;
  }

  function setupText(item){return `${item.model.name} · ${scopes[item.generate]??'재제작 범위 미확인'} · 단위 ${item.units.length}개 (컷 ${new Set(item.units.flatMap(unit=>unit.shots)).size}/${run.shots.length})`;}
  function renderHead(){
    const keys=Object.keys(studio.setups),nodes=[];
    if(!setup()){
      nodes.push(make('p',detached?'이 백업에는 저장된 프롬프트가 없습니다. 로컬 분석 결과를 연결하면 만들 수 있습니다.':'먼저 사용할 영상 모델과 다시 만들 범위를 정하세요. 정한 모델에 맞춰 컷을 생성 단위로 나눕니다.'));
      if(!detached)nodes.push(button('영상 모델과 범위 정하기',onSettings,'primary'));
    }else{
      if(keys.length>1){
        const select=make('select');
        for(const key of keys)select.append(new Option(setupText(studio.setups[key]),key));
        select.value=studio.activeSetup;
        select.onchange=async()=>{
          const key=select.value;
          try{await flushEdit();await save(stored=>{stored.activeSetup=key;});checked=new Set();openUnit=null;edit=null;shown=pageSize;renderAll();}catch(error){failed(error);}
        };
        nodes.push(field('구성 ',select));
      }else nodes.push(make('p',setupText(setup())));
      if(!detached)nodes.push(button('구성 변경',onSettings));
    }
    head.replaceChildren(...nodes);
  }
  const none=make('div','','studio-step');
  function renderAll({keepNotice=true}={}){
    if(disposed)return;
    if(!keepNotice)say('');
    const current=setup();
    renderHead();
    const empty=current&&!current.units.length;
    if(empty){
      const live=run.shots.some(shot=>['shoot','stop','footage'].includes(sceneCategory({...shot,review:undefined})));
      none.replaceChildren(make('p',live&&current.generate!=='all'?'선택한 범위에 만들 단위가 없습니다. 실사 컷까지 다시 만들려면 구성에서 ‘전체 재제작’을 고르세요.':'이 영상은 코드·화면 제작 컷으로 분류되어 영상 프롬프트로 만들 단위가 없습니다. 리메이크 가이드의 장면별 할 일을 확인하세요.'));
    }
    body.replaceChildren(...(!current?[]:empty?[none]:[topicArea,unitArea,progress,editor,foot]));
    if(!current||empty)return;
    if(openUnit&&!current.units.some(unit=>unit.id===openUnit)){openUnit=null;edit=null;}
    if(openUnit&&!edit?.dirty&&(view==='draft'?!entry(openUnit)?.draft:view&&!versionOf(entry(openUnit),view)))view=defaultView();
    renderUnits();renderEditor();renderActions();renderFoot();
  }

  const leaving=()=>{if(document.visibilityState==='hidden'){void flushEdit().catch(failed);void flushTopic().catch(failed);}};
  document.addEventListener('visibilitychange',leaving);
  root.append(title,make('p','분석한 구도·움직임·조명은 유지하고 새 주제에 맞는 영상 프롬프트를 만듭니다. 만든 내용은 이 프로젝트에 버전으로 저장됩니다.','studio-lead'),head,notice,body);
  renderAll();
  if(studio.pending)queueMicrotask(()=>void follow());

  return Object.assign(root,{
    planId:()=>setup()?.planId,
    // Called when the plan history shows a finished plan. The same unit layout keeps its prompts; a new layout starts its own.
    async openPlan(next){
      if(disposed||detached)return;
      try{
        await flushEdit();
        const before=studio.activeSetup,added=!studio.setups[next.model.id+'|'+next.unitRevision];
        await save(stored=>{openPlan(stored,next);});
        plan=next;
        if(before!==studio.activeSetup){checked=new Set();openUnit=null;edit=null;shown=pageSize;}
        if(added)say('영상 모델과 범위를 정했습니다. 제작 주제를 적고 만들 단위를 고르세요.');
        renderAll();
      }catch(error){failed(error);}
    },
    planProgress(message,error=false){if(!disposed)say(message,error);},
    // The connection state changed.
    refresh(){if(!disposed&&setup()?.units.length){renderActions();if(openUnit)renderEditorButtons();}},
    open(unitId){root.scrollIntoView?.({block:'start'});if(unitId&&setup()?.units.some(unit=>unit.id===unitId))void show(unitId,{focus:true});else title.focus?.({preventScroll:true});},
    dispose(){
      if(disposed)return;
      void flushEdit().catch(()=>{});void flushTopic().catch(()=>{});
      disposed=true;document.removeEventListener('visibilitychange',leaving);
    },
  });
}
