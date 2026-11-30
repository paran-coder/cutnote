import {audioText} from "./2026-11-19-audio-levels.mjs";
import {temporalLines} from "./2026-11-19-temporal-evidence.mjs";
import {toSrt} from "./2026-11-19-subtitle-candidates.mjs";
import {runSubtitles,toAss} from "./2026-11-19-subtitle-timeline.mjs";

export function guide(shot) {
  if(shot.nativeDetail&&!shot.review?.kind){
    const replication=shot.nativeDetail.replication;
    const reviewed=shot.nativeDetail.review?.replication;
    const labels={"AI 영상":"원본 판정은 AI 영상 추정입니다. 생성 단위와 참조 프레임은 원본 보고서의 복제 계획을 확인하세요.","실사":"원본 보고서의 촬영 구도·조명·소재 계획을 기준으로 준비합니다.","3D":"원본 보고서의 장면·카메라·재질 계획을 기준으로 렌더링합니다.","코드 / 모션 그래픽":"원본 보고서의 요소별 배치와 등장·퇴장 시점을 기준으로 구현합니다.","영화 / 방송":"기존 영화·방송 소재를 사용하는 컷입니다. 사용할 수 있는 원본 소재에서 해당 구간을 찾아 같은 구도와 길이로 편집합니다.","정지 이미지 모션":"한 장의 이미지를 준비하고 원본에서 측정한 확대·축소와 이동을 적용합니다.","정지 화면":"기준 이미지를 같은 시간 동안 유지하고 원본의 자막·그래픽을 배치합니다."};
    const note=/[가-힣]/.test(replication?.note??"")?replication.note:labels[shot.automatic?.kind]||"원본 보고서의 해당 컷 복제 계획을 확인하세요.";
    const local=replication?.local;
    const motion=local?`측정된 이미지 이동 · 초당 확대 변화 ${local.zoom_per_s??0} · 초당 이동 ${local.pan_px_per_s??0}px · 방향 ${local.pan_dir_deg??0}° · 분석 폭 ${local.analysis_width??480}px 기준`:'';
    return [note,!reviewed?.video_prompt?shot.nativeDetail.review?.description:'',motion,reviewed?.image_prompt,reviewed?.video_prompt].filter(Boolean).join("\n\n");
  }
  const kind=shot.review?.kind || shot.automatic?.kind || shot.label;
  const routes={
    "실사":"촬영 구도와 조명을 정리하고 같은 길이로 촬영합니다.",
    "AI 영상":"시작·끝 프레임과 필요한 인물·장소 레퍼런스를 정리한 뒤 생성 구간을 계획합니다.",
    "3D":"장면 오브젝트, 카메라 경로와 키프레임을 정리해 렌더링합니다.",
    "코드 / 모션 그래픽":"레이아웃과 요소별 등장·퇴장 타이밍을 정리해 코드로 재현합니다.",
    "혼합":"컷 안의 실사·생성·그래픽 레이어를 확인한 뒤 각각 준비합니다."
  };
  return [routes[kind]||shot.route,shot.review?.camera && "카메라 "+shot.review.camera].filter(Boolean).join(" ");
}

function crc32(data) {
  let crc=-1;
  for(const byte of data) {
    crc^=byte;
    for(let i=0;i<8;i++) crc=(crc>>>1)^((crc&1)?0xedb88320:0);
  }
  return (crc^-1)>>>0;
}

function zip(files) {
  const encoder=new TextEncoder(),parts=[],directory=[];
  let offset=0,dirSize=0;
  for(const [path,text] of Object.entries(files)) {
    const name=encoder.encode(path),data=encoder.encode(text),crc=crc32(data);
    const local=new DataView(new ArrayBuffer(30)),entry=new DataView(new ArrayBuffer(46));
    local.setUint32(0,0x04034b50,true);local.setUint16(4,20,true);
    local.setUint32(14,crc,true);local.setUint32(18,data.length,true);local.setUint32(22,data.length,true);local.setUint16(26,name.length,true);
    entry.setUint32(0,0x02014b50,true);entry.setUint16(4,20,true);entry.setUint16(6,20,true);
    entry.setUint32(16,crc,true);entry.setUint32(20,data.length,true);entry.setUint32(24,data.length,true);
    entry.setUint16(28,name.length,true);entry.setUint32(42,offset,true);
    parts.push(local.buffer,name,data);directory.push(entry.buffer,name);
    offset+=30+name.length+data.length;dirSize+=46+name.length;
  }
  const footer=new DataView(new ArrayBuffer(22)),count=directory.length/2;
  if(count>65535 || offset+dirSize>0xffffffff) throw Error("내보낼 컷이 ZIP 크기 한도를 초과했습니다.");
  footer.setUint32(0,0x06054b50,true);footer.setUint16(8,count,true);footer.setUint16(10,count,true);
  footer.setUint32(12,dirSize,true);footer.setUint32(16,offset,true);
  return new Blob([...parts,...directory,footer.buffer],{type:"application/zip"});
}

export const markdownText=value=>String(value??"").replace(/[\r\n\t]+/g," ")
  .replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")
  .replace(/[\\[\]!`*]/g,"\\$&");
const single=value=>markdownText(value).replace(/\|/g,"/");
const number=index=>String(index+1).padStart(2,"0");
export function packageVideo(run,{reviewSnapshot}={}) {
  const source=single(run.name);
  const slug=source.toLowerCase().replace(/[^a-z0-9]+/g,"-").slice(0,64).replace(/^-+|-+$/g,"") || "cutnote";
  const files={};
  if(reviewSnapshot)files["user-review.json"]=JSON.stringify(reviewSnapshot,null,2);
  const timeline=[];
  run.shots.forEach((shot,index)=>{
    const id=number(index),time=`${shot.start.toFixed(3)}-${shot.end.toFixed(3)}`;
    const path=`video/shots/${id}.md`;
    const labels={"실사":"live_action","AI 영상":"ai_video","3D":"cg_3d","코드 / 모션 그래픽":"code_render"};
    const made=labels[shot.review?.kind || shot.automatic?.kind] || "";
    const summary=made ? ` | made~ ${single(made)}` : " | flag needs review";
    timeline.push(`#${id} ${time}${summary} | remake ${single(guide(shot))}`);
    const body=`# 컷 ${id}\n\n- 구간 ${time}초\n- 측정 ${single(shot.evidence)}\n- 자동 추정 ${single(shot.automatic?.kind || "판정 보류")}\n- 사용자 판정 ${single(shot.review?.kind || "없음")}\n- 카메라 ${single(shot.review?.camera || "없음")}\n- 검토 메모 ${single(shot.review?.note || "없음")}\n- 리메이크 ${single(guide(shot))}\n\n${(shot.automatic?.evidence??[]).map(x=>"- "+single(x)).join("\n")}\n`;
    const audio=shot.audio ? `\n- ${audioText(shot.audio)}\n` : "";
    const temporal=shot.temporal ? "\n## 연속 프레임 관찰\n\n"+temporalLines(shot.temporal).map(line=>"- "+line).join("\n")+"\n" : "";
    const captions=shot.subtitles?.length ? "\n## 자막\n\n"+shot.subtitles.map(cue=>
      `- ${cue.start.toFixed(3)}–${cue.end.toFixed(3)}초 · ${single(cue.text)}`).join("\n")+"\n" : "";
    files[path]=`---\nvideomd: 1\npart: shot\nshot: ${index+1}\ntime: [${shot.start}, ${shot.end}]\ntokens: ${body.length+audio.length+temporal.length+captions.length}\n---\n\n${body}${audio}${temporal}${captions}`;
  });
  files["video/timeline.md"]=`---\nvideomd: 1\npart: timeline\ntokens: ${timeline.join("\n").length}\nshots: ${run.shots.length}\n---\n\n# 타임라인\n\n\`\`\`videomd-timeline\n${timeline.join("\n")}\n\`\`\`\n`;
  const cues=runSubtitles(run),srt=toSrt(cues);
  if(srt){files["subtitles.srt"]=srt;files["subtitles.ass"]=toAss(cues,run.subtitleStyle);}
  const summary=[run.exportNotice,run.native?.summary?.verdict,run.native?.story?.summary].filter(Boolean).map(markdownText).join("\n\n");
  files["VIDEO.md"]=`---\nvideomd: 1\nname: ${slug}\ndescription: 컷 측정과 제작 방식 검토 결과\nsource:\n  file: ${JSON.stringify(source || "video")}\n  duration: ${run.sourceDuration ?? run.end ?? run.duration}\nshots: ${run.shots.length}\nlang: ko\n---\n\n# ${source}\n\n- 분석 분량 ${run.duration.toFixed(2)}초\n- 컷 ${run.shots.length}개\n\n${summary?summary+"\n\n":""}## 파일 지도\n\n\`\`\`videomd-map\nvideo/timeline.md | - | 컷별 시간 및 가이드\nvideo/shots/*.md | - | 개별 컷의 측정과 검토\n\`\`\`\n`;
  return zip(files);
}
