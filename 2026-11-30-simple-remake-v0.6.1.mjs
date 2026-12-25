// Display adapter only. The upstream engine, reports and prompts remain unchanged.
import {koreanDisplay} from './2026-11-29-analysis-status-v0.6.0.mjs';
const categories={live_action:'shoot',ai_video:'ai',avatar:'ai',cg_3d:'three',anim_2d:'draw',stop_motion:'stop',code_render:'graphic',screen_capture:'screen',still_motion:'still',static_hold:'still',film_footage:'footage',
 '실사':'shoot','AI 영상':'ai','아바타':'ai','3D':'three','2D 애니메이션':'draw','스톱모션':'stop','코드 / 모션 그래픽':'graphic','화면 녹화':'screen','정지 이미지 모션':'still','정지 화면':'still','영화 / 방송':'footage'};
const routes={
 graphic:{title:'그래픽과 글자에 움직임 넣기',reason:'같은 그림과 글자의 위치·크기·등장 시간을 조절하는 방식으로 제작합니다.',materials:['움직일 그림·로고·글자를 각각 준비','배경 이미지와 사용할 색상 정하기','화면에 넣을 문구 준비'],steps:['그림과 배경을 따로 배치하세요','장면별 등장 순서와 움직임을 만드세요','원본과 길이·위치를 비교하며 조정하세요'],task:'그림과 글자를 나눠 배치하고, 움직이기 시작하고 끝나는 시점을 맞추세요'},
 ai:{title:'참고 이미지로 장면을 만든 뒤 편집하기',reason:'인물·장소의 모습을 먼저 맞춘 뒤, 짧은 장면을 나눠 만드는 방향입니다.',materials:['같은 인물을 유지할 참고 이미지 준비','장소·소품의 참고 이미지 준비','장면에서 할 행동을 한 문장으로 정리'],steps:['사용할 영상 제작 모델과 바꿀 소재를 정하세요','같은 참고 이미지를 사용해 장면을 만드세요','결과를 확인한 뒤 장면 길이와 연결을 맞추세요'],task:'인물·배경 참고 이미지와 행동 설명을 준비하세요. 제작 모델을 정한 뒤 장면에 맞는 입력 자료를 확인하세요'},
 shoot:{title:'같은 구도와 조명으로 촬영하기',reason:'촬영할 대상과 카메라 위치를 정하고, 짧게 시험 촬영하며 맞추는 방향입니다.',materials:['촬영할 인물·제품·소품 준비','촬영 장소와 배경 준비','카메라를 고정할 방법과 조명 준비'],steps:['카메라 위치와 화면 구도를 맞추세요','빛의 방향을 맞추고 시험 촬영하세요','필요한 동작을 촬영한 뒤 좋은 구간을 고르세요'],task:'원본에서 대상의 위치와 카메라 높이를 확인하고, 조명을 맞춰 같은 행동을 촬영하세요'},
 still:{title:'사진에 확대와 이동을 주기',reason:'장면에 쓸 사진을 먼저 준비하고, 확대·축소·이동을 적용하는 방향입니다.',materials:['장면마다 사용할 사진 준비','사진이 움직일 방향 정하기','사진 위에 넣을 문구 준비'],steps:['화면 비율에 맞는 사진을 배치하세요','확대·축소·이동을 적용하세요','원본과 시작·끝 위치와 길이를 비교하세요'],task:'사진을 준비하고 시작 위치와 끝 위치를 정해 확대·축소 또는 이동을 적용하세요'},
 three:{title:'3D 장면을 만들고 움직임 넣기',reason:'물체·공간·재질과 카메라를 구성한 뒤 장면을 출력하는 방향입니다.',materials:['인물·물체의 3D 소재 준비','배경·재질 참고 이미지 준비','카메라 구도와 움직임 정하기'],steps:['물체와 배경을 배치하세요','재질·빛·카메라를 맞추세요','동작을 만들고 장면을 출력하세요'],task:'3D 물체와 공간을 구성하고 카메라·조명·재질을 맞춰 장면을 출력하세요'},
 draw:{title:'그림을 나눠 애니메이션 만들기',reason:'캐릭터·배경을 따로 준비하고 동작과 표정의 변화를 만드는 방향입니다.',materials:['캐릭터의 모습과 표정 참고 준비','배경과 소품 그림 준비','동작 순서 정하기'],steps:['캐릭터와 배경을 준비하세요','중요한 동작과 표정을 먼저 만드세요','사이 동작과 장면 전환을 보완하세요'],task:'캐릭터와 배경을 따로 준비하고, 중요한 자세와 표정부터 만들어 움직임을 연결하세요'},
 stop:{title:'조금씩 움직이며 사진을 이어 붙이기',reason:'대상을 조금씩 움직여 촬영한 사진을 순서대로 재생하는 방향입니다.',materials:['움직일 모형·소품 준비','고정할 카메라와 일정한 조명 준비','동작 순서 정하기'],steps:['카메라와 조명을 고정하세요','소품을 조금씩 움직이며 촬영하세요','사진을 이어 붙여 속도를 조정하세요'],task:'대상을 조금씩 움직이며 카메라와 조명은 고정해 촬영한 뒤 사진을 이어 붙이세요'},
 screen:{title:'화면을 녹화하고 필요한 부분만 편집하기',reason:'보여줄 화면과 조작 순서를 준비한 뒤 필요한 구간을 녹화하는 방향입니다.',materials:['녹화할 화면과 예시 자료 준비','보여줄 조작 순서 정하기','강조할 위치와 설명 문구 준비'],steps:['보여줄 조작을 연습하세요','화면을 녹화하세요','불필요한 대기를 자르고 필요한 설명을 더하세요'],task:'같은 조작 순서를 녹화한 뒤 대기 시간을 자르고 필요한 위치를 확대하거나 강조하세요'},
 footage:{title:'사용할 영상 소재를 골라 편집하기',reason:'사용 가능한 영상에서 필요한 구간을 골라 원본의 흐름에 맞추는 방향입니다.',materials:['사용할 수 있는 영상 원본 준비','쓸 구간과 순서 정하기','설명 문구 준비'],steps:['필요한 구도와 동작의 구간을 찾으세요','장면 길이와 순서를 맞추세요','전환·자막·소리를 더하세요'],task:'사용 가능한 영상에서 같은 역할의 구간을 골라 장면 길이와 구도를 맞추세요'},
 mixed:{title:'장면마다 방법을 나눠 제작한 뒤 편집하기',reason:'한 가지 방법으로 전부 만들기보다, 아래 장면별 할 일에 맞춰 촬영·이미지·그래픽 작업을 나눕니다.',materials:['장면별로 만들 것과 준비할 소재 정리','인물·제품·배경 참고 자료 준비','사용할 문구와 대본 준비'],steps:['장면별 제작 방법을 확인하세요','같은 방법의 장면끼리 묶어 만드세요','완성한 장면을 순서대로 연결하세요'],task:'컷별 분석에서 화면과 제작 방식을 확인한 뒤 필요한 소재와 작업 방법을 정하세요'},
 unknown:{title:'제작 방법을 먼저 확인하세요',reason:'저장된 결과만으로 제작 경로를 정하기 어렵습니다. 컷별 분석에서 화면과 판정 근거를 먼저 확인하세요.',materials:['참고 영상과 필요한 장면 확인','바꾸고 싶은 인물·제품·문구 정리'],steps:['컷별 분석에서 화면을 확인하세요','제작 방식의 미확인 항목을 검토하세요','제작 방법을 정한 뒤 소재를 준비하세요'],task:'아직 제작 방법을 정할 근거가 부족합니다. 원본 화면과 컷별 판정 근거를 먼저 확인하세요'},
};
export function sceneCategory(shot){return categories[shot.review?.kind||shot.automatic?.kind||shot.label]??'unknown';}
const usable=value=>typeof value==='string'&&value.trim();
export function simpleGuideModel(run){
 const shots=Array.isArray(run.shots)?run.shots:[],seconds=new Map();
 for(const shot of shots){const category=sceneCategory(shot),duration=Math.max(0,(shot.end??0)-(shot.start??0));seconds.set(category,(seconds.get(category)??0)+duration);}
 const ranked=[...seconds].sort((a,b)=>b[1]-a[1]),total=ranked.reduce((n,[,s])=>n+s,0);
 const top=ranked[0],known=top&&top[0]!=='unknown';
 const category=!known?'unknown':top[1]>=total*.6?top[0]:'mixed';
 const route=routes[category],materials=[...route.materials];
 const subtitleCount=shots.flatMap(s=>s.subtitles??[]).length;
 materials.push(subtitleCount?'자막 문구를 검토하고 바꿀 내용 준비':'화면에 넣을 문구가 있으면 따로 준비','직접 녹음하거나 사용할 음악·소리 준비');
 const ready=shots.filter(s=>s.nativeDetail?.review&&Object.values(s.nativeDetail.review.label_probs??{}).some(p=>p>0)).length;
 return {category,...route,materials,steps:[...route.steps,'장면을 원본 순서와 길이에 맞춰 연결하세요','필요한 자막·음악·효과음을 더하고 전체를 확인하세요'],total:shots.length,reviewed:ready,
  needsModel:shots.some(s=>sceneCategory(s)==='ai'),
  scenes:shots.map((shot,index)=>{const type=sceneCategory(shot),review=shot.nativeDetail?.review,rep=review?.replication??{};
   return {index,start:shot.start,end:shot.end,category:type,task:(routes[type]??routes.unknown).task,
    description:review?.description||'',reviewed:!!review&&Object.values(review.label_probs??{}).some(p=>p>0),
    prompts:[{label:'이미지 제작용 프롬프트',text:rep.image_prompt},{label:'영상 제작용 프롬프트',text:rep.video_prompt}].filter(p=>usable(p.text))};
  })};
}
const make=(tag,text='',className)=>{const node=document.createElement(tag);node.textContent=text;if(className)node.className=className;return node;};
const button=(text,fn)=>{const node=make('button',text);node.type='button';node.onclick=fn;return node;};
const time=t=>{const n=Math.round(Math.max(0,Number(t)||0)*100);return `${Math.floor(n/6000)}:${String(Math.floor(n/100)%60).padStart(2,'0')}.${String(n%100).padStart(2,'0')}`;};
export function readableKorean(text,translate=value=>value){
 const value=koreanDisplay(translate(text));if(typeof value!=='string')return '';
 const korean=(value.match(/[가-힣]/g)??[]).length,latin=(value.match(/[a-z]/gi)??[]).length;
 return korean>0&&latin<=korean*2?value:'';
}
export function simpleRemakeGuide(run,{translate=value=>value,onScene=()=>{},onSettings,onTools,onStudio}={}){
 const model=simpleGuideModel(run),root=make('section','','simple-remake-guide');root.id='remake-simple-guide';
 const intro=make('section','','guide-intro');intro.append(make('p','제작 방향','guide-kicker'),make('h3',model.title),make('p',model.reason),make('p',`분석한 ${model.total}개 장면을 바탕으로 정리한 제작 안내입니다. 실제 제작 도구를 확인한 결과는 아닙니다.`,'guide-caption'));
 const actions=make('div','','guide-actions');
 const scenes=make('section','','guide-scene-section');scenes.id='remake-scene-tasks';
 actions.append(button('장면별 할 일 보기',()=>scenes.scrollIntoView({block:'start'})));
 if(model.needsModel&&onSettings)actions.append(button('제작 모델과 바꿀 소재 정하기',onSettings));
 if(onStudio)actions.append(button('프롬프트 작업실 열기',onStudio));
 if(!model.needsModel&&onTools)actions.append(button('초안·조립 도구 보기',onTools));
 intro.append(actions);root.append(intro);
 const middle=make('div','','guide-preparation');
 const prep=make('section'),steps=make('section');prep.append(make('h3','먼저 준비하세요'));const list=make('ul');for(const item of model.materials)list.append(make('li',item));prep.append(list);
 steps.append(make('h3','이 순서로 만드세요'));const order=make('ol');for(const step of model.steps)order.append(make('li',step));steps.append(order);middle.append(prep,steps);root.append(middle);
 scenes.append(make('h3','장면별 할 일'),make('p','장면을 펼치면 준비할 작업과 저장된 프롬프트를 확인할 수 있습니다.','guide-caption'));
 const items=make('div','','guide-scene-list');let shown=0;
 const more=button('다음 장면 보기',()=>appendScenes());
 function appendScenes(){
  for(const scene of model.scenes.slice(shown,shown+12)){
   const detail=make('details','','guide-scene');const heading=make('summary');heading.append(make('span',`장면 ${scene.index+1}`),make('span',`${time(scene.start)} – ${time(scene.end)}`,'guide-scene-time'));detail.append(heading);
   const body=make('div','','guide-scene-body'),description=readableKorean(scene.description,translate);
   if(description)body.append(make('p',description,'guide-scene-description'));
   body.append(make('h4','할 일'),make('p',scene.task));
   if(!scene.reviewed&&run.native)body.append(make('p','이 장면의 AI 검토가 확인되지 않았습니다. 제작 전에 컷별 분석을 확인하세요.','guide-caption'));
   body.append(button('영상에서 이 장면 보기',()=>onScene(scene.index)));
   if(scene.prompts.length){const promptArea=make('details','','guide-prompts');promptArea.append(make('summary','저장된 프롬프트 사용하기'),make('p','제작 도구에 입력할 원문입니다. 영어일 수 있으며 선택한 모델에 맞는 최종 프롬프트인지 확인하세요.','guide-caption'));
    for(const prompt of scene.prompts){const state=make('p','','guide-caption');state.setAttribute('role','status');promptArea.append(make('h4',prompt.label),make('pre',prompt.text),button('프롬프트 복사',async()=>{try{await navigator.clipboard.writeText(prompt.text);state.textContent='복사했습니다';}catch{state.textContent='복사하지 못했습니다. 위 내용을 직접 선택해 복사하세요';}}),state);}body.append(promptArea);
   }else body.append(make('p',scene.category==='ai'?'저장된 제작 프롬프트가 없습니다. 제작 모델과 소재를 정한 뒤 계획을 준비하세요.':'이 장면은 위 작업 순서부터 진행하세요. 저장된 생성 프롬프트는 없습니다.','guide-caption'));
   if(scene.description&&!description){const raw=make('details');raw.append(make('summary','분석 설명 원문'),make('p',scene.description));body.append(raw);}
   detail.append(body);items.append(detail);
  }
  shown=Math.min(shown+12,model.scenes.length);more.hidden=shown>=model.scenes.length;more.textContent=`다음 장면 보기 (${shown}/${model.total})`;
 }
 if(!model.total)items.append(make('p','분석된 장면이 없습니다. 영상을 분석한 뒤 가이드를 확인하세요.'));
 appendScenes();scenes.append(items,more);root.append(scenes);
 if(run.native?.detached)root.append(make('p','백업에 저장된 결과입니다. 제작 설정과 원본 파일을 사용하려면 로컬 분석 결과를 연결하세요.','guide-caption'));
 return root;
}
