// Browser adaptation of the endpoint tests in rea-video shots.py (Apache-2.0).
function change(a,b) {
  let sum=0;
  for(let i=0;i<a.length;i+=4) sum+=Math.abs(a[i]-b[i]);
  return sum/Math.ceil(a.length/4);
}

function sameExposureStructure(a,b) {
  let sumA=0,sumB=0,aa=0,bb=0,ab=0,n=0;
  for(let i=0;i<a.length;i+=4) {
    const x=a[i],y=b[i];
    sumA+=x;sumB+=y;aa+=x*x;bb+=y*y;ab+=x*y;n++;
  }
  const varianceA=aa-sumA*sumA/n,varianceB=bb-sumB*sumB/n;
  if(Math.min(varianceA,varianceB)<n*16) return true;
  return (ab-sumA*sumB/n)/Math.sqrt(varianceA*varianceB)>.93;
}

export function gradualAt(records,index,windows,width) {
  const center=records[index];
  for(const span of windows) {
    const start=index-span,end=index+span;
    if(start<0 || end>=records.length) continue;
    const a=records[start].gray,b=records[end].gray;
    const delta=change(a,b);
    if(delta<14 || records.slice(start+1,end+1).some(x=>x.score>=.30 && x.pixelDifference>=.10)) continue;
    const left=records[start-span],right=records[end+span];
    if(!left || !right || Math.max(change(left.gray,a),change(b,right.gray))*2>delta) continue;
    const samples=[Math.round(start+span/2),index,Math.round(end-span/2)].map(i=>records[i].gray);
    const profiles=samples.map(frame=>{
      let covariance=0,variance=0,significant=0,newPixels=0,binary=0;
      for(let y=0;y<Math.floor(a.length/width);y+=3) for(let x=0;x<width;x+=3) {
        const j=y*width+x,d=b[j]-a[j];
        covariance+=(frame[j]-a[j])*d;
        variance+=d*d;
        if(Math.abs(d)<18) continue;
        significant++;
        const da=Math.abs(frame[j]-a[j]),db=Math.abs(frame[j]-b[j]);
        if(db<da) newPixels++;
        if(Math.min(da,db)<.25*Math.abs(d)) binary++;
      }
      const alpha=covariance/(variance||1);
      let error=0,total=0;
      for(let j=0;j<a.length;j+=4) {
        error+=Math.abs(frame[j]-a[j]-alpha*(b[j]-a[j]));
        total+=Math.abs(b[j]-a[j]);
      }
      return {alpha,error:error/(total||1),fraction:newPixels/(significant||1),binary:binary/(significant||1)};
    });
    const [first,middle,last]=profiles;
    const progresses=key=>first[key]>.05 && first[key]<.45 && middle[key]>=.35 && middle[key]<=.65
      && last[key]>.55 && last[key]<.95 && last[key]-first[key]>.35;
    const dissolve=progresses("alpha") && profiles.every(x=>x.error<.15) && !sameExposureStructure(a,b);
    const wipe=progresses("fraction") && profiles.every(x=>x.binary>.85);
    if(dissolve||wipe) return {
      time:center.time,changed:center.changed,score:center.score,strength:.5,
      kind:dissolve?"dissolve":"wipe",reviewNeeded:true,
    };
  }
  return null;
}
