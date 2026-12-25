// User-review view only. Never overwrites the native engine result or runs AI.
export const classes={'실사':'live_action','AI 영상':'ai_video','3D':'cg_3d','코드 / 모션 그래픽':'code_render','혼합':'mixed','기타':'other','아바타':'avatar','화면 녹화':'screen_capture','정지 이미지 모션':'still_motion','정지 화면':'static_hold','2D 애니메이션':'anim_2d','스톱모션':'stop_motion','영화 / 방송':'film_footage'};
export const reviewLabels={live_action:'실사',ai_video:'AI 영상',cg_3d:'3D',code_render:'코드·템플릿',mixed:'혼합',other:'기타',avatar:'아바타',screen_capture:'화면 녹화',still_motion:'정지 이미지 모션',static_hold:'정지 화면',anim_2d:'2D 애니메이션',stop_motion:'스톱모션',film_footage:'영화·방송',unknown:'미판정'};
export function hasUserReview(run){return !!run.native?.subtitleEdited||(run.shots??[]).some(s=>!!(s.review?.kind||s.review?.camera||s.review?.note));}
export function effectiveProductionMix(run){
 if(!hasUserReview(run))return run.native?.summary?.production_mix??[];
 const durations=new Map();let total=0;
 for(const shot of run.shots??[]){const seconds=Math.max(0,shot.end-shot.start);total+=seconds;const label=classes[shot.review?.kind||shot.automatic?.kind||shot.label]??'unknown';durations.set(label,(durations.get(label)??0)+seconds);}
 return [...durations].map(([label,seconds])=>({label,seconds,ratio:total?seconds/total:0})).sort((a,b)=>b.seconds-a.seconds);
}
export function reviewedView(run){
 const {file,reviewRevision:oldRevision,promptStudio,...data}=run;
 const copy=structuredClone(data);
 copy.sourceDuration=run.sourceDuration??run.native?.source?.duration??run.end??run.duration;
 if(!hasUserReview(run))return copy;
 if(copy.native){
  copy.native.originalSummary=structuredClone(run.native.summary??{});
  const mix=effectiveProductionMix(run);
  copy.native.summary={...(copy.native.summary??{}),production_mix:mix,verdict:'사용자 검토 반영 · '+mix.map(r=>`${reviewLabels[r.label]??r.label} ${Math.round(r.ratio*100)}%`).join(' · ')};
  delete copy.native.summary.confidence;
 }
 for(const shot of copy.shots??[])if(shot.review?.kind)shot.label=shot.review.kind;
 return copy;
}
function canonical(value){
 if(Array.isArray(value))return value.map(canonical);
 if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().filter(k=>value[k]!==undefined).map(k=>[k,canonical(value[k])]));
 return value;
}
export async function captureReview(run){
 const snapshot=reviewedView(run);
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(canonical(snapshot))));
 const revision='sha256:'+Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
 snapshot.reviewRevision=revision;
 snapshot.exportNotice='사용자 검토 반영본 · 리비전 '+revision+' · 원본 엔진 결과와 자산은 별도 보존됩니다.';
 return snapshot;
}
export function completenessText(value){
 if(!value)return '분석 충족 상태 확인 중';
 const count=`AI 검토 ${value.reviewed}/${value.total}컷`;
 if(value.status==='partial')return `부분 분석 결과 · ${count} · 미검토 ${value.unreviewed}컷은 이어서 분석할 수 있습니다`;
 if(value.status==='review-needed')return `분석 결과 확인 필요 · ${count} · 불확실 판정 또는 문서 전달 미확인 항목이 있습니다`;
 return `분석 완료 · ${count}`;
}
