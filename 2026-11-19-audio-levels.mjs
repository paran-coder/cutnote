import {ALL_FORMATS, AudioSampleSink, BlobSource, Input} from "./2026-11-19-mediabunny-v1.66.0.mjs";

export async function measureAudio(file, shots, progress, signal) {
  const input=new Input({source:new BlobSource(file),formats:ALL_FORMATS});
  try {
    const track=await input.getPrimaryAudioTrack();
    if(!track) return shots.map(()=>({status:"no-track"}));
    if(!await track.canDecode()) throw Error("이 브라우저에서 오디오 코덱을 읽을 수 없습니다.");
    const levels=shots.map(()=>({peak:0,squares:0,count:0}));
    let index=0,blocks=0;
    for await(const sample of new AudioSampleSink(track).samples(shots[0].start,shots.at(-1).end)) {
      try {
        signal.throwIfAborted();
        const {timestamp,sampleRate,numberOfChannels,numberOfFrames}=sample;
        const samples=new Float32Array(numberOfFrames*numberOfChannels);
        sample.copyTo(samples,{planeIndex:0,format:"f32"});
        for(let frame=0;frame<numberOfFrames;frame++) {
          const time=timestamp+frame/sampleRate;
          while(index<shots.length && time>=shots[index].end) index++;
          if(index===shots.length) break;
          if(time<shots[index].start) continue;
          const level=levels[index];
          for(let channel=0;channel<numberOfChannels;channel++) {
            const value=samples[frame*numberOfChannels+channel];
            level.peak=Math.max(level.peak,Math.abs(value));
            level.squares+=value*value;
            level.count++;
          }
        }
      } finally {sample.close();}
      if(++blocks%96===0) {progress(index,shots.length);await new Promise(resolve=>setTimeout(resolve,0));}
    }
    signal.throwIfAborted();
    const db=x=>x>0 ? Math.round(200*Math.log10(x))/10 : null;
    return levels.map(x=>x.count ? {status:"measured",peak:db(x.peak),rms:db(Math.sqrt(x.squares/x.count))} : {status:"no-samples"});
  } finally {input.dispose();}
}

export function audioText(audio) {
  if(!audio) return "";
  if(audio.status==="no-track") return "오디오 트랙 없음";
  if(audio.status==="no-samples") return "이 구간에 측정한 오디오 없음";
  const format=x=>Number.isFinite(x)?`${x} dBFS`:"무음";
  return `오디오 레벨 · RMS ${format(audio.rms)} · 피크 ${format(audio.peak)}`;
}
