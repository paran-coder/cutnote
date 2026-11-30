// Stop user-facing playback without resetting its position or cancelling analysis.
export function pausePageMedia(root=document){
  for(const media of root.querySelectorAll('video, audio'))media.pause();
  for(const frame of root.querySelectorAll('iframe[data-rea-report]'))frame.contentWindow?.postMessage({type:'rea-media-pause'},'*');
}
export function installPlaybackGuards(doc=document,page=window){
  const onVisibility=()=>{if(doc.hidden)pausePageMedia(doc);};
  const onPageHide=()=>pausePageMedia(doc);
  doc.addEventListener('visibilitychange',onVisibility);
  page.addEventListener('pagehide',onPageHide);
  return ()=>{doc.removeEventListener('visibilitychange',onVisibility);page.removeEventListener('pagehide',onPageHide);};
}
