const names={survey:'영상 조사',decompose:'컷·영상·소리 측정',review:'AI 검토 자료 준비','apply-review':'AI 검토 반영',summary:'요약 확인'};
export function analysisProgress(status,now=Date.now()){
  if(!['running','cancelling'].includes(status.state))return status.phase||status.error||'작업 종료';
  if(status.state==='cancelling')return '중단 요청 · 실행 종료 대기';
  const command=status.command, d=status.diagnostics;
  let label=command?.event==='start'?(names[command.command]??status.phase):status.phase;
  const message=d?.progress?.message||'';
  if(command?.event==='start'&&d?.progress?.command===command.command&&Date.parse(d.progress.at)>=Date.parse(command.at)){
    const shot=message.match(/shot_(\d+)/i);
    if(shot)label+=' · 컷 '+Number(shot[1])+(Number.isInteger(d.totalShots)?' / '+d.totalShots:'');
    else if(message.includes('transcribing speech'))label+=' · 음성 인식';
    else if(message.includes('separating stems'))label+=' · 보컬·음악 분리';
    else if(message.includes('packaging layer:'))label+=' · 자막·화면 장식';
  }
  const failures=d?.failures??[];
  const last=failures.at(-1);
  if(last&&command?.event==='start'&&last.command===command.command&&Date.parse(last.at)<=Date.parse(command.at))label+=' · 실패 후 재시도';
  else if(last&&Date.parse(last.at)>=Date.parse(command?.at??0))label+=' · 직전 명령 실패';
  if(command?.command==='survey'&&(d?.attempts?.survey??0)>1)label+=' · 조사 '+d.attempts.survey+'회차';
  const at=Date.parse(d?.progress?.at??command?.at);
  if(Number.isFinite(at)&&now-at>=60000)label+=' · 최근 출력 '+Math.floor((now-at)/60000)+'분 전 (진행 확인 중)';
  if(last)label+=' · 오류: '+(last.error?.trim().split('\n').filter(Boolean).at(-1)?.slice(0,220)||'종료 코드 '+last.exit);
  return label||'AI 응답 대기';
}
