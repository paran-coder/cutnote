import {nativeLocalAction,nativeActionHistory,nativePlanFileUrl,cancelNativeJob} from './2026-11-19-native-bridge.mjs?v=0.6.3';
const names={remake:'로컬 초안 영상', 'code-remake':'코드 초안 프로젝트',assemble:'소재 조립 영상'};
const el=(tag,text='')=>{const n=document.createElement(tag);n.textContent=text;return n;};
const button=(text,fn)=>{const b=el('button',text);b.type='button';b.onclick=fn;return b;};
function base64(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onerror=()=>reject(Error('파일 읽기 실패'));reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.readAsDataURL(file);});}
export function localRemakeActions(sourceId,{isCurrent=()=>true,onBusy=()=>{},shots=0}={}){
 const panel=el('details'),state=el('p'),history=el('div'),files=el('div');
 panel.className='local-remake-tools';files.className='local-remake-files';state.className='local-remake-status';state.setAttribute('role','status');
 const summary=el('summary','로컬 재제작 도구');panel.append(summary,el('p','원본 rea-video 명령을 사용자 PC에서 실행합니다. AI 생성이나 유료 서비스 호출은 없습니다. 분석 원본을 보존하고 별도 작업에 저장합니다.'),el('p','로컬 초안: 미완성 컷에 원본을 사용합니다. 코드 초안: 제한된 코드 프로젝트이며 완성 영상이 아닙니다. 소재 조립: 선택한 컷을 MP4로 교체하고 나머지는 원본을 사용합니다.'));
 let controller=null,timer=null,disposed=false,seenConnected=false,refreshing=null,historyKnown=false;const rows=[],active=new Map();
 const current=()=>{if(panel.isConnected)seenConnected=true;if(disposed||!isCurrent()||(seenConnected&&!panel.isConnected)){dispose();return false;}return true;};
 function dispose(){disposed=true;clearTimeout(timer);timer=null;}
 panel.dispose=dispose;
 function lock(){const busy=!!controller||active.size>0||!historyKnown;controls.forEach(b=>b.disabled=busy);controls.at(-1).disabled=false;rows.forEach(r=>{r.number.disabled=r.file.disabled=r.remove.disabled=busy;});}
 function schedule(){clearTimeout(timer);timer=null;if(active.size&&current())timer=setTimeout(()=>{timer=null;void refresh();},1000);}
 const add=button('교체할 MP4 추가',()=>{
  if(rows.length>=30){state.textContent='소재는 최대 30개입니다.';return;}
  const row=el('div'),label=el('label','교체할 컷 번호 '),number=el('input'),file=el('input');number.type='number';number.min='1';number.max=String(shots||100000);number.value=String(rows.length+1);number.setAttribute('aria-label','교체할 컷 번호');file.type='file';file.accept='video/mp4,.mp4';file.setAttribute('aria-label','교체 MP4 파일');label.append(number);row.className='local-remake-file-row';const entry={number,file};const remove=button('소재 제외',()=>{const i=rows.indexOf(entry);if(i>=0)rows.splice(i,1);row.remove();});entry.remove=remove;row.append(label,file,remove);files.append(row);rows.push(entry);
 });
 const stop=button('작업 중단',()=>controller?.abort(Error('사용자가 중단했습니다.')));stop.hidden=true;
 const resultLinks=(id,kind,output)=>{
  const block=el('div');block.append(el('h4',names[kind]??kind));
  const paths=output?.files??[];
  for(const path of paths){const a=el('a',path.split('/').at(-1));a.href=nativePlanFileUrl(id,path);a.target='_blank';a.rel='noopener';block.append(a,el('span',' '));}
  return block;
 };
 async function refresh(){
  if(!current())return false;if(refreshing)return refreshing;
  refreshing=(async()=>{try{const data=await nativeActionHistory(sourceId);if(!current())return false;historyKnown=true;history.replaceChildren();active.clear();
   for(const row of data.actions??[]){const block=el('section');block.append(el('p',`${names[row.kind]??row.kind} · ${{done:'완료',running:'실행 중',failed:'실패',cancelled:'중단',interrupted:'중단',cancelling:'중단 대기'}[row.state]??row.state}`));
    if(['queued','running','cancelling'].includes(row.state)){active.set(row.id,row);const cancel=button(row.state==='cancelling'?'중단 대기 중':'이 작업 중단',async()=>{if(!current()||cancel.disabled)return;cancel.disabled=true;try{await cancelNativeJob(row.id);if(current()){state.textContent='중단 요청을 보냈습니다.';await refresh();}}catch(error){if(current()){state.textContent=error.message;cancel.disabled=false;}}});cancel.disabled=row.state==='cancelling';block.append(cancel);}
    if(row.error)block.append(el('p',row.error));if(row.output?.limitation)block.append(el('p',row.output.limitation));if(row.state==='done')block.append(resultLinks(row.id,row.kind,row.output));history.append(block);}
   return true;
  }catch(error){historyKnown=false;if(current())state.textContent=`작업 상태를 확인하지 못했습니다. 작업 기록 새로고침으로 다시 확인하세요. ${error.message}`;return false;}finally{if(current()){lock();schedule();}}})();
  try{return await refreshing;}finally{refreshing=null;}
 }
 async function run(kind){
  if(controller||active.size||!current())return;
  const confirmed=await refresh();if(!confirmed||controller||active.size||!current())return;
  controller=new AbortController();onBusy(true);controls.forEach(b=>b.disabled=true);rows.forEach(r=>{r.number.disabled=r.file.disabled=r.remove.disabled=true;});stop.hidden=false;state.textContent='로컬 작업 준비 중';
  try{
   const input={};if(kind==='assemble'){
    if(!rows.length)throw Error('교체 MP4를 먼저 추가하세요.');let total=0;
    input.clips=await Promise.all(rows.map(async row=>{const file=row.file.files[0],shot=Number(row.number.value);if(!file||!Number.isInteger(shot)||shot<1||shot>shots)throw Error('컷 번호와 MP4를 확인하세요.');total+=file.size;if(file.size>16*1024*1024||total>32*1024*1024)throw Error('파일당 16 MiB, 전체 32 MiB까지입니다.');return {shot,name:file.name,data:await base64(file)};}));
   }
   controller.signal.throwIfAborted();const result=await nativeLocalAction(sourceId,kind,input,controller.signal,s=>{if(isCurrent())state.textContent=s.phase;});
   if(isCurrent()){state.textContent=result.limitation;await refresh();}
  }catch(error){if(isCurrent())state.textContent=controller.signal.aborted?'중단 요청을 보냈습니다.':error.message;}
  finally{controller=null;onBusy(false);if(current()){lock();stop.hidden=true;void refresh();}}
 }
 const controls=[button('로컬 초안 만들기',()=>run('remake')),button('코드 초안 만들기',()=>run('code-remake')),add,button('선택 소재로 조립',()=>run('assemble')),button('작업 기록 새로고침',refresh)];
 const actions=el('div');actions.className='local-remake-controls';actions.append(...controls,stop);
 panel.append(actions,files,state,history);void refresh();return panel;
}
