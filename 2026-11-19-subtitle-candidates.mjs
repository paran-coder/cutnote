const tidy=text=>text.normalize("NFC").trim().replace(/\s+/g," ");
const key=text=>text.replace(/[^\p{L}\p{N}]/gu,"");

export function captionCandidates(samples,start,end,interval){
  const stream=captionStream(start,end,interval);
  for(const sample of samples)stream.add(sample);
  return stream.finish();
}

export function captionStream(start,end,interval){
  const cues=[];
  let prior=null;
  function add(sample){
    const text=tidy(sample.text),id=key(text);
    if(sample.score<70 || (text.match(/[가-힣]/g)?.length??0)<2) {prior=null;return;}
    if(prior && prior.id===id && sample.time-prior.last<=interval*1.25){
      prior.last=sample.time;prior.count++;
      if(sample.score>prior.score){prior.text=text;prior.score=sample.score;}
      return;
    }
    prior={id,text,score:sample.score,first:sample.time,last:sample.time,count:1};
    cues.push(prior);
  }
  function finish(){return cues.filter(c=>c.count>=2).map(c=>({
    start:Math.max(start,c.first-interval/2),end:Math.min(end,c.last+interval/2),text:c.text,samples:c.count,
  }));}
  return {add,finish};
}

function stamp(seconds){
  const ms=Math.round(seconds*1000);
  const hh=Math.floor(ms/3600000),mm=Math.floor(ms/60000)%60,ss=Math.floor(ms/1000)%60;
  return [hh,mm,ss].map(n=>String(n).padStart(2,"0")).join(":")+","+String(ms%1000).padStart(3,"0");
}

export function toSrt(cues){
  return cues.map((c,index)=>`${index+1}\n${stamp(c.start)} --> ${stamp(c.end)}\n${c.text}\n`).join("\n");
}
