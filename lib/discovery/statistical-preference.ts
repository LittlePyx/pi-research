// An expressed preference compares alternatives. Reporting the same
// significance with the roles exchanged does not reproduce that result.
const named = "(?:[A-ZΑ-Ω][A-Za-zΑ-Ωα-ω0-9_-]{0,30})";
const option = "(?:[Tt]his (?:solution|fit|method|model)|(?:这(?:个|一)?|该|此)(?:方案|解|模型|拟合|方法)|"+named+")";
const leftOption = new RegExp("(?<![A-Za-z0-9Α-Ω])("+option+")\\s*$","u");
const rightOption = new RegExp("^\\s*(?:(?:the )?(?:[Mm]odel|[Mm]ethod|模型|方案)\\s*)?("+option+")(?![A-Za-z0-9Α-Ω])","u");
const positive = /\b(?:prefers?|preference for|in favou?r of|favou?rs?|favou?red|supports?(?= [^.。;；]{1,50} (?:over|rather than) )|preferred|wins?|(?:the )?winner)\b|更支持|更受(?:支持|青睐)|优于|胜过|胜出|更优|更有优势|更倾向于?|支持(?=[^，。;；]{1,40}而(?:非|不是))|选择(?=\s*模型)/iu;
const negative = /\bdisfavou?r(?:ed|s)?\b|受排斥|不如/iu;
const denied = /\b(?:no (?:statistical |clear |significant )*preference|(?:not|never) (?:statistically |significantly )?(?:prefer|favou?r|disfavou?r)|(?:lack|absence) of (?:a )?preference)|(?:未|不|并未)(?:发现|显示|明显)?(?:更支持|优于|胜过)|没有(?:明显|统计)?偏好/iu;
// A caveat such as "not ruled out" does not claim exclusion.
// Separate detection from proof even if both quote the same number.
const outcomes=[
  /\b(?:establish(?:es|ed)?|prove[sd]?|confirm(?:ed|s)?|validate[sd]?)\b|证实|证明/iu,
  /\b(?:rule[ds]? out|exclude[sd]?)\b|排除了?/iu,
  /\bdetect(?:s|ed|ion)?\b|检测到|检出/iu,
];
function asserts(text:string,outcome:RegExp) {
  const m=outcome.exec(text);
  return !!m && !/(?:\b(?:not|never|cannot|without|no)\s+(?:(?:been|yet|explicitly|necessarily|fully)\s+){0,2}|未|未能|没有|不能|并非|不代表|不足以)\s*$/iu.test(text.slice(0,m.index));
}

function key(value:string|undefined) {
  if(!value || /^(?:Model|Models|The|This|There|Results|Our)$/u.test(value))return "";
  return /^(?:[Tt]his |该|此|这)/u.test(value) ? "@" : value;
}

// Compare explicit data labels on the same result. The order of a joint
// dataset does not matter, but dropping a member or substituting a
// different cohort can change the reported preference.
function dataLabels(text:string) {
  const ids=new Set<string>();
  for(const m of text.matchAll(/(?:\b(?:[Dd]ata ?set|[Ss]ample|[Cc]ohort|[Gg]roup|[Ss]urvey)\s+|数据集|队列|样本组?)\s*([A-Z0-9][A-Za-z0-9_-]{0,29})(?![A-Za-z0-9_-])/gu))ids.add(m[1]);
  for(const m of text.matchAll(/([A-Z0-9][A-Za-z0-9_-]{0,29})\s*(?:队列|样本组?)/gu))ids.add(m[1]);
  for(const m of text.matchAll(/\b(?:data|alone)\b|数据(?!集)/gu)){
    const before=text.slice(Math.max(0,m.index-110),m.index).replace(/(?:联合|组合)\s*$/u,"");
    const names=before.split(/\s+|[,，、&+]|[和及与在用合]/u).filter(Boolean);
    for(const id of names.reverse()){
      if(/^(?:and|plus)$/u.test(id))continue;
      if(!/^[A-Z][A-Za-z0-9_-]{0,29}$/u.test(id)||/^(?:The|Our|These|Those|This|All|With|From|Using|No|New|Only|By|In|On|For|Joint)$/u.test(id))break;
      ids.add(id);
    }
  }
  return [...ids].sort().join("|");
}

type Relative = {winner:string;other:string;data:string;models:string[]};

function comparison(row:string):Relative|undefined {
  if(denied.test(row))return;
  const line=row.replace(/(?:在|以|\bat\b|\bwith\b)?\s*\d+(?:\.\d+)?(?:\s*(?:-|to|至)\s*\d+(?:\.\d+)?)?\s*[- ]?(?:sigma\b|σ)(?:\s*(?:水平上?|显著性))?/giu," ");
  const down=negative.exec(line);
  const verb=down||positive.exec(line);
  if(!verb)return;
  const before=line.slice(0,verb.index).replace(/\b(?:(?:more|strongly|also|still|clearly|consistently|significantly|statistically|slightly|weakly)\s+){1,3}$/iu,"");
  const after=line.slice(verb.index+verb[0].length);
  const passive=(!/^in favou?r of$/iu.test(verb[0]) && /\b(?:is|was|are|were|been)\s*$/iu.test(before))||/wins?|更受|胜出|优于|胜过|不如|受排斥|更优|更有优势/iu.test(verb[0]);
  const subject=passive ? leftOption.exec(before.replace(/\b(?:is|was|are|were|been)\s*$/iu,"")) : rightOption.exec(after);
  const other=/优于|胜过|不如/u.test(verb[0])?after:after.split(/\b(?:over|to|rather than)\b|而非|而不是|相比于/iu)[1];
  // In "X 比 Y 更受支持" the preferred alternative precedes 比.
  const versus=/更受|更优|更有优势/u.test(verb[0]) ? before.match(/(.{1,64})(?:相对于|[比较])(.{1,64})$/u) : undefined;
  const a=key(versus?leftOption.exec(versus[1])?.[1]:subject?.[1]);
  const b=key(versus?rightOption.exec(versus[2])?.[1]:other?rightOption.exec(other)?.[1]:undefined);
  if(!a && !b)return;
  const data=dataLabels(row);
  const models=Array.from(row.matchAll(/(?:\b[Mm]odel\s+|模型\s*)([A-Z][A-Za-z0-9]{0,29})(?![A-Za-z0-9])/gu),m=>m[1]);
  return down?{winner:b,other:a,data,models}:{winner:a,other:b,data,models};
}

// Keep each significance local when two comparisons share a sentence.
export function comparisonParts(row:string) {
  const signal=/\d\s*[- ]?(?:sigma\b|σ)/iu;
  const parts:string[]=[];
  let start=0;
  for(const separator of row.matchAll(/,?\s+\b(?:and|while|but)\s+|[，,]\s*(?:同时|而|但)/giu)){
    const prior=row.slice(start,separator.index);
    if(!signal.test(prior))continue;
    const next=separator.index+separator[0].length;
    if(!signal.test(row.slice(next)))break;
    parts.push(prior);
    start=next;
  }
  return [...parts,row.slice(start)];
}

// The caller supplies citations for this exact significance, including
// both endpoints for an interval. Preference alone never establishes proof.
export function preferenceSupport(statement:string,peers:string[]) {
  const stated=comparison(statement);
  const available=peers.map(comparison).filter((x):x is Relative=>!!x);
  if(available.length){
    if(available.length===peers.length && denied.test(statement))return false;
    for(const outcome of outcomes){
      if(asserts(statement,outcome) && !peers.some(text=>asserts(text,outcome)))return false;
    }
  }
  if(!stated)return;
  const match=available.find(p=>(!stated.winner||p.winner===stated.winner) && (!stated.other||p.other===stated.other) &&
     (!stated.data||p.data===stated.data));
  return match ? {...stated,models:match.models} : false;
}

export function comparedLabel(row:string,at:number,value:string,relative:Relative|undefined) {
  if(!relative||/detect|presence|absorption|measur|observed|检出|检测|测得|探测/iu.test(row))return false;
  const left=row.slice(0,at);
  if(relative.winner && relative.other && /[Α-Ω]$/u.test(left)){
    const complete=left.slice(-1)+value;
    return relative.winner===complete || relative.other===complete;
  }
  // A bare chemical symbol cannot acquire a model prefix in translation.
  return relative.models.includes(value) && /(?:\bmodel\s+|模型\s*)$/iu.test(left) &&
    (relative.winner===value || relative.other===value);
}
