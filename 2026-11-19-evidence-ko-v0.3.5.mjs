// Korean presentation of known upstream measurement templates; original text is retained.
export function evidenceKo(value){
  const s=String(value??'');
  if(/[가-힣]/.test(s))return s.replace(/\[AI assistant review\]/g,'AI 시각 검토 ·');
  let m;
  if((m=s.match(/^(\d+)% of adjacent frames are exact duplicates/)))return `인접 프레임 ${m[1]}%가 동일합니다. 배경 유지·국소 움직임 패턴으로, 이 수치만으로 제작 방식을 확정할 수 없습니다.`;
  if((m=s.match(/Low-light shot: (\d+)%.*flat blocks cover only (\d+)%/)))return `저조도 화면: ${m[1]}%가 검정에 가깝고, 밝은 영역의 평탄 블록은 ${m[2]}%입니다. 어두운 영역을 렌더링 질감의 확정 근거로 세지 않습니다.`;
  if((m=s.match(/Photographic texture: noise σ=([\d.]+), (\d+) colours, (\d+)% flat blocks/)))return `질감 측정: 노이즈 σ=${m[1]}, 색상 ${m[2]}개, 평탄 블록 ${m[3]}%.`;
  if((m=s.match(/Duplicate frames follow a ([\d→]+) pattern \((\d+)%/)))return `중복 프레임은 ${m[1]} 변환 패턴(${m[2]}%)입니다. AI 영상·3D·영화 소스에서 모두 나타날 수 있습니다.`;
  if((m=s.match(/(\d+)% of sampled frames show a frontal face on a fixed camera/)))return `표본 프레임 ${m[1]}%에서 고정 구도의 정면 얼굴이 검출됐습니다.${s.includes('voice on the audio track')?' 오디오의 음성 신호도 검출됐습니다.':''}`;
  if(s.startsWith('Live action / stop motion or AI, to confirm'))return '실사·스톱모션·AI 영상 구분이 불확실합니다. AIGC 표시가 없고, 원본 프레임률 흔적만으로 출처를 확정할 수 없습니다.';
  return null;
}
