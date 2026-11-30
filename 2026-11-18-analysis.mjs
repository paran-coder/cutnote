import {ALL_FORMATS, BlobSource, Input, VideoSampleSink} from "./2026-11-19-mediabunny-v1.66.0.mjs";
import {boundaryAt} from "./2026-11-19-cut-rules.mjs";
import {gradualAt} from "./2026-11-19-gradual-transitions.mjs";
const once = (video, event, signal) => new Promise((resolve,reject) => {
  const listeners = new AbortController();
  const finish = error => {
    listeners.abort();
    signal?.removeEventListener("abort", abort);
    if (error) reject(error);
    else resolve();
  };
  const abort = () => finish(signal.reason);
  if (signal?.aborted) { abort(); return; }
  signal?.addEventListener("abort",abort,{once:true});
  video.addEventListener(event, () => finish(), {once:true,signal:listeners.signal});
  video.addEventListener("error", () => finish(new Error("브라우저에서 영상 코덱을 읽을 수 없습니다.")), {once:true,signal:listeners.signal});
});

function* timestamps(start,end,fps) {
  for (let index=0; ; index++) {
    const time = start+(index+.5)/fps;
    if (time>=end) break;
    yield time;
  }
}

async function* seekFrames(video,start,end,fps,signal) {
  for (const time of timestamps(start,end,fps)) {
    signal?.throwIfAborted();
    const seeked = once(video,"seeked",signal);
    video.currentTime = time;
    await seeked;
    yield video;
  }
}

export async function analyze(file, fps, progress, {start=0,end,signal,forceSeek=false}={}) {
  const video = document.createElement("video");
  const url = URL.createObjectURL(file);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", {willReadFrequently:true});
  const started = performance.now();
  let source;
  try {
    const ready = once(video, "loadedmetadata", signal);
    video.src = url;
    await ready;
    const duration = video.duration;
    end ??= duration;
    if (!Number.isFinite(duration) || !Number.isFinite(start) || !Number.isFinite(end)
        || start<0 || end>duration || end-start<=.5/fps) throw new Error("영상 길이 안에서 유효한 분석 구간을 지정하세요.");
    let track;
    if (!forceSeek && typeof VideoDecoder !== "undefined") {
      source = new Input({source:new BlobSource(file),formats:ALL_FORMATS});
      try {
        const candidate = await source.getPrimaryVideoTrack();
        if (candidate && await candidate.canDecode()) track = candidate;
      } catch {
        signal?.throwIfAborted();
      }
    }
    signal?.throwIfAborted();
    canvas.width = 96;
    canvas.height = Math.round(96 * video.videoHeight / video.videoWidth);

    const records = [];
    const cuts = [];
    const radius = Math.max(6,Math.round(fps*.5));
    const gradualWindows = [.12,.20,.40].map(seconds=>Math.round(seconds*fps));
    const lookaround = Math.max(radius,2*gradualWindows.at(-1));
    const gradualStride = Math.max(1,Math.round(fps/20));
    const shortGap = Math.round(.12*fps)/fps;
    let previous;
    let i = 0;
    let candidate = 1;
    let highestChange = 0;
    function consider() {
      const measured = records[candidate];
      const last = cuts.at(-1);
      const hard = boundaryAt(records,candidate,radius);
      const weakNeighbor = last && last.kind==="cut" && last.score<.12;
      const gradual = (!hard || hard.score<.12) && Math.round((measured.time-start)*fps)%gradualStride===0
        && (!last || measured.time-last.time>=.8 || weakNeighbor)
        ? gradualAt(records,candidate,gradualWindows,canvas.width) : null;
      const current = gradual ?? hard;
      candidate++;
      if (candidate>lookaround+1) { records.shift(); candidate--; }
      if (!current || end-current.time<.35) {
        highestChange=Math.max(highestChange,measured.changed);
        return;
      }
      if (gradual && weakNeighbor && current.time-last.time<.35) {
        cuts[cuts.length-1]=current;
        highestChange=0;
        return;
      }
      if (last?.reviewNeeded && hard?.kind==="cut" && measured.pixelDifference<.10 && hard.time-last.time<.35) return;
      const gap=current.time-(last?.time ?? start);
      if (gap>=.35 || (gap+1e-9>=shortGap && current.strength>=.35 && (!last || last.strength>=.35) && highestChange<.3)) {
        cuts.push(current);
        highestChange=0;
      } else if (last && current.strength>last.strength && current.time-(cuts.at(-2)?.time ?? start)+1e-9>=shortGap) {
        cuts[cuts.length-1]=current;
        highestChange=0;
      } else highestChange=Math.max(highestChange,measured.changed);
    }
    const mode = track ? "sequential" : "seek";
    const frames = track
      ? new VideoSampleSink(track).samplesAtTimestamps(timestamps(start,end,fps))
      : seekFrames(video,start,end,fps,signal);
    for await (const frame of frames) {
      try {
        signal?.throwIfAborted();
        if (track) {
          if (!frame) { i++; continue; }
          frame.draw(ctx,0,0,canvas.width,canvas.height);
        } else ctx.drawImage(frame,0,0,canvas.width,canvas.height);
      } finally {
        if (track) frame?.close();
      }
      const pixels = ctx.getImageData(0,0,canvas.width,canvas.height).data;
      const gray = new Uint8Array(pixels.length/4);
      const hist = new Float32Array(256);
      let sum = 0, squares = 0;
      for (let n=0;n<gray.length;n++) {
        const r=pixels[4*n], g=pixels[4*n+1], b=pixels[4*n+2];
        const max=Math.max(r,g,b), min=Math.min(r,g,b), delta=max-min;
        const hue = !delta ? 0 : max===r ? (g-b)/delta : max===g ? 2+(b-r)/delta : 4+(r-g)/delta;
        const h=Math.floor(((hue+6)%6)*16/6);
        const s=max ? Math.min(3,Math.floor(delta*4/max)) : 0;
        hist[h*16+s*4+Math.floor(max/64)]++;
        const value=Math.round(0.299*r+0.587*g+0.114*b);
        gray[n]=value;
        sum+=value;
        squares+=value*value;
      }
      const std=Math.sqrt(Math.max(0,squares/gray.length-(sum/gray.length)**2));
      let diff=0, changed=0, overlap=0;
      if(previous) {
        const threshold=Math.max(6,0.35*Math.min(std,previous.std));
        for(let n=0;n<gray.length;n++) {
          const d=Math.abs(gray[n]-previous.gray[n]);
          diff+=d;
          changed+=Number(d>threshold);
        }
        for(let n=0;n<hist.length;n++) overlap+=Math.sqrt(hist[n]*previous.hist[n]);
      }
      const histDistance = previous ? Math.sqrt(Math.max(0,1-overlap/gray.length)) : 0;
      const pixelDifference = diff/(255*gray.length);
      records.push({
        gray,luma:sum/gray.length,histDistance,pixelDifference,
        time:start+i/fps, changed:changed/gray.length,
        score:.6*histDistance+.4*Math.min(1,pixelDifference*4)
      });
      previous={gray,hist,std};
      if (records.length>candidate+lookaround) consider();
      i++;
      if (i%48===0) {
        progress(i,Math.ceil((end-start)*fps),mode);
        await new Promise(resolve=>setTimeout(resolve,0));
      }
    }
    signal?.throwIfAborted();
    if (!previous) throw new Error("선택한 구간에 읽을 수 있는 영상 프레임이 없습니다.");
    while (candidate<records.length) consider();
    return {start,end,duration:end-start,frames:i,cuts,mode,milliseconds:Math.round(performance.now()-started)};
  } finally {
    source?.dispose();
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}
