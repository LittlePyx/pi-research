import {absentResult,externalResult} from "./discovery/statement-context.ts";

// Extra checks for user-specified detection thresholds and held-out tests.
// Apply only to explicit requirements. An unrelated measurement in a list
// cannot establish the significance of a different measured quantity.
const fold=(value:string)=>value.normalize("NFKC").replace(/[‐‑‒–—−]/gu,"-")
 .replace(/\\(?:mathrm|text|rm|ce)\s*\{([^{}]+)\}/gu,"$1")
 .replace(/\$|\{|\}/gu,"").replace(/_(?=\d)/gu,"")
 .replace(/\\sigma\b/gu,"σ").replace(/\s+/gu," ").trim();
const sentences=(s:string)=>fold(s).split(/[。;；!！?？]|\.(?=\s|$)|\bwhereas\b/iu);
const lowerBound=/(?:至少|不少于|不低于|大于等于|达到|at least|no less than|>=|≥|大于|超过|more than|greater than|above|>)\s*(\d+(?:\.\d+)?)\s*[- ]?(?:sigma\b|σ)/iu;
const result=/\b(?:detect(?:ed|ions?)?|measure(?:d)?|observ(?:e|ed)|identif(?:y|ied|ication)|absorption (?:feature|signal|band)|report|significan(?:t|ce)|find|found|reveal(?:ed)?)\b|检出|探测到|测得|检测到/iu;
const uncertain=/\b(?:forecast\w*|simulat\w*|projected|predicted|expected|modelled|hypothe\w*|upper limit|false positive|whether|could|might|potentially|possible|tentative|aim to|future|previous(?:ly)?|prior|would|if|not significant|consistent with)\b|上限|模拟|预测|可能|以往/iu;
const measurementTarget=/(?:检出|检测到|探测到|测得|detection of|detected|detect|detecting)\s*(?:了|the )?([A-Z][A-Za-z0-9]{0,13})(?![a-zA-Z0-9])/gu;
const isFormula=(s:string)=>/^(?:[A-Z][a-z]?\d{0,2}){1,6}$/u.test(s) && /[0-9]|[A-Z].*[A-Z]/u.test(s);
const notDetected=/\b(?:non[- ]?detection(?:s)?(?: of)?|no (?:evidence|detection|signal|signatures?)?(?: of| for)?|without(?: detecting)?|not (?:detect(?:ed)?|find|observe)|fail(?:ed|s)? to (?:detect|find|observe)|rule[d]? out|absence of)\b|未检出|未检测到|未探测到/iu;
const anyFormula=/(?<![A-Za-z0-9])[A-Z][A-Za-z0-9]{0,13}(?![A-Za-z0-9])/gu;
function mentionedTargets(scope:string) {
 const groups:{targets:string[];any:boolean}[]=[];
 for(const m of scope.matchAll(measurementTarget)){
   if(!isFormula(m[1]))continue;
   const targets=[m[1]];
   const rest=scope.slice(m.index+m[0].length,m.index+m[0].length+128);
   const more=/\s*(或|和|与|or |and )\s*([A-Z][A-Za-z0-9]{0,13})(?![a-zA-Z0-9])/gyu;
   let part,any=false;
   while((part=more.exec(rest))&&isFormula(part[2])){
     any ||= /或|or/u.test(part[1]);
     targets.push(part[2]);
   }
   groups.push({targets,any});
 }
 return groups;
}
function occurrence(target:string) { return new RegExp("(?<![A-Za-z0-9])"+target+"(?![A-Za-z0-9])","gu"); }
function association(left:string,right:string) {
 const before=left.split(/[,，:;]|\b(?:but|and|however)\b/iu).at(-1)!.slice(-70);
 return notDetected.test(before)||/\b(?:not|never) (?:claim|report|confirm|establish) (?:a |the )?detection of\s*$/iu.test(before)
   ||/^\s*(?:(?:is|was|are|were|has been) )?(?:not (?:detected|observed|found)|non[- ]?detection|(?:remains? )?undetected|could not be detected|未检出|未检测到)/iu.test(right);
}
// A value must immediately qualify the named quantity or its detection.
// Keep table-like lists (multiple species, measurements or qualifiers) apart.
function linkedMeasurements(row:string,target:string) {
 const hits: string[]=[];
 for(const found of row.matchAll(occurrence(target))){
  const left=row.slice(0,found.index), right=row.slice(found.index+target.length);
  if(association(left,right))continue;
  const part=right.slice(0,96).split(/[，,;]|\b(?:and|but|while|with respect to|for comparison)\b/iu)[0];
  const other=Array.from(part.matchAll(anyFormula)).find(o=>isFormula(o[0]));
  const nearest=other?part.slice(0,other.index):part;
  hits.push(nearest);
   const preceding=left.match(/(?<![\d.])\d+(?:\.\d+)?\s*[- ]?(?:sigma\b|σ)\s+(?:detection|identification|measurement)\s+of\s*$/iu);
   if(preceding && !/(?:<|≤|up to|below|less than)\s*$/iu.test(left.slice(0,preceding.index)))hits.push(preceding[0]);
 }
 return hits;
}
function meets(threshold:RegExpMatchArray,part:string) {
 const strict=/^(?:大于(?!等于)|超过|more than|greater than|above|>(?!=))/iu.test(threshold[0]);
 const n=Number(threshold[1]);
 return Array.from(part.matchAll(/(?<![\d.])(\d+(?:\.\d+)?)\s*[- ]?(?:sigma\b|σ)/giu))
 .some(m=>!/(?:<|≤|up to|less than|below|upper limit (?:of|is))\s*$/iu.test(part.slice(0,m.index))
  && (strict?Number(m[1])>n:Number(m[1])>=n));
}

export function directMeasurementGaps(scope:string,facts:string,abstract:string) {
 const desired=fold(scope);
 if(!/σ|sigma|检出|探测到|测得|检测到|detect|训练|unseen|not (?:seen|present)/iu.test(desired)) return [];
 const proof=sentences(facts).filter(s=>!absentResult(s)&&!externalResult(s)), all=sentences(abstract);
 const issues:string[]=[];
 const groups=mentionedTargets(desired);
 const threshold=desired.match(lowerBound);
 const available=proof.filter(r=>result.test(r)&&!uncertain.test(r));
 if(!/非检出|未检出|未探测到|未检测到|non[- ]?detection|upper limits?/iu.test(desired)){
   const supported=(t:string)=>{
     const contradiction=all.some(row=>!uncertain.test(row)&&Array.from(row.matchAll(occurrence(t))).some(
       m=>association(row.slice(0,m.index),row.slice(m.index+t.length))));
     const linked=available.flatMap(row=>linkedMeasurements(row,t));
     return !contradiction&&linked.some(part=>!threshold||meets(threshold,part));
   };
   if(groups.some(g=>!(g.any?g.targets.some(supported):g.targets.every(supported))))
     issues.push("Cited results do not establish the requested detection or its significance");
 }
 if(!groups.length&&threshold&&!available.some(row=>meets(threshold,row)))
   issues.push("No cited measurement satisfies the requested significance");
 const unseen=/训练(?:期间|时|中)?(?:完全|从)?未(?:曾)?(?:见(?:过)?|看(?:到)?|出现)(?:的)?|(?:previously |completely )?unseen |not (?:seen|present) (?:at|during) training/iu;
 if(unseen.test(desired) && /训练|归纳式|held[- ]out|inductive|train(?:ing|ed)?|test (?:data|set|graphs?)/iu.test(desired)){
  const graph=/未(?:曾)?(?:见(?:过)?|看(?:到)?|出现)(?:的)?图(?:上|中|的|进行|结构|$)|unseen graphs?\b/iu.test(desired);
  const distinct=/(?:\b(?:unseen|held[- ]out) (?:test )?graphs?\b|\b(?:test )?graphs? (?:are |were |remain |that (?:are |were )?)?(?:unseen|not (?:seen|present)|held[- ]out)|未(?:曾)?见(?:过)?的图)/iu;
  const noTest=/\b(?:not|never) (?:tested|evaluated|assessed|applied|validate|evaluate|test)|\b(?:lack|without|no) (?:an? )?(?:evaluation|validation|testing)|没有在|未在|未对/iu;
  if(!proof.some(s=>!uncertain.test(s)&&!noTest.test(s)&&(graph?distinct.test(s):unseen.test(s)||/\bheld[- ]out\b/iu.test(s))))
    issues.push("The cited results do not document the requested training and evaluation separation");
 }
 return issues;
}
