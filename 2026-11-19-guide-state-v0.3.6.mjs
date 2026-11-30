export function guideState(shot){
  const review=shot.nativeDetail?.review;
  const reviewed=!!review&&Object.values(review.label_probs??{}).some(value=>value>0);
  const prompts=!!(review?.replication?.image_prompt&&review?.replication?.video_prompt);
  return {reviewed,prompts};
}
