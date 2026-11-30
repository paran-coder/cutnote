import {ALL_FORMATS,BlobSource,Input,VideoSampleSink} from "./2026-11-19-mediabunny-v1.66.0.mjs";
import {captionStream} from "./2026-11-19-subtitle-candidates.mjs";

const assets=new URL("./2026-11-19-ocr-assets/",import.meta.url);

function interruptible(promise,signal,deadline) {
  return new Promise((resolve,reject)=>{
    const finish=(settle,value)=>{
      clearTimeout(time);
      signal.removeEventListener("abort",abort);
      settle(value);
    };
    const abort=()=>finish(reject,signal.reason);
    const time=setTimeout(()=>finish(reject,new Error("자막 인식 응답 시간이 초과됐습니다.")),deadline);
    signal.addEventListener("abort",abort,{once:true});
    promise.then(value=>finish(resolve,value),error=>finish(reject,error));
    if(signal.aborted)abort();
  });
}

function highContrast(context,width,height) {
  const image=context.getImageData(0,0,width,height);
  let packed="",byte=0,bits=0;
  for(let i=0;i<image.data.length;i+=4){
    const value=.299*image.data[i]+.587*image.data[i+1]+.114*image.data[i+2]<145?255:0;
    image.data[i]=image.data[i+1]=image.data[i+2]=value;
    byte=(byte<<1)|Number(value===255);
    if(++bits===8){packed+=String.fromCharCode(byte);byte=0;bits=0;}
  }
  if(bits)packed+=String.fromCharCode(byte<<(8-bits));
  context.putImageData(image,0,0);
  return width+"x"+height+":"+packed;
}

export async function readKoreanSubtitles(file,shot,progress,signal) {
  signal.throwIfAborted();
  const input=new Input({source:new BlobSource(file),formats:ALL_FORMATS});
  let worker,initializing;
  try{
    const track=await input.getPrimaryVideoTrack();
    if(!track||!await track.canDecode())throw Error("브라우저에서 이 영상의 프레임을 읽을 수 없습니다.");
    const {default:Tesseract}=await import("./2026-11-19-ocr-assets/2026-11-19-tesseract-v6.0.1.mjs");
    signal.throwIfAborted();
    initializing=Tesseract.createWorker("kor",Tesseract.OEM.LSTM_ONLY,{
      workerPath:new URL("2026-11-19-tesseract-worker.js",assets).href,
      langPath:assets.href,corePath:assets.href,workerBlobURL:false,cacheMethod:"none",
    });
    worker=await interruptible(initializing,signal,30000);
    await interruptible(worker.setParameters({tessedit_pageseg_mode:Tesseract.PSM.SINGLE_LINE}),signal,10000);
    const interval=Math.min(.5,(shot.end-shot.start)/3);
    function* times(){
      for(let n=0;;n++){
        const time=shot.start+(n+.5)*interval;
        if(time>=shot.end)break;
        yield time;
      }
    }
    const total=Math.ceil((shot.end-shot.start)/interval),timeIterator=times();
    const canvas=document.createElement("canvas"),context=canvas.getContext("2d",{willReadFrequently:true});
    const captions=captionStream(shot.start,shot.end,interval);
    const cache=new Map();
    let completed=0,recognized=0,cacheHits=0;
    for await(const sample of new VideoSampleSink(track).samplesAtTimestamps(times())){
      const time=timeIterator.next().value;
      try{
        signal.throwIfAborted();
        if(!sample){captions.add({time,text:"",score:0});continue;}
        const width=sample.displayWidth,height=sample.displayHeight,crop=Math.round(height*.27);
        canvas.width=960;canvas.height=Math.round(crop*960/width);
        sample.draw(context,0,height-crop,width,crop,0,0,canvas.width,canvas.height);
        const signature=highContrast(context,canvas.width,canvas.height);
        let data=cache.get(signature);
        if(data){cacheHits++;cache.delete(signature);}
        else{
          const result=await interruptible(worker.recognize(canvas),signal,20000);
          data={text:result.data.text.trim(),confidence:result.data.confidence};
          recognized++;
        }
        cache.set(signature,data);
        if(cache.size>128)cache.delete(cache.keys().next().value);
        captions.add({time,text:data.text,score:data.confidence});
      }finally{
        sample?.close();progress(++completed,total,{recognized,cacheHits,time});
        if(completed%8===0)await new Promise(resolve=>setTimeout(resolve,0));
      }
    }
    signal.throwIfAborted();
    return captions.finish();
  }finally{
    input.dispose();
    if(worker)await worker.terminate();
    else if(initializing)void initializing.then(value=>value.terminate()).catch(()=>{});
  }
}
