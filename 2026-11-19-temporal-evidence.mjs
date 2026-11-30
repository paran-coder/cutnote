import {ALL_FORMATS,BlobSource,Input,VideoSampleSink} from "./2026-11-19-mediabunny-v1.66.0.mjs";

const WIDTH=96,HEIGHT=64,TILE=12,RADIUS=3;
const median=values=>values.length?[...values].sort((a,b)=>a-b)[Math.floor(values.length/2)]:0;
const round=(value,digits=2)=>Number(value.toFixed(digits));

function luminance(ctx){
  const {data}=ctx.getImageData(0,0,WIDTH,HEIGHT);
  return Uint8Array.from({length:WIDTH*HEIGHT},(_,i)=>{
    const p=i*4;return Math.round(.299*data[p]+.587*data[p+1]+.114*data[p+2]);
  });
}

function difference(a,b){
  let sum=0;
  for(let i=0;i<a.length;i++)sum+=Math.abs(a[i]-b[i]);
  return sum/a.length;
}

function blockCost(a,b,x,y,dx,dy){
  let score=0;
  for(let row=0;row<TILE;row+=2) for(let col=0;col<TILE;col+=2){
    const i=(y+row)*WIDTH+x+col;
    score+=Math.abs(a[i]-b[i+dy*WIDTH+dx]);
  }
  return score;
}

function motion(a,b){
  const votes=[];
  for(let y=RADIUS;y+TILE+RADIUS<=HEIGHT;y+=TILE) for(let x=RADIUS;x+TILE+RADIUS<=WIDTH;x+=TILE){
    const zero=blockCost(a,b,x,y,0,0);
    if(zero<36*3)continue;
    let best=zero,second=Infinity,dx=0,dy=0;
    for(let v=-RADIUS;v<=RADIUS;v++) for(let h=-RADIUS;h<=RADIUS;h++){
      if(!h&&!v)continue;
      const cost=blockCost(a,b,x,y,h,v);
      if(cost<best){second=best;best=cost;dx=h;dy=v;}
      else if(cost<second)second=cost;
    }
    if(best<.65*zero && best<.9*second && Math.abs(dx)<RADIUS && Math.abs(dy)<RADIUS) votes.push([dx,dy]);
  }
  if(votes.length<6)return null;
  const dx=median(votes.map(x=>x[0])),dy=median(votes.map(x=>x[1]));
  const agreeing=votes.filter(x=>x[0]===dx&&x[1]===dy).length;
  if((!dx&&!dy)||agreeing/votes.length<.65)return null;
  return {dx,dy,agreeing,tiles:votes.length};
}

export function summarizeTemporal(differences,movements,frameCount){
  const changes=differences.filter(value=>value>1.1);
  const repeat=differences.length ? (differences.length-changes.length)/differences.length : null;
  const parity=[0,1].map(p=>{
    const frames=differences.filter((_,i)=>i%2===p);
    return frames.length ? frames.filter(x=>x<=1.1).length/frames.length : null;
  });
  return {
    frameCount,
    compared:differences.length,
    repeatedRatio:repeat===null?null:round(repeat),
    alternatingRepeat:differences.length>=12 && Math.abs(parity[0]-parity[1])>=.6,
    medianLumaDifference:differences.length?round(median(differences)):null,
    matchedMotionPairs:movements.length,
    medianMotion:movements.length?{
      x:median(movements.map(m=>m.dx)),y:median(movements.map(m=>m.dy))
    }:null,
  };
}

export function temporalLines(data){
  if(!data?.compared)return ["비교할 연속 프레임이 없습니다."];
  const lines=[
    `유사 프레임 ${Math.round(data.repeatedRatio*100)}% · ${data.compared}쌍 비교`,
    `프레임 간 밝기 차이 중앙값 ${data.medianLumaDifference} / 255`,
    data.matchedMotionPairs
      ? `여러 영역에서 방향이 일치한 이동 ${data.matchedMotionPairs}쌍 · 카메라 움직임 미확정`
      : "여러 영역에서 방향이 일치한 이동을 확인하지 못했습니다.",
  ];
  return lines;
}

export async function measureTemporal(file,start,end,signal){
  const [result]=await measureTemporalCuts(file,[{start,end}],()=>{},signal);
  return result;
}

export async function measureTemporalCuts(file,shots,progress,signal){
  const input=new Input({source:new BlobSource(file), formats:ALL_FORMATS});
  try{
    const track=await input.getPrimaryVideoTrack();
    if(!track||!await track.canDecode())throw Error("이 영상의 프레임을 디코딩할 수 없습니다.");
    const canvas=document.createElement("canvas");canvas.width=WIDTH;canvas.height=HEIGHT;
    const ctx=canvas.getContext("2d",{willReadFrequently:true});
    const sink=new VideoSampleSink(track),results=[];
    for(const {start,end} of shots){
      signal?.throwIfAborted();
      if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<=start)throw Error("유효한 컷 시간 범위가 필요합니다.");
      results.push(await measureCut(sink,ctx,start,end,signal));
      progress(results.length,shots.length);
      await new Promise(resolve=>setTimeout(resolve,0));
    }
    signal?.throwIfAborted();
    return results;
  }finally{input.dispose();}
}

async function measureCut(sink,ctx,start,end,signal){
    const duration=end-start,span=Math.min(.55,duration/4);
    const differences=[],movements=[];
    let frameCount=0;
    for(const portion of [.2,.5,.8]){
      const from=start+duration*portion-span/2;
      let previous=null,pair=0;
      const window=[];
      for await(const sample of sink.samples(from,from+span)){
        try{
          signal?.throwIfAborted();
          sample.draw(ctx,0,0,WIDTH,HEIGHT);
          const current=luminance(ctx);
          if(previous){
            const delta=difference(previous,current);
            window.push(delta);
            if(delta>1.1 && pair%3===0){
              const vote=motion(previous,current);
              if(vote)movements.push(vote);
            }
            pair++;
          }
          frameCount++;
          previous=current;
        }finally{sample.close();}
      }
      differences.push(...window);
      await new Promise(resolve=>setTimeout(resolve,0));
    }
    return summarizeTemporal(differences,movements,frameCount);
}
