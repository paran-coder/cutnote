import {readKoreanSubtitles} from "./2026-11-19-subtitle-ocr.mjs";

export function subtitleEditor(root,save){
  const $=id=>root.querySelector("#"+id);
  const rows=$("subtitle-rows"),status=$("subtitle-status");
  let target,controller,saving=false,previewURL;
  // Fields the form does not show (source, sourceCueId) must survive a save.
  const originals=new WeakMap();
  const limit=(n)=>String(Math.round(n*1000)/1000);

  function row(cue){
    const fieldset=document.createElement("fieldset");
    originals.set(fieldset,cue);
    function field(title,value,fieldType){
      const label=document.createElement("label");label.textContent=title;
      const input=document.createElement(fieldType);
      input.value=value;
      label.append(input);fieldset.append(label);
      return input;
    }
    for(const [title,value] of [["시작 (초)",cue.start],["끝 (초)",cue.end]]){
      const input=field(title,limit(value),"input");
      input.type="number";input.step="0.001";input.required=true;
      input.min=limit(target.shot.start);input.max=limit(target.shot.end);
    }
    const text=field("자막",cue.text,"textarea");
    text.rows=2;text.required=true;text.maxLength=500;
    const remove=document.createElement("button");
    remove.textContent="목록에서 빼기";remove.type="button";
    remove.onclick=()=>fieldset.remove();fieldset.append(remove);
    const seek=document.createElement("button");
    seek.type="button";seek.textContent="영상 위치 보기";
    seek.onclick=()=>{
      const start=fieldset.querySelector("input").valueAsNumber;
      if(Number.isFinite(start)){$("subtitle-preview").currentTime=start;target.seek?.(start);}
    };
    fieldset.append(seek);
    return fieldset;
  }

  function setBusy(value){
    for(const id of ["subtitle-read","subtitle-add","subtitle-save","subtitle-close","subtitle-scope","subtitle-from","subtitle-to"])$(id).disabled=value;
    for(const field of rows.querySelectorAll("fieldset"))field.disabled=value;
    $("subtitle-stop").hidden=!controller;
  }

  $("subtitle-read").onclick=async()=>{
    if(controller||saving)return;
    // Keep edits in the dialog until the user saves them.
    const signal=(controller=new AbortController()).signal;
    setBusy(true);
    status.textContent="한글 모델 준비 중";
    const began=performance.now();
    try{
      const scope=$("subtitle-scope").value;
      const start=scope==="range"?$("subtitle-from").valueAsNumber:target.shot.start;
      const end=scope==="range"?$("subtitle-to").valueAsNumber:target.shot.end;
      if(!Number.isFinite(start)||!Number.isFinite(end)||start<target.shot.start||end>target.shot.end||end<=start)
        throw Error("분석 범위 안에서 시작·끝 시간을 지정하세요.");
      const candidates=await readKoreanSubtitles(target.file,{start,end},(n,total)=>{
        const elapsed=(performance.now()-began)/1000;
        const left=n>0?Math.max(0,Math.round(elapsed*(total-n)/n)):0;
        status.textContent=`자막 분석 ${Math.min(100,Math.round(n/total*100))}% · ${n} / ${total} · 약 ${Math.ceil(left/60)}분 남음`;
      },signal);
      signal.throwIfAborted();
      const occupied=Array.from(rows.querySelectorAll("fieldset"),group=>
        Array.from(group.querySelectorAll("input"),input=>input.valueAsNumber));
      const fresh=candidates.filter(cue=>!occupied.some(([start,end])=>cue.start<end && cue.end>start));
      for(const cue of fresh)rows.append(row(cue));
      status.textContent=fresh.length ? `후보 ${fresh.length}개를 추가했습니다. 문구와 추정 시간을 확인하세요.` :
        candidates.length ? "찾은 후보가 기존 자막 구간과 겹칩니다." : "두 프레임에서 반복 확인된 한글 자막이 없습니다.";
    }catch(error){status.textContent=signal.aborted?"인식을 중단했습니다.":`인식 실패 · ${error.message}`;}
    finally{controller=null;setBusy(false);}
  };
  $("subtitle-stop").onclick=()=>controller?.abort();
  $("subtitle-scope").onchange=()=>{$("subtitle-range-fields").hidden=$("subtitle-scope").value!=="range";};
  $("subtitle-close").onclick=()=>root.close();
  root.addEventListener("cancel",event=>{
    if(controller||saving){event.preventDefault();controller?.abort();}
  });
  root.addEventListener("close",()=>{
    $("subtitle-preview").removeAttribute("src");$("subtitle-preview").load();
    if(previewURL)URL.revokeObjectURL(previewURL);
    previewURL=null;
  });
  $("subtitle-add").onclick=()=>rows.append(row({start:target.shot.start,end:target.shot.end,text:""}));
  $("subtitle-form").onsubmit=async event=>{
    event.preventDefault();
    if(saving||controller)return;
    const cues=Array.from(rows.querySelectorAll("fieldset"),group=>{
      const [start,end]=group.querySelectorAll("input");
      return {...originals.get(group),start:start.valueAsNumber,end:end.valueAsNumber,text:group.querySelector("textarea").value.trim()};
    }).sort((a,b)=>a.start-b.start||a.end-b.end);
    // Overlap is valid: speech and on-screen text are often shown at the same time.
    if(cues.some(cue=>!cue.text||!Number.isFinite(cue.start)||!Number.isFinite(cue.end)
      || cue.start<target.shot.start-.001 || cue.end>target.shot.end+.001 || cue.end<=cue.start)){
      status.textContent="자막 문구를 입력하고, 시작·끝 시간을 표시된 구간 안에서 시작이 끝보다 앞서도록 지정하세요.";
      return;
    }
    const bounded=cues.map(cue=>({...cue,start:Math.max(target.shot.start,cue.start),end:Math.min(target.shot.end,cue.end)}));
    if(bounded.some(cue=>cue.end<=cue.start)){status.textContent="저장할 자막의 길이가 0초입니다.";return;}
    saving=true;setBusy(true);
    try{await save(target,bounded,{
      font:$("subtitle-font").value,size:Number($("subtitle-size").value),color:$("subtitle-color").value,
    });root.close();}
    catch(error){status.textContent=`저장 실패 · ${error.message}`;}
    finally{saving=false;setBusy(false);}
  };
  return function open(value){
    target=value;
    previewURL=URL.createObjectURL(value.file);
    $("subtitle-preview").src=previewURL;
    rows.replaceChildren(...(value.shot.subtitles??[]).map(row));
    status.textContent="";
    $("subtitle-range").textContent=`${value.timeline?"영상 자막 타임라인":"컷 "+(value.index+1)} · ${limit(value.shot.start)}–${limit(value.shot.end)}초`;
    $("subtitle-scope").value="all";
    $("subtitle-from").value=limit(value.shot.start);
    $("subtitle-to").value=limit(value.shot.end);
    $("subtitle-range-fields").hidden=true;
    $("subtitle-font").value=value.style?.font??"Malgun Gothic";
    $("subtitle-size").value=value.style?.size??36;
    $("subtitle-color").value=value.style?.color??"#ffffff";
    $("subtitle-ass-style").hidden=!value.timeline;
    setBusy(false);
    root.showModal();
  };
}
