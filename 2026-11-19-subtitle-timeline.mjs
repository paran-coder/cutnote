import {toSrt} from "./2026-11-19-subtitle-candidates.mjs";

export function mergeSubtitles(cues){
  const sorted=cues.map(c=>({...c})).sort((a,b)=>String(a.sourceCueId??a.text).localeCompare(String(b.sourceCueId??b.text))||a.start-b.start||a.end-b.end);
  const merged=[];
  for(const cue of sorted){
    const prior=merged.at(-1);
    if(prior && prior.text===cue.text && prior.sourceCueId===cue.sourceCueId && cue.start<=prior.end+.001) prior.end=Math.max(prior.end,cue.end);
    else merged.push(cue);
  }
  return merged.sort((a,b)=>a.start-b.start||a.end-b.end);
}

export function runSubtitles(run){
  return mergeSubtitles(run.shots.flatMap(shot=>shot.subtitles??[]));
}

export function splitSubtitles(shots,cues){
  return shots.map(shot=>cues.filter(c=>c.start<shot.end&&c.end>shot.start)
    .map(c=>({...c,start:Math.max(shot.start,c.start),end:Math.min(shot.end,c.end)})));
}

function stamp(seconds){
  const centiseconds=Math.round(seconds*100);
  const hour=Math.floor(centiseconds/360000);
  const minute=Math.floor(centiseconds/6000)%60;
  const second=Math.floor(centiseconds/100)%60;
  return hour+":"+String(minute).padStart(2,"0")+":"+String(second).padStart(2,"0")+"."+String(centiseconds%100).padStart(2,"0");
}

export function subtitleStyle(style={}){
  const allowed=["Malgun Gothic","Arial","sans-serif"];
  return {
    font:allowed.includes(style.font)?style.font:"Malgun Gothic",
    size:Number.isFinite(Number(style.size))?Math.min(96,Math.max(12,Number(style.size))):36,
    color:/^#[a-f0-9]{6}$/i.test(style.color)?style.color:"#ffffff",
  };
}

export function toAss(cues,style){
  const {font,size,color}=subtitleStyle(style);
  const hex=color.slice(1);
  const assColor="&H00"+hex.slice(4,6)+hex.slice(2,4)+hex.slice(0,2);
  const clean=text=>text.replace(/\\/g,"＼").replace(/{/g,"｛").replace(/}/g,"｝").replace(/\r?\n/g,"\\N");
  const lines=cues.map(c=>`Dialogue: 0,${stamp(c.start)},${stamp(c.end)},Default,,0,0,0,,${clean(c.text)}`);
  return `[Script Info]
ScriptType: v4.00+
PlayResX: 1280
PlayResY: 720
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,${font},${size},${assColor},&H000000FF,&H00000000,&H80000000,0,0,0,0,100,100,0,0,1,2,0,2,40,40,40,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${lines.join("\n")}
`;
}

export {toSrt};

