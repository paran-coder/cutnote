// Avoid the engine's function argument limit for long shot/history lists.
export function replaceNodes(target,nodes){
  if(!target)return;
  if(nodes.length<=512){target.replaceChildren(...nodes);return;}
  target.replaceChildren();
  for(let offset=0;offset<nodes.length;offset+=512)target.append(...nodes.slice(offset,offset+512));
}
