import type {SimilarityMap} from './library-similarity';

/** Deterministic positions in a 100 × 100 view. Selection and filtering use the same layout. */
export function similarityLayout(map:SimilarityMap,groups:typeof map.papers[]) {
  const nodes=[{paper:map.origin,x:50,y:50,group:-1,representative:true}];
  const size=Math.max(1,map.papers.length);
  let index=0;
  for(const [group,members] of groups.entries()){
    for(const [order,paper] of members.entries()){
      const angle=2*Math.PI*(index++/size)-(size>2?Math.PI/2:0);
      nodes.push({paper,x:50+34*Math.cos(angle),y:50+34*Math.sin(angle),group,representative:order===0&&members.length>1});
    }
  }
  const ids=new Map(nodes.map((n,i)=>[n.paper.id,i]));
  const springs=map.edges.flatMap(e=>{
    const a=ids.get(e.from), b=ids.get(e.to);
    return a===undefined||b===undefined?[]:[{a,b,weight:Math.max(0,Math.min(1,e.weight))}];
  });
  for(let step=0;step<100;step++){
    const forces=nodes.map(()=>({x:0,y:0}));
    function force(a:number,b:number,strength:number){
      const dx=nodes[b].x-nodes[a].x,dy=nodes[b].y-nodes[a].y;
      const dist=Math.max(.01,Math.hypot(dx,dy));
      forces[a].x+=dx/dist*strength; forces[a].y+=dy/dist*strength;
      forces[b].x-=dx/dist*strength; forces[b].y-=dy/dist*strength;
    }
    for(let a=0;a<nodes.length;a++)for(let b=a+1;b<nodes.length;b++){
      const distance=Math.hypot(nodes[a].x-nodes[b].x,nodes[a].y-nodes[b].y);
      force(a,b,-Math.min(5,150/(1+distance*distance)+Math.max(0,18-distance)*.32));
    }
    for(const {a,b,weight} of springs){
      const distance=Math.hypot(nodes[a].x-nodes[b].x,nodes[a].y-nodes[b].y);
      const rest=(a===0||b===0?36:31)-12*weight;
      force(a,b,(distance-rest)*(.045+.065*weight));
    }
    const cooling=1-step/125;
    for(let i=1;i<nodes.length;i++){
      const n=nodes[i];
      n.x=Math.max(8,Math.min(92,n.x+cooling*forces[i].x));
      n.y=Math.max(9,Math.min(88,n.y+cooling*forces[i].y));
    }
  }
  return nodes;
}
