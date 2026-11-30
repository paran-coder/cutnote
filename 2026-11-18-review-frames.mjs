let capture;
export async function frames(url, shot, fps, target, status) {
  capture?.abort();
  const controller = capture = new AbortController();
  target.replaceChildren();
  status.textContent = url ? "프레임 읽는 중" : "";
  if (!url) return;
  const video = document.createElement("video");
  video.preload = "auto";
  video.muted = true;
  function wait(event, action) {
    return new Promise((resolve, reject) => {
      const listeners = new AbortController();
      const finish = error => {
        clearTimeout(timer);
        listeners.abort();
        controller.signal.removeEventListener("abort", cancel);
        if (error) reject(error);
        else resolve();
      };
      const cancel = () => finish(controller.signal.reason);
      const timer = setTimeout(() => finish(new Error("프레임 읽기 시간이 초과됐습니다.")), 8000);
      const options = {once:true,signal:listeners.signal};
      controller.signal.addEventListener("abort", cancel, {once:true});
      video.addEventListener(event, () => finish(), options);
      video.addEventListener("error", () => finish(new Error("프레임을 읽을 수 없습니다.")), options);
      try { action(); } catch (error) { finish(error); }
    });
  }
  try {
    await wait("loadeddata", () => { video.src = url; });
    const last = Math.max(shot.start,shot.end - 1 / fps);
    const times = [shot.start, (shot.start + last) / 2, last];
    const images = [];
    for (const [index,time] of times.entries()) {
      controller.signal.throwIfAborted();
      if (Math.abs(video.currentTime - time) > .001) await wait("seeked", () => { video.currentTime = time; });
      const figure = document.createElement("figure");
      const canvas = document.createElement("canvas");
      canvas.width = 256;
      canvas.height = 160;
      const scale = Math.min(256/video.videoWidth,160/video.videoHeight);
      const w = video.videoWidth*scale;
      const h = video.videoHeight*scale;
      canvas.getContext("2d").drawImage(video,(256-w)/2,(160-h)/2,w,h);
      const caption = document.createElement("figcaption");
      caption.textContent = `${["시작","중간","끝"][index]} · ${time.toFixed(2)}초`;
      canvas.setAttribute("role","img");
      canvas.setAttribute("aria-label",caption.textContent);
      figure.append(canvas,caption);
      images.push(figure);
    }
    if (!controller.signal.aborted) {
      target.replaceChildren(...images);
      status.textContent = "";
    }
  } catch (error) {
    if (!controller.signal.aborted) status.textContent = error.message;
  } finally {
    video.removeAttribute("src");
    video.load();
  }
}
