// In-page guide navigation. Workspace nodes, selected records and edits stay mounted.
export function createGuideNavigation({workspace,guide,pauseMedia=()=>{},onChange=()=>{},onError=()=>{},win=window,doc=document,fetchPage=()=>fetch('./2026-11-19-user-guide.html',{cache:'no-store'})}){
 let opened=false,contentReady=false,loading=null,savedScroll=0,savedFocus=null,savedTitle=doc.title,sequence=0;
 const notify=()=>{doc.body.classList.toggle('guide-mode',opened);onChange(opened);};
 async function prepare(){
  if(contentReady)return;
  if(!loading)loading=(async()=>{
   const response=await fetchPage();if(!response.ok)throw Error('사용안내를 불러오지 못했습니다. 다시 시도하세요.');
   const parsed=new DOMParser().parseFromString(await response.text(),'text/html');
   const source=parsed.querySelector('main.guide-content');if(!source)throw Error('사용안내 형식을 확인할 수 없습니다.');
   const content=doc.createElement('div');content.className='guide-content';
   for(const child of source.children)content.append(doc.importNode(child,true));
   for(const node of content.querySelectorAll('script,iframe,object,embed,link,style'))node.remove();
   guide.replaceChildren(content);contentReady=true;
  })().finally(()=>{loading=null;});
  return loading;
 }
 async function open({push=true}={}){
  const request=++sequence;
  try{await prepare();}catch(error){if(request===sequence)onError(error);return false;}
  if(request!==sequence)return false;
  if(!opened){savedScroll=win.scrollY;savedFocus=doc.activeElement;savedTitle=doc.title;}
  pauseMedia();opened=true;workspace.hidden=true;guide.hidden=false;doc.title='사용안내 · 컷노트(Cutnote)';
  if(push&&win.location.hash!=='#guide')win.history.pushState({...win.history.state,cutnoteGuide:true},'','#guide');
  notify();win.scrollTo(0,0);const heading=guide.querySelector('h1');heading?.setAttribute('tabindex','-1');heading?.focus({preventScroll:true});return true;
 }
 function hide(){
  sequence++;
  if(!opened)return;
  opened=false;guide.hidden=true;workspace.hidden=false;doc.title=savedTitle;notify();
  win.requestAnimationFrame(()=>{win.scrollTo(0,savedScroll);if(savedFocus?.isConnected)savedFocus.focus({preventScroll:true});});
 }
 function close({replace=false}={}){
  if(!opened){sequence++;return;}
  if(!replace&&win.location.hash==='#guide'&&win.history.state?.cutnoteGuide){win.history.back();return;}
  if(win.location.hash==='#guide'){
   const {cutnoteGuide,...state}=win.history.state??{};
   win.history.replaceState(state,'',win.location.pathname+win.location.search);
  }
  hide();
 }
 const click=event=>{
  if(event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  if(event.target.closest?.('[data-guide-return]')&&opened){event.preventDefault();close();return;}
  if(opened&&event.target.closest?.('#new,#restore,#bridge-connect')){close({replace:true});return;}
  const sectionLink=event.target.closest?.('a[href^="#"]');
  if(opened&&sectionLink&&guide.contains(sectionLink)){
   const target=doc.getElementById(sectionLink.getAttribute('href').slice(1));
   if(target&&guide.contains(target)){event.preventDefault();target.scrollIntoView({block:'start'});return;}
  }
  const link=event.target.closest?.('a[data-open-guide],a.guide-button');
  if(link){event.preventDefault();void open();}
 };
 const pop=()=>{if(win.location.hash==='#guide')void open({push:false});else hide();};
 doc.addEventListener('click',click);win.addEventListener('popstate',pop);
 return {open,close,get isOpen(){return opened;},restore:pop,dispose(){doc.removeEventListener('click',click);win.removeEventListener('popstate',pop);}};
}
