import {ALL_FORMATS, BlobSource, Input, VideoSampleSink} from "./2026-11-19-mediabunny-v1.66.0.mjs";

function measure(data,width,height) {
  const palette=new Uint32Array(4096);
  let flat=0,edges=0,axis=0;
  const total=(width-1)*(height-1);
  for(let y=0;y<height-1;y++) for(let x=0;x<width-1;x++) {
    const i=(y*width+x)*4;
    palette[(data[i]>>4)*256+(data[i+1]>>4)*16+(data[i+2]>>4)]++;
    let dx=0,dy=0;
    for(let c=0;c<3;c++) {
      dx+=Math.abs(data[i+c]-data[i+4+c]);
      dy+=Math.abs(data[i+c]-data[i+width*4+c]);
    }
    if(dx+dy<=9) flat++;
    if(dx+dy>72) {edges++;if(Math.min(dx,dy)*4<Math.max(dx,dy))axis++;}
  }
  let pixels=0,colors=0;
  palette.sort();
  for(let i=palette.length-1;pixels<total*.95;i--) {pixels+=palette[i];colors++;}
  return {flat:flat/total,colors,axis:edges?axis/edges:0,density:edges/total};
}

export function inferProduction(frames) {
  if(frames.length<3) return {kind:"",evidence:["비교할 프레임이 충분하지 않습니다."]};
  const evidence=frames.map(({flat,colors,axis})=>
    `평탄한 픽셀 ${Math.round(flat*100)}% · 색상 구간 ${colors}개 · 수평·수직 우세 엣지 ${Math.round(axis*100)}%`);
  const graphic=frames.every(x=>x.flat>=.70 && x.colors<=50 && x.axis>=.55 && x.density>=.025);
  return {kind:graphic?"코드 / 모션 그래픽":"",evidence};
}

export async function estimateProduction(file,shots,progress,signal) {
  const input=new Input({source:new BlobSource(file),formats:ALL_FORMATS});
  try {
    const track=await input.getPrimaryVideoTrack();
    if(!track || !await track.canDecode()) throw new Error("이 브라우저에서 영상 프레임을 디코딩할 수 없습니다.");
    const canvas=document.createElement("canvas");
    canvas.width=160;canvas.height=90;
    const ctx=canvas.getContext("2d",{willReadFrequently:true});
    const results=[];
    const times=shots.flatMap(({start,end})=>[.15,.5,.85].map(t=>start+(end-start)*t));
    let index=0,measured=[];
    for await(const sample of new VideoSampleSink(track).samplesAtTimestamps(times)) {
      try {
        signal?.throwIfAborted();
        if(sample) {
          sample.draw(ctx,0,0,160,90);
          measured.push(measure(ctx.getImageData(0,0,160,90).data,160,90));
        }
      } finally { sample?.close(); }
      if(++index%3===0) {
        results.push(inferProduction(measured));measured=[];
        if(results.length%8===0){progress(results.length,shots.length);await new Promise(resolve=>setTimeout(resolve,0));}
      }
    }
    signal?.throwIfAborted();
    if(results.length!==shots.length) throw new Error("일부 컷의 프레임을 읽지 못했습니다.");
    return results;
  } finally {input.dispose();}
}
