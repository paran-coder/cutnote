import {nativeFollowJob,cancelNativeJob} from './2026-11-19-native-bridge.mjs?v=0.6.3';
const followers=new Map();
export function activeAnalysisJob(jobs,fingerprint,size){return jobs.find(job=>['running','cancelling'].includes(job.state)&&!['plan','action','localization'].includes(job.kind)&&!job.source?.range&&job.source?.size===size&&job.source?.fingerprint===fingerprint);}
export function followActiveAnalysis(job,{onStart=()=>{},onProgress=()=>{},onResult=()=>{},onError=()=>{},onFinish=()=>{},follow=nativeFollowJob,cancel=cancelNativeJob}={}){
 if(followers.has(job.id))return followers.get(job.id);
 const controller=new AbortController();let watching=false;
 const early=()=>{if(!watching)void cancel(job.id).catch(()=>{});};controller.signal.addEventListener('abort',early,{once:true});
 const handle={id:job.id,controller,cancel:()=>controller.abort(Error('사용자가 중단했습니다.'))};followers.set(job.id,handle);
 handle.settled=Promise.resolve().then(async()=>{
  try{onStart(controller);controller.signal.throwIfAborted();watching=true;const result=await follow(job.id,controller.signal,onProgress);await onResult(result);}
  catch(error){await onError(error,controller.signal.aborted);}
  finally{controller.signal.removeEventListener('abort',early);followers.delete(job.id);await onFinish(controller);}
 });
 return handle;
}
