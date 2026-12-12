// Surround a short verified phrase with a single verbatim passage. Keep
// formula boundaries intact and never join text from different evidence units.
// For display only. This context is not input to any evidence decision.
export function citationContext(text:string,quote:string) {
  const at=text.indexOf(quote),end=at+quote.length;
  if (at<0 || quote.length>=150 || text.length<=quote.length || text.indexOf(quote,end)!==-1) return;
  const math=[...text.matchAll(/\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]|\$\$[\s\S]*?\$\$|\$[^$]+\$/g)]
    .map(m=>[m.index,m.index+m[0].length]);
  const inside=(pos:number)=>math.some(([a,b])=>a<pos && pos<b);
  const limit=math.length?320:225;
  const breaks=[...text.matchAll(/(?<!\b(?:i\.i\.d|e\.g|i\.e|et al|Fig|Eq|Dr|Prof))\.(?=\s|$)|[。！？!?；;]/igu)]
    .map(m=>m.index+1).filter(i=>!inside(i));
  let start=breaks.filter(i=>i<=at).at(-1)??0;
  const stop=breaks.find(i=>i>=end)??text.length;
  if (stop-start>limit && at-start>55) {
    const before=at-55;
    for(let i=before;i<=at;i++)if(!inside(i) && /\s/u.test(text[i-1])) {start=i;break;}
  }
  let last=stop;
  if (last-start>limit) {
    last=start+limit;
    while (last>=end && (inside(last)||!/\s/u.test(text[last])))last--;
  }
  let value=text.slice(start,last).trim();
  if (last<stop) {
    // Avoid dangling connectors. If the next variable did not fit, stop at
    // the previous complete expression and keep the original anchor intact.
    const shorter=value.replace(/\s+(?:and|or|with|of|where|such that|returns? an? (?:orthogonal )?)$/iu,"")
      .replace(/(\\\)|\\\]|\$)\s+(?:iterations )?returns? an? orthogonal$/iu,"$1");
    if (shorter.includes(quote)) value=shorter;
  }
  if (!value.includes(quote) || value.length<=quote.length || value.length>limit) return;
  return value;
}
