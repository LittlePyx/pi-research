import {preferenceSupport, comparedLabel, comparisonParts} from "./discovery/statistical-preference.ts";
import {asksForHeldOutGraphs,supportsEvaluationSplit} from "./discovery/evaluation-split.ts";
import {absentResult,currentClaim,externalResult} from "./discovery/statement-context.ts";

// Extra checks for user-specified detection thresholds and held-out tests.
// Apply only to explicit requirements. An unrelated measurement in a list
// cannot establish the significance of a different measured quantity.
const fold=(value:string)=>value.normalize("NFKC").replace(/[‐‑‒–—−]/gu,"-")
 .replace(/\\(?:mathrm|text|rm|ce)\s*\{([^{}]+)\}/gu,"$1")
 .replace(/\\rm\b\s*/gu,"").replace(/\$|\{|\}/gu,"").replace(/_(?=\d)/gu,"")
 .replace(/\^([+-])(?!\d)/gu,"$1").replace(/\\(?:geq?|leq?)(?![a-z])/gu,op=>op[1]==="g"?"≥":"≤")
 .replace(/\\sigma\b/gu,"σ").replace(/\s+/gu," ").trim();
const sentences=(s:string)=>fold(s).split(/[。;；!！]|(?<=[?？])|\.(?=\s|$)|\bwhereas\b/iu).map(currentClaim);
const lowerBound=/(?:至少|不少于|不低于|大于等于|达到|at least|no less than|>=|≥|大于|超过|more than|greater than|above|>)\s*(\d+(?:\.\d+)?)\s*[- ]?(?:sigma\b|σ)/giu;
const result=/\b(?:detect(?:ed|ions?)?|measure(?:d)?|observ(?:e|ed)|identif(?:y|ied|ication)|confirm(?:s|ed)? (?:the )?(?:presence|detection)|absorption (?:feature|signal|band)|report|significan(?:t|ce)|find|found|reveal(?:s|ed)?)\b|检出|探测到|测得|检测到/iu;
const uncertain=/\b(?:forecast\w*|simulat\w*|projected|predicted|expected|modelled|hypothe\w*|upper limits?|false positive|marginal(?:ly)?|spurious|inconclusive|unconfirmed|whether|could|might|potentially|possible|tentative|aim to|future|previous(?:ly)?|prior|would|if|not significant|consistent with)\b|上限|模拟|预测|可能|以往/iu;
const measurementTarget=/(?:检出|检测到|探测到|测得|(?:[Nn]on[- ]?)?[Dd]etections? of|[Dd]etect(?:ed|ing|s)?)\s*(?:了|the )?([A-Z][A-Za-z0-9]{0,13}(?:\+|-(?![A-Za-z0-9]))?)(?![a-zA-Z0-9])/gu;
const isFormula=(s:string)=>/^(?:[A-Z][a-z]?\d{0,2}){1,6}[+-]?$/u.test(s) && /[0-9]|[A-Z].*[A-Z]/u.test(s);
const notDetected=/\b(?:non[- ]?detection(?:s)?(?: of)?|no (?:evidence|detection|signal|signatures?)?(?: of| for)?|without(?: detecting)?|not (?:detect(?:ed)?|identify|find|observe)|fail(?:ed|s)? to (?:detect|find|observe)|rule[d]? out|absence of)\b|未检出|未检测到|未探测到/iu;
const anyFormula=/(?<![A-Za-z0-9])[A-Z][A-Za-z0-9]{0,13}(?:\+|-(?![A-Za-z0-9]))?(?![A-Za-z0-9+])/gu;
type SignalGroup={targets:string[]; any:boolean; negative:boolean; at:number; end:number};
function targetsAt(scope:string,target:string,end:number) {
 const targets=[target];
 const rest=scope.slice(end,end+128);
 const more=/\s*(或|和|与|、|&|, *(?:or |and )?|or |and )\s*([A-Z][A-Za-z0-9]{0,13}(?:\+|-(?![A-Za-z0-9]))?)(?![a-zA-Z0-9])/gyu;
 let part,any=false;
 while((part=more.exec(rest))&&isFormula(part[2])){
   any ||= /或|or/u.test(part[1]);
   targets.push(part[2]);
   end+=part[0].length;
 }
 return {targets,any,end};
}

// "H2O at ≥5σ" constrains the named line even without a detection verb.
// Only link a directly attached threshold. An instrument or a planet
// named elsewhere in the request need not itself be detected.
function directLimit(tail:string){
 const limit=tail.matchAll(lowerBound).next().value;
 return limit && /^(?:\s*[:：,]?\s*(?:(?:each |both )?(?:at |with (?:a )?significance (?:of )?|significance )?|(?:的)?(?:显著性|置信度|信噪比)?(?:均|都)?))\s*$/iu.test(tail.slice(0,limit.index));
}

function mentionedTargets(scope:string) {
 const groups:SignalGroup[]=[];
 for(const m of scope.matchAll(measurementTarget)){
   if(!isFormula(m[1]))continue;
   const negative=/^non[- ]?detection/iu.test(m[0])||/(?:未|非|没有|\b(?:no|not|without))\s*$/iu.test(scope.slice(0,m.index));
   groups.push({...targetsAt(scope,m[1],m.index+m[0].length),negative,at:m.index});
 }
 // Both "a detection of X" and "X was detected" specify an object.
 // Skip names already accounted for by a verb or a coordinated list.
 for(const m of scope.matchAll(anyFormula)) {
   const target=m[0],at=m.index;
   if(!isFormula(target)||groups.some(g=>g.at<=at&&at<g.end))continue;
   const names=targetsAt(scope,target,at+target.length);
   const tail=scope.slice(names.end,names.end+80);
   const predicate=tail.match(/^\s*(?:(?:is|was|has been|were|are) )?(?:(?:not |non[- ]?)?detect(?:ed|ion|ions)\b|(?:的|被)?(?:独立|分别|均)?(?:未|非|没有)?(?:检出|探测到|检测(?:到|结果)?))/iu);
   if(!predicate&&!directLimit(tail))continue;
   const negative=/(?:未|非|没有|\bnot |non[- ]?detect)/iu.test(predicate?.[0]||"")||/\bno\s+$/iu.test(scope.slice(0,at));
   groups.push({...names,negative,at,end:names.end+(predicate?.[0].length||0)});
 }
 return groups.sort((a,b)=>a.at-b.at);
}
// A terminal ionic charge is part of an identifier. Do not use the
// denominator of a ratio or a column-density expression as a detection.
function occurrence(target:string) {
 return new RegExp("(?<![A-Za-z0-9])"+target.replaceAll("+","\\+")+"(?![A-Za-z0-9+]|-(?![A-Za-z0-9]))","gu");
}
function ratioTerm(left:string,right:string) {
 return /\/\s*(?:N\s*\()?\s*$/u.test(left)
   || /^\s*\)?\s*[/]/u.test(right);
}
const afterNegative=/^\s*(?:(?:signals?|lines?|features?)\s+)?(?:(?:is|was|are|were|has been|have been) )?(?:not (?:detected|observed|found|confirmed)\b|non[- ]?detection|(?:remains? )?undetected|could not be detected|未检出|未检测到)/iu;
function noSubject(left:string,right:string) {
 return /\b(?:no|neither)\s*$/iu.test(left) && /^\s*(?:signals? |lines? |features? )?(?:was|is|were|are) (?:observed|detected|found)\b/iu.test(right);
}
function nonDetection(left:string,right:string) {
 if(noSubject(left,right))return true;
 if(/\bno evidence (?:of|for) (?:absorption|emission)(?: or (?:absorption|emission))? (?:from|by|of)\s*$/iu.test(left))return true;
 if(/\bno\s*$/iu.test(left)&&/^\s*(?:absorption|emission|spectral) (?:features?|lines?|signatures?|signals?)\b/iu.test(right))return true;
 if(/\b(?:looked|searched) for\s*$/iu.test(left)&&/^\s*,?\s*but no (?:signal|line|emission|absorption) was detected\b/iu.test(right))return true;
 const before=left.split(/[,，:;]|\b(?:but|and|however)\b/iu).at(-1)!.slice(-70);
 return /\b(?:(?:a )?non[- ]?detections?(?: of)?|no (?:convincing |clear |significant )?(?:evidence|detection|signal|signatures?)(?: of| for)?|without detecting|not (?:detect|find|observe)|fail(?:ed|s)? to (?:detect|find|observe)|absence of)\s*(?:the |any )?$|(?:未检出|未检测到|未探测到|非检出)\s*$/iu.test(before)
   ||afterNegative.test(right);
}
function association(left:string,right:string) {
 const before=left.split(/[,，:;]|\b(?:but|and|however)\b/iu).at(-1)!.slice(-70);
 return noSubject(left,right)||notDetected.test(before)||/\b(?:not|never) (?:claim|report|confirm|establish) (?:a |the )?detection of\s*$/iu.test(before)
   || afterNegative.test(right)||/^[^,;]{0,38}\b(?:is|was|has been) (?:ruled out|refuted|excluded)\b/iu.test(right);
}
const upperLimit=/(?:<\s*=?|≤|up to|below|under|less than|(?:no|not) (?:more|greater) than|at most|lower than|upper limit (?:of|is)|不超过|低于|至多)\s*$/iu;

// Hold the result to the named target. The significance of an unresolved
// joint detection or an ambiguous list cannot be assigned to either member.
function formulaList(text:string) {
 return [...text.matchAll(anyFormula)].map(m=>m[0]).filter(isFormula);
}

function distributedResult(row:string,target:string) {
 // Both values in "5 and 3 sigma, respectively" carry the same unit.
 row=row.replace(/\b(\d+(?:\.\d+)?)\s+(and|,)\s+(\d+(?:\.\d+)?)\s*(?:sigma\b|σ)\s*,?\s+respectively\b/iu,"$1σ $2 $3σ respectively");
 const values=[...row.matchAll(/\d+(?:\.\d+)?(?:\s*(?:-|to|至)\s*\d+(?:\.\d+)?)?\s*[- ]?(?:sigma\b|σ)/giu)];
 if(!values.length)return;
 const start=row.slice(0,values[0].index);
 const passive=start.match(/([^,;]+?)\s+(?:are|were) (?:both )?(?:detected|measured|identified)\s+(?:at|with)\s*$/iu);
 const subjects=passive?.[1]??start.split(/\b(?:detections?|presence|features?|signatures?|confirm|measure(?:d)?|detect(?:ed)?)\b/iu).at(-1)!;
 const names=[...new Set(formulaList(subjects))];
 if(names.length<2||!names.includes(target))return;
 const order=names.indexOf(target);
 if(upperLimit.test(start)||/\b(?:joint|combined|blend(?:ed)?|limit|threshold|sensitivity)\b/iu.test(start))return [];
 // A shared interval only establishes its lower endpoint for each
 // species when the paper explicitly says the interval is per species.
 const after=row.slice(values[0].index+values[0][0].length);
 if(values.length===1 && /^\s*(?:per (?:molecule|species)|for each (?:molecule|species))\b/iu.test(after) &&
    /\b(?:detections? of|detect(?:ed)? |presence of|signatures? of)/iu.test(start) &&
    /\b(?:with |at )(?:a )?(?:statistical )?significance of\s*$/iu.test(start) &&
    !/\b(?:except|excluding|not|reference|comparison|compare|than|template|against|without)\b/iu.test(subjects))return [values[0][0]];
 // "A and B at 5σ and 3σ, respectively" is an ordered pair. Without
 // an ordering statement we cannot safely guess which value is which.
 if(names.length!==2||values.length!==2||
    !/^\s*(?:confidence|significance)?\s*,?\s*respectively\b/iu.test(row.slice(values[1].index+values[1][0].length))||
    !/^\s*(?:,|and)\s*$/iu.test(row.slice(values[0].index+values[0][0].length,values[1].index)))return [];
 return [values[order][0]];
}
// Read only a contiguous list of subjects. A separate predicate must
// never carry a negative result over to the next detected species.
function nonDetectionList(row:string,target:string) {
 const text=row.replace(/\(\d+\s*-\s*\d+\)/gu,"").replace(/[()]/gu,"");
 const tested=text.match(/\b(?:tested|searched|looked) for (?:the presence of )?([^.!?]{1,125}?)[, ]+(?:but|and) (?:we )?(?:did not|failed to) (?:detect|find|observe) (?:them|any of them|(?:any of )?these (?:[\w-]+ ){0,2}(?:molecules|species|targets))\b/iu);
 if(tested&&occurrence(target).test(tested[1]))return true;
 for(const verb of text.matchAll(/\b(?:(?:did not|do not|failed to) (?:detect|observe|find|identify) (?:any (?:other )?(?:species|molecules) among |any of |the presence of |a signal (?:from|for) )?|no (?:significant |clear )?(?:absorption|emission|signal) (?:is |was )?detected (?:from|for) |non[- ]?detections? of )/giu)){
   const tail=text.slice(verb.index+verb[0].length);
   const subjects=tail.split(/ (?!and |or |[A-Z])|, (?!and |or |[A-Z])/u)[0];
   if(formulaList(subjects).includes(target))return true;
 }
 for(const verb of text.matchAll(/(?: (?:that|which|lines?|species|emission|absorption))? (?:is|are|was|were) (?:not detected|undetected)\b|,? (?:was|were) (?:also )?(?:covered|included) in our observations,? which we (?:also )?(?:do|did) not detect\b/giu)){
   const before=text.slice(0,verb.index).trimEnd().replace(/,$/u,"");
   const subjects=before.split(/ (?!and |or |[A-Z])|, (?!and |or |[A-Z])/u).at(-1)!;
   if(formulaList(subjects).includes(target))return true;
 }
 return false;
}

// Normalize only explicit spectroscopic names. The original quotation
// and source text are kept verbatim by the citation layer.
function reportedSignal(row:string) {
 return row
   .replace(/(\bsignificance of \d+(?:\.\d+)?(?:\s*(?:to|-)\s*\d+(?:\.\d+)?)?) standard deviations?\b/giu,'$1σ')
   .replace(/\b(?:methane|carbon dioxide|ammonia|water (?:vapou?r)) \((CH4|CO2|NH3|H2O)\)/gu,'$1')
   .replace(/水蒸气|水汽/gu,'H2O').replace(/二氧化碳/gu,'CO2').replace(/一氧化碳/gu,'CO').replace(/甲烷/gu,'CH4')
   .replace(/\bwater (?:vapou?r\b|(?=absorption (?:band|features?)\b))/giu,'H2O ')
   .replace(/\bmethane\b/giu,"CH4").replace(/\bammonia\b/giu,"NH3")
   .replace(/\bcarbon dioxide\b/giu,"CO2").replace(/\bcarbon monoxide\b/giu,"CO")
   // Exclude a stellar catalog designation only in a planet context.
   .replace(/\b(atmosphere of|planet|orbiting) [A-Z]{2,7}[- ]\d{3,8} [b-z]\b/gu,'$1 the planet');
}
// Used only to distinguish explicit names in adjacent clauses of an
// observation. A name alone cannot establish a measurement or its strength.
export function namedSignals(text:string) {
 const row=reportedSignal(fold(text))
   .replace(/\bwater\b|(?<!海|污|河|雨|湖|降)水(?!平|分|位|体|面|库)/giu,"H2O")
   .replace(/\bsul(?:f|ph)ur dioxide\b|二氧化硫/giu,"SO2")
   .replace(/\bhydrogen sul(?:f|ph)ide\b|硫化氢/giu,"H2S");
 return new Set(Array.from(row.matchAll(anyFormula),x=>x[0]).filter(isFormula));
}

// Two independently quantified results can have different certainty.
// Only set aside the qualifier of a second, distinct target. Keep any
// shared condition (e.g. both signals were simulated) in force.
function independentlyReported(row:string,target:string) {
 const match=row.match(/\band (?:an? )?(?:potential|possible|tentative|weak|unconfirmed) (?:inference|detections?|signatures?|hints?|evidence) (?:of|for) ([A-Z][a-zA-Z0-9+]{0,13}) (?:at|with) (?:an? )?\d+(?:\.\d+)?(?:\s*(?:-|to)\s*\d+(?:\.\d+)?)?\s*(?:sigma\b|σ)/iu);
 if(!match || match.index===undefined || !isFormula(match[1]) || match[1]===target)return;
 const first=row.slice(0,match.index), after=row.slice(match.index+match[0].length);
 if(!occurrence(target).test(first) || occurrence(target).test(after) ||
    !/\d\s*(?:sigma\b|σ)/iu.test(first) || !result.test(first))return;
 // An interpretation can be uncertain even when the observation is
 // quantified. No other trailing qualification can be silently dropped.
 const rest=after.replace(/\b(?:discuss|consider|explore) possible interpretations\b/giu,"discuss interpretations");
 if(uncertain.test(rest)||indirect.test(rest)||notObservation.test(rest)||
    /\b(?:neither|both|subject to|conditional|unless|only|tentative|not|no|uncertain|unverified|may)\b/iu.test(rest))return;
 return first.trim();
}

function evidenceOnly(row:string,target:string) {
 return [...row.matchAll(occurrence(target))].some(m=>/\b(?:evidence|hints?) (?:for|of) (?:the presence of )?$/iu.test(row.slice(0,m.index)));
}

function definiteDetection(text:string) {
 return /\b(?:detect(?:ed|ing|s|ions?)?|confirm\w*|establish\w*|definit\w*)\b|检出|探测到|检测到|证实|确认/iu.test(text);
}

function observationForTarget(row:string,target:string) {
 const first=independentlyReported(row,target);
 if(first)return first;
 // A second, independently qualified detection can follow an
 // explicitly tentative one. Do not drop shared qualifiers like forecasts.
 const secondary=row.split(/,\s*(?:with |but (?:only )?)(?=(?:a |an )?(?:tentative|weak|possible|unconfirmed)\b)/iu);
 if(secondary.length===2&&occurrence(target).test(secondary[0])&&!occurrence(target).test(secondary[1])&&
    formulaList(secondary[1]).length&&/\d\s*(?:σ|sigma\b)/iu.test(secondary[0]))return secondary[0];
 const reports=row.split(/\band (?:a |the )?(?=detection \()/iu);
 if(reports.length===2&&/\btentative detection\b/iu.test(reports[0])&&
    !uncertain.test(reports[0].replace(/\btentative\b/iu,""))&&
    !occurrence(target).test(reports[0])&&occurrence(target).test(reports[1]))return reports[1];
 const clauses=row.split(/\band (?=(?:we )?(?:report|observe|detect|find|confirm)\b)/iu);
 if(clauses.length===2&&occurrence(target).test(clauses[0])&&!occurrence(target).test(clauses[1])&&
    formulaList(clauses[1]).length&&/\d\s*(?:σ|sigma\b)/iu.test(clauses[0]))return clauses[0];
 // A measured non-detection can be followed by an interpretation.
 if(nonDetectionList(row,target)&&/\b(?:was|were) not detected,/iu.test(row))
   return row.split(/(?<=not detected),/iu)[0];
 if(/\bnon[- ]?detection of\b/iu.test(row))return row.split(/\b(?:(?:is|are) consistent with|in (?:the )?light of (?:a |the )?(?:prior|previous|earlier))\b/iu)[0];
 if(nonDetectionList(row,target))return row.split(/\b(?:and|but) we (?:place|determine|set|report)\w* upper limits?\b/iu)[0];
 return row;
}

// A comparison, template or selection rule describes the method, even
// when another part of this sentence reports an actual measurement.
function contextOnly(left:string,right:string) {
 const before=left.slice(-95);
 return /\b(?:neither|rather than|instead of|(?:contamination|(?:a )?change|variations?) (?:of|in))\s+(?:the )?$/iu.test(before)
   || /\b(?:compar(?:e|ed|ison) (?:with|to)|(?:use|used|using) (?:a |the )?|(?:cut|threshold|requirement) (?:for|of) (?:a |the )?detection of)\s*$/iu.test(before)
   || /^\s*(?:is |was )?(?:a |the )?(?:comparison|template|reference|calibration|control|baseline)\b/iu.test(right)
   || /^[^,;]{0,55}\b(?:is|are|were|was) (?:masked|absent|unsupported|not confirmed)\b/iu.test(right);
}
// A background description, a weak feature or a prediction from a
// model alone does not establish a direct detection in this work.
const indirect=/\b(?:(?:method|approach|technique|strategy|procedure)s? (?:has|have|had) led to|(?:first|only|earliest) [^.;]{0,100}with [^.;]{0,55}detected$|(?:weak|faint possible|unconfirmed|possible|putative|tentative) (?:[^\s,;]+ ){0,5}(?:signals?|lines?|features?|evidence|detections?|signatures?)|(?:model|simulation)s? (?:with|for|of) [^.;]{1,90}(?:show|yield|produce|predict)s?\b|weak anti[- ]?correlation|potential (?:inference|detection))\b/iu;
const notObservation=/[?？]|\b(?:may|cannot|lack of (?:any )?evidence|(?:as )?(?:claimed|reported) in the literature|fail(?:s|ed)? to (?:confirm|reproduce)|no (?:secure|actual|credible|definitive|significant) detection|in (?:a |the )?(?:mock|synthetic|calibration|control) (?:sample|spectr\w*|dataset|data|series)|only for calibration|inject(?:ed|ion)|controversial|unsubstantiated|unsupported|not (?:statistically )?(?:significant|confirmed)|upper bounds?|syntheti\w*|predict\w*|by other (?:authors|investigators|observers)|only (?:in|for) (?:the )?(?:mock|control|template)|(?:need(?:ed)?|require[ds]?) to (?:\w+ )?detect|detection thresholds?|to be detected)\b|上界|对照组中|仅在对照|检测阈值/iu;

// A value must immediately qualify the named quantity or its detection.
// Keep table-like lists (multiple species, measurements or qualifiers) apart.
function linkedMeasurements(row:string,target:string,negative:boolean,needsValue:boolean) {
 const list=nonDetectionList(row,target);
 if(list&&!negative)return [];
 if(/\b(?:joint|combined|blended) (?:signal|feature|detection)\b/iu.test(row)&&formulaList(row).length>1)return [];
 const paired=negative||!needsValue?undefined:distributedResult(row,target);
 const hits: string[]=[];
 for(const found of row.matchAll(occurrence(target))){
  const left=row.slice(0,found.index), right=row.slice(found.index+target.length);
  if(negative ? !nonDetection(left,right) : association(left,right)){
    if(list)hits.push("");
    continue;
  }
  if(ratioTerm(left,right)||!negative&&contextOnly(left,right))continue;
  if(paired)return paired;
  // A line may be measured in one named source. Keep the parenthesized
  // source and its own uncertainty together, never a neighboring line.
  const inSource=right.match(/^\s*(?:\(\d+\s*-\s*\d+\)\s*)?(?:emission|absorption) in (?:one|a) source \([A-Z]\d{3,8}[+-]\d{3,8},\s*\d+(?:\.\d+)?\s*(?:sigma\b|σ)\)/iu);
  if(inSource)hits.push(inSource[0]);
  const significance=right.slice(0,220).match(/^(?:[^.;]|\.(?=\d)){0,195}?\b(?:with|and) (?:a )?significance of\s+\d+(?:\.\d+)?\s*(?:sigma\b|σ)/iu);
  if(significance&&!formulaList(significance[0]).length)hits.push(significance[0]);
  const zhBefore=left.match(/(?:以|在|具有)\s*\d+(?:\.\d+)?\s*σ\s*(?:的)?(?:显著性|置信度)?(?:下)?(?:检出|检测到|测得|探测到)\s*$/u);
  if(zhBefore)hits.push(zhBefore[0]);
  const zhAfter=right.match(/^\s*,?\s*(?:其)?(?:显著性|置信度)(?:为|达到|是)?\s*\d+(?:\.\d+)?\s*σ/u);
  if(zhAfter)hits.push(zhAfter[0]);
  const passive=right.match(/^\s*,\s*which (?:is|was) detected at (?:the )?\d+(?:\.\d+)?\s*(?:sigma\b|σ)/iu);
  if(passive)hits.push(passive[0]);
  const beforeName=left.match(/\bdetection \(\s*\d+(?:\.\d+)?\s*(?:sigma\b|σ)\s*\) of\s*$/iu);
  if(beforeName)hits.push(beforeName[0]);
  const part=right.slice(0,96).split(/[，,;]|\b(?:and|but|while|with respect to|for comparison)\b/iu)[0];
  const other=Array.from(part.matchAll(anyFormula)).find(o=>isFormula(o[0]));
  const nearest=other?part.slice(0,other.index):part;
  hits.push(nearest);
  const absorption=left.match(/\babsorption (?:above|at) (?:the )?\d+(?:\.\d+)?\s*[- ]?(?:sigma\b|σ) (?:level )?matching (?:the )?[^,;]{0,25}$/iu);
  if(absorption&&!formulaList(absorption[0]).length)hits.push(absorption[0]);
  const preceding=left.match(/(?<![\d.])\d+(?:\.\d+)?\s*[- ]?(?:sigma\b|σ)\s+(?:detection|identification|measurement|(?:absorption|emission) (?:signal|feature))\s+(?:of|from)\s*$/iu);
  if(preceding && !upperLimit.test(left.slice(0,preceding.index)))hits.push(preceding[0]);
 }
 return hits;
}
// Use the first attached significance. A later selection threshold or a
// reference signal must not upgrade a weak measurement. For an interval
// require its lower endpoint to satisfy the requested cutoff.
function measuredSignal(part:string) {
 const m=part.match(/(?<![\d.])(?:(\d+(?:\.\d+)?)\s*(?:-|to|至)\s*)?(\d+(?:\.\d+)?)\s*[- ]?(?:sigma\b|σ)/iu);
 if(!m)return;
 const before=part.slice(0,m.index);
 if(upperLimit.test(before)||/\b(?:cut|limit|threshold|requirement|baseline|criterion)\b|阈值|基线/iu.test(before))return;
 return {before,value:Math.min(Number(m[1]??m[2]),Number(m[2])),other:m[1]?Math.max(Number(m[1]),Number(m[2])):undefined};
}

function meets(threshold:RegExpMatchArray,part:string) {
 const signal=measuredSignal(part);
 if(!signal)return false;
 const {before,value}=signal;
 const strict=/^(?:大于(?!等于)|超过|more than|greater than|above|>(?!=))/iu.test(threshold[0]);
 const n=Number(threshold[1]);
 const greater=/\b(?:above|more than|greater than|better than)\s*$|(?:>|大于|超过)\s*$/iu.test(before);
 return strict?(value>n||value===n&&greater):value>=n;
}

// A shared lower bound applies to all positive names. For mixed detection
// and non-detection requirements, attach a lone bound to its own verb.
function signalLimits(groups:SignalGroup[],limits:RegExpMatchArray[],text:string) {
 if(!limits.length)return [];
 if(limits.length!==1)return limits.length===groups.length?limits:null;
 const [limit]=limits;
 if(!groups.some(g=>g.negative)||!groups.some(g=>!g.negative))return groups.map(()=>limit);
 const afterLimit=(limit.index??0)+limit[0].length;
 let index=groups.findIndex(g=>afterLimit<=g.at&&/^\s*(?:的?显著性|显著性下|的|of|a |an )?\s*$/iu.test(text.slice(afterLimit,g.at)));
 if(index<0)index=groups.findLastIndex(g=>g.end<=(limit.index??0));
 if(index<0)return null;
 return groups.map((_,i)=>i===index?limit:undefined);
}

// Keep target, sign and threshold together. With a single shared minimum
// all positive detections must meet it, even if reported in separate units.
// A null measurement of lag, bias or variation does not contradict a
// separate detection. This exception is for the whole-paper veto only.
// The cited observation still has to pass the original target, certainty
// and significance checks; the property statement supplies no new proof.
function contradictsDetection(left:string,right:string,allowProperty:boolean) {
  if (!association(left,right)) return false;
  if (!allowProperty || afterNegative.test(right) || !/^\s+(?:signals?|lines?|features?)\b/iu.test(right)) return true;
  const property = /\bno (?:(?:evidence of (?:a )?)?(?:(?:significant|measurable) )?(?:lag|bias|variation|mismatch|calibration errors?)(?: (?:was|were) (?:found|observed))? (?:in|between|for) (?:the )?(?:amplitudes? of the )?(?:measured )?|additional training was required to detect )$/iu.exec(left);
  return !property || notDetected.test(left.slice(0,property.index)) || association("",right);
}

function satisfiesSignals(desired:string,proof:string[],all:string[]) {
 const groups=mentionedTargets(desired);
 const limits=Array.from(desired.matchAll(lowerBound));
 const available=proof.filter(row=>!uncertain.test(row)&&!notObservation.test(row)&&!indirect.test(row));
 const observed=available.filter(row=>result.test(row));
 if(!groups.length)return limits.every(limit=>observed.some(row=>meets(limit,row)));
 const assigned=signalLimits(groups,limits,desired);
 if(!assigned)return false;
 const abstractRows=all.map(reportedSignal);
 const cited=proof.map(row=>reportedSignal(row)
   .replace(/, with no prior assumptions, (?=detected [A-Z][A-Za-z0-9]{0,13} signals?$)/gu," ")
   .replace(/^(我们|本研究)观察到了?(?=\s*[A-Z][A-Za-z0-9]{0,13}\s*信号$)/u,"$1检测到"));
 return groups.every((group,index)=>{
   const limit=assigned[index];
   const supported=(target:string)=>{
     const explicit=cited.some(row=>
       !uncertain.test(row)&&!notObservation.test(row)&&!indirect.test(row)&&!notDetected.test(row) &&
       Array.from(row.matchAll(occurrence(target))).some(m=>
         /(?:^|\b)we (?:detected|observed) (?:the )?$/iu.test(row.slice(0,m.index)) &&
         /^\s+(?:signals?|lines?|features?)(?: in [\w -]+)?$/iu.test(row.slice(m.index+target.length))));
     if(!group.negative&&abstractRows.some(row=>!uncertain.test(row)&&Array.from(row.matchAll(occurrence(target))).some(
       m=>nonDetectionList(row,target)||contradictsDetection(row.slice(0,m.index),row.slice(m.index+target.length),explicit))))return false;
     const evidence=cited.map(row=>observationForTarget(row,target))
       .filter(row=>!uncertain.test(row)&&!notObservation.test(row)&&!indirect.test(row)&&(group.negative||(result.test(row)&&!(definiteDetection(desired)&&evidenceOnly(row,target)))));
     return evidence.some(row=>linkedMeasurements(row,target,group.negative,Boolean(limit)).some(part=>!limit||meets(limit,part)));
   };
   return group.any?group.targets.some(supported):group.targets.every(supported);
 });
}

function splitProof(rows:string[]) {
 return rows.filter(row=>!uncertain.test(row.replace(/\bpreviously (?=unseen\b)/giu,'')));
}

// Promote an explicit test description, never a bare generalization claim.
// This only chooses text for review, not the outcome of verification.
export function hasGraphTestPassage(scope:string,text:string) {
 if(!asksForHeldOutGraphs(scope))return false;
 const own=sentences(text).filter(row=>!externalResult(row)&&!absentResult(row));
 return supportsEvaluationSplit(scope,splitProof(own),true);
}

export function directMeasurementGaps(scope:string,facts:string,abstract:string) {
 return prepareDirectMeasurement(scope)(facts,abstract);
}

// Reuse only the question. Each paper still supplies its own proof and
// abstract and is independently checked for a result and evaluation split.
export function prepareDirectMeasurement(scope:string) {
 const desired=reportedSignal(fold(scope));
 if(!/σ|sigma|检出|探测到|测得|检测到|detect|训练|unseen|not (?:seen|present|used)/iu.test(desired)&&!asksForHeldOutGraphs(desired))return () => [];
 return (facts:string,abstract:string) => measurementGaps(desired,facts,abstract);
}

function measurementGaps(desired:string,facts:string,abstract:string) {
 const proof=sentences(facts).filter(s=>!absentResult(s)&&!externalResult(s)), all=sentences(abstract);
 const issues:string[]=[];
 if(!satisfiesSignals(desired,proof,all))
   issues.push("Cited results do not establish the requested detection status or its significance");
 if(!supportsEvaluationSplit(desired,splitProof(proof)))
   issues.push("The cited results do not document the requested training and evaluation separation");
 return issues;
}

// A threshold in a request and an exact significance reported in a
// recommendation are distinct. Do not attach another species' stronger
// signal, a simulated value or a detection limit to a positive result.
export function supportsSignalClaims(claim:string,evidence:string[]) {
 if(!/(?:σ|sigma)/iu.test(claim))return true;
 const cited=evidence.flatMap(sentences).map(reportedSignal)
    .filter(s=>!absentResult(s)&&!externalResult(s));
 const comparisons=cited.flatMap(comparisonParts);
 for(const row of sentences(claim).map(reportedSignal)){
   if(!/\d\s*[- ]?(?:sigma\b|σ)/iu.test(row) || uncertain.test(row) || notObservation.test(row) || indirect.test(row))continue;
   let preference;
   for(const part of comparisonParts(row)){
     const level=measuredSignal(part);
     if(!level)continue;
     const peers=comparisons.filter(text=>{
       if(uncertain.test(text)||notObservation.test(text)||indirect.test(text))return false;
       const signal=measuredSignal(text);
       return signal && signal.value===level.value && signal.other===level.other;
     });
     const found=preferenceSupport(part,peers);
     if(found===false)return false;
     if(part===row)preference=found;
   }
   const names=mentionedTargets(row).filter(group=>!group.negative).flatMap(group=>group.targets);
   // Short element symbols can also be ordinary words. Require the
   // explicit detection verb here instead of treating all of them as
   // chemical formulas throughout a paper.
   for(const found of row.matchAll(measurementTarget)){
     if(/^[A-Z][a-z]?$/u.test(found[1]) && !notDetected.test(row.slice(0,found.index+found[0].length)))names.push(found[1]);
   }
   for(const m of row.matchAll(anyFormula)){
     if(!isFormula(m[0]))continue;
     // An explicitly compared model is not a molecular detection.
     // Keep the separate checks for every actual detection claim.
     if(comparedLabel(row,m.index,m[0],preference))continue;
     const after=row.slice(m.index+m[0].length);
     // "CH4 5σ", "CH4 at 5σ" and "CH4 的显著性为 5σ" are claims
     // even without a detection verb. Avoid mistaking a catalog number
     // elsewhere in the sentence for a measured species.
     if(/^\s*[:：,，(]?\s*(?:(?:at|with) (?:an? )?(?:(?:confidence|significance) of )?|(?:的)?(?:显著性|置信度)(?:为|是)?\s*)?\d+(?:\.\d+)?(?:\s*(?:-|to|至)\s*\d+(?:\.\d+)?)?\s*(?:σ|sigma\b)/iu.test(after))names.push(m[0]);
   }
   for(const target of new Set(names)){
     const claims=linkedMeasurements(row,target,false,true).map(measuredSignal).filter(v=>v!==undefined);
     if(!claims.length)continue;
     const support=cited.map(s=>observationForTarget(s,target)).filter(s=>result.test(s) && !uncertain.test(s) &&
       !notObservation.test(s) && !indirect.test(s) && !(definiteDetection(row) && evidenceOnly(s,target)))
       .flatMap(s=>linkedMeasurements(s,target,false,true)).map(measuredSignal);
     if(claims.some(v=>!support.some(u=>u&&u.value===v.value&&u.other===v.other)))return false;
   }
 }
 return true;
}
