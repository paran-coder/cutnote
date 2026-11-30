export function median(values) {
  values.sort((a,b) => a-b);
  if (!values.length) return 0;
  return (values[Math.floor((values.length-1)/2)] + values[Math.floor(values.length/2)]) / 2;
}

function distance(a,b) {
  let sum = 0;
  for (let n=0;n<a.length;n++) sum += Math.abs(a[n]-b[n]);
  return sum/a.length;
}

// Ported from rea-video shots.py at 538eb3a (Apache-2.0).
function returnRatio(before,current,after) {
  if (!after.length) return 1;
  const first = distance(current.gray,before.at(-1).gray)+1e-6;
  let best = Infinity;
  for (const frame of before.slice(-3)) {
    const jump = distance(current.gray,frame.gray)+1e-6;
    if (jump < .2*first) continue;
    const later = Math.min(...after.slice(0,4).map(next=>distance(next.gray,frame.gray)));
    best = Math.min(best,later/jump);
  }
  return Number.isFinite(best) ? best : 1;
}

export function boundaryAt(records,index,radius) {
  const current = records[index];
  const before = records.slice(Math.max(0,index-radius),index);
  const after = records.slice(index+1,index+radius+1);
  const window = before.concat(after);
  const scoreBase = median(window.map(x=>x.score));
  const changeBase = median(window.map(x=>x.changed));
  const strong = current.score>.30 && current.score>scoreBase*2.5+.06 && current.changed>.25;
  const relative = current.changed>.45 && current.changed>changeBase*3+.2 && current.score>scoreBase*4+.03;
  const still = before.length>=3 && current.score>.30 && current.histDistance>.25 && current.changed>.18
    && changeBase<.01 && current.score>scoreBase*5+.1 && before.slice(-3).every(x=>x.pixelDifference<.001);
  let jump = false;
  if (before.length>=4 && after.length>=3 && current.changed>=.17) {
    const left = before.slice(-6);
    const right = after.slice(0,6);
    const side = key => Math.max(median(left.map(x=>x[key])),median(right.map(x=>x[key])));
    const near = left.slice(-2).concat(right.slice(0,2));
    jump = current.changed>=2.5*(side("changed")+.02)
      && current.pixelDifference>=2*(side("pixelDifference")+.004)
      && near.every(x=>x.changed<=.5*current.changed)
      && returnRatio(before,current,after)>=.7;
  }
  if (!(strong||relative||still||jump)) return null;
  const baseLuma = Math.min(...before.slice(-3).map(x=>x.luma));
  const rise = current.luma-baseLuma;
  if (rise>5 && after.length>=2 && after[1].luma-baseLuma<.5*rise && returnRatio(before,current,after)<.6) return null;
  const adjacent = distance(current.gray,before.at(-1).gray)+1e-6;
  if (before.length>=3 && before.slice(-3,-1).some(x=>distance(current.gray,x.gray)<.3*adjacent)) return null;
  const kind = jump && current.histDistance<.4 && current.changed<.5 ? "jump" :
    still && !strong && !relative ? "still-swap" : "cut";
  return {time:current.time,changed:current.changed,score:current.score,strength:Math.max(current.score,current.changed),kind};
}
