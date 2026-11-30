export function koreanDisplay(value){return typeof value==='string'?value.replaceAll('복핵','재검토').replaceAll('복각','재제작'):value;}
export function nativeSubtitleCues(data){
 const valid=c=>typeof c.text==='string'&&c.text.trim()&&Number.isFinite(c.start)&&Number.isFinite(c.end)&&c.start>=0&&c.end>c.start;
 const ocr=(data.packaging?.text_cues??[]).filter(c=>c.kind==='subtitle').map(c=>({start:c.t0,end:c.t1,text:c.text,source:'rea-video',sourceCueId:c.id})).filter(valid);
 if(ocr.length)return ocr;
 return data.speech?.ok?(data.speech.lines??[]).filter(valid).map((c,i)=>({start:c.start,end:c.end,text:c.text,source:'rea-video-asr',sourceCueId:'asr-'+i})):[];
}
export function provenanceLines(native){
 const p=native.provenance,lines=[];
 if(!p)return ['이전 기록에는 문서 전달 추적이 없습니다. 생성된 파일의 존재만으로 AI가 읽었다고 판단하지 않습니다.'];
 const labels={'VIDEO.md':'영상 카드','video/sound.md':'소리','video/look.md':'화면 구성','video/packaging.md':'자막·화면 장식'};
 for(const d of p.documents??[])lines.push(`${labels[d.file]??d.file}: ${{'delivered-current':'현재 내용 전달 확인','delivered-older-content':'수정 전 내용만 전달됨',unverified:'전달 기록 미확인'}[d.status]??'미확인'}`);
 lines.push('문서 전달 기록은 AI의 이해나 판정 정확도를 보증하지 않습니다.');
 lines.push(`원본 검토 명령: ${p.reviewCommandCompleted?'실행 확인':'미확인'} · 결과 반영 명령: ${p.applyReviewCommandCompleted?'실행 확인':'미확인'}`);
 return lines;
}
