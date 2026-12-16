import { namesExplicitBound } from "./bound-direction.ts";

// Discovery, prioritization and verification share one interpretation of
// positive requirements. Keep the user's original wording for the reviewer.
const requestZh=/找|推荐(?!系统|算法|模型|机制|技术|服务)|请(?:列出|提供|筛选|搜索|检索|给我)|想(?:看|要|了解)|(?:只|仅)(?:看|要|限|收录|关注|考虑|接受|推荐)|要求|重建|检出|探测到|测得|检测到|训练(?:时|中)|必须|需要|给出|证明|通过|比较|测量|研究问题|实测|至少|不少于|不低于|至多|不超过/u;
const requestEn=/\b(?:find|recommend|prove|show me|looking for|(?:i|we) (?:need|want|seek)|list (?:the |all |recent )?(?:papers|articles|studies)|only|must|requir(?:e[sd]?|ing|ements?)|studies (?:of|that)|using|unseen|detect(?:ions?|ed|ing)?|reconstruct(?:ions?|ing|ed|s)?|which|whether|how|measure(?:s|d|ments?)?|estimat(?:e[ds]?|ing|ion)|compar(?:e[ds]?|ing)|at (?:least|most)|minimum|worst[- ]case|relative error|convergence guarantee|empirical evidence)\b/iu;
// Compact research queries often omit "find". An explicit cutoff, result
// type or evaluation split is still a condition to be evidenced.
const specified=/定量结果|图未(?:参与|用于)训练|相对误差|收敛(?:保证|率|界)|(?:留出|未(?:曾)?见(?:过)?|未(?:参与|用于)训练)(?:的)?(?:整张)?图(?!片|像|形)|(?:训练集以外|独立测试集).{0,22}(?:评估|测试)|\b(?:held[- ]out|excluded from training|not (?:seen|present|used) (?:at|during|in|for) training|test(?:ed|ing)? on|convergence (?:rates?|bounds?|guarantees?))\b/iu;
// People often enter a desired result as a noun phrase instead of a
// command. An explicit bound or guarantee still needs its own citation.
const namedResult = /\b(?:measuring|convergence results?|coverage guarantees?|sufficient conditions? for|a (?:posteriori|priori) error (?:analysis|estimat(?:es?|ion|ors?))|(?:experimental|observational|reporting) evidence (?:for|of))\b|收敛结果|覆盖(?:率)?保证|充分条件|(?:后验|先验)误差(?:估计|分析)|(?:观测|实验)证据/iu;
const cutoff=/(?:至少|至多|达到|超过|大于|小于|低于|高于|少于|不(?:超|低于|高于)|[<>]=?|[≥≤]|\b(?:over|under|above|below|less than|more than|at most|within|maximum|higher than|lower than))\s*\d|\b\d+(?:\.\d+)?\s*[%\w-]{0,12}(?: \w+){0,2} or (?:less|more|fewer|higher|lower)\b/iu;
const limitStart=/^(?:至少|至多|不少于|不低于|不超过|不得超过|上限|下限|[<>]=?|[≥≤]|(?:at (?:least|most)|minimum|maximum|no (?:less|more|fewer) than)\b)/iu;
const waived=/^(?:不是必须(?:的)?|非必须(?:的)?|非硬性(?:条件|要求)|(?:it )?(?:(?:is|are) )?not (?:required|mandatory|necessary)|(?:optional|if available))[.。]?$/iu;
const independence=/^(?:无[须需]|不需要|不用).{0,80}(?:的(?:方法|算法|模型|系统|方案|工具|研究|实验|论文|技术)|即可|就能|也能|仍能)/u;
const ancillary=/^(?:无[须需]|不需要|不用)(?:开源|重复实验|发表|发布|提供|给出|包括|对比|比较|附带|列出|有|限定|公开|说明|误差界|[上下]界|[上下]限(?!制|定)|数据集|代码|论文|综述|手稿)/u;
const optionalTail=/^[^,，]{1,76}(?:不是(?:必须(?:的)?|硬性(?:条件|要求))|可选|\b(?:is|are) (?:optional|not required|not mandatory))[.!]?$/iu;
const explicitOrder=/^(?:要(?:有|求|给出|提供|比较|包含|在|用)|需(?:有|提供|比较|给出|在|覆盖|用)|include\b)|\b(?:is|are) (?:required|mandatory)\b|\bmust\b|必须/iu;
const optional=/^(?:优先|偏好|最好|希望尽量|不(?:排除|强制|要求|强求)|no need (?:for|to)\b|(?:i |we )?prefer(?:ably|red)?\b|ideally\b|if possible\b|(?:do not|don't|never) (?:exclude|require)\b)/iu;
const exclusion=/^(?:排除|不(?:包括|考虑|关注|纳入|含|接受)|不要|不能|不得|剔除|去掉|(?:exclude|excluding|omit|avoid|do not include|don't include|except|no)\b)/iu;
const inlineExclusion=/(?<!不)排除|不包括|不考虑|不关注|不纳入|(?<!not |don't |never )\b(?:excluding|exclude|but not|do not include|omit)\b/iu;
const bound=/^(?:(?:不能|不得|不要)(?:少于|低于|小于|大于|高于|超过)|no (?:less|more|fewer|greater|later|earlier)\b)/iu;
const directive=/^(?:找|只(?:看|要|收录|接受|考虑)|仅(?:限|看|收录|接受|考虑)|要求|给出|证明|必须|需要|须(?:有|给出|提供)|(?:give|report|provide|prove|measure|must|require[sd]?|only|we need)\b)/iu;
const qualifier=/^(?:(?:并且|同时|但是|但|并|请|且|再|先|也)|(?:and|but|please)\s+){1,3}/iu;

// Keep a postposed exclusion separate even after a comma. Restrict it
// to a single direction, never a threshold, waiver or mixed instruction.
const boundOnly=/^(不要|排除|不考虑|不纳入|不接受)?(?:只|仅仅?)(?:(?:给出|给|证明|得到|提供|推导|报告|讨论|涉及|包含|有)了?)?\s*([上下])界(?:或(?:只|仅)?(?:讨论|研究)(?:其[它他])(?:图)?问题)?(?:的(?:论文|工作|文章|研究)?)?(不算(?:数|在内)?|不纳入|不考虑|不接受)?[.]?$/u;
const englishOnly=/^(?:(?:an? )?(upper|lower)[- ]bounds? alone|(?:(?:papers?|studies|articles) (?:that |which )?)?only (?:(?:giv(?:e|ing)|report(?:ing)?|prov(?:e|ing)|provid(?:e|ing)|establish(?:ing)?) )?(?:an? )?(upper|lower)[- ]bounds?) (?:(?:do|does) not count|(?:is|are) (?:not (?:sufficient|enough)|insufficient))[.]?$/iu;
// An exclusion can list other objects alongside the unwanted bound.
// Accept a closed list of neighbouring topics, not arbitrary text after
// "or": an alternative request, waiver or numeric cutoff must stay visible.
const otherObject=/^(?:(?:results?|bounds?) (?:on|for) )?(?:(?:an? |the )?(?:other|unrelated|different|another) (?:graph |channel |matching )?(?:problems?|models?|channels?|resources?|settings?)|(?:adversarial|erasure|substitution|insertion|nonbinary) (?:codes?|channels?))$/iu;
const qualifiedSide=/^(?:an? )?(upper|lower)[- ]bounds?( alone| by (?:itself|themselves))?(?: or |, )(.*?)( alone| by (?:itself|themselves))?$/iu;
const nearOnly=/ (?:do(?:es)? not (?:count|suffice|answer the question)|(?:is|are) (?:not (?:sufficient|enough)|insufficient|(?:only |merely )?(?:adjacent|related(?: work)?)))[.]?$/iu;
const otherObjectZh=/^(?:只|仅)?(?:(?:讨论|研究|涉及|针对|考虑)了?)?(?:其[他它]|别的|不同的?|无关的?)(?:图|匹配)?(?:问题|信道|模型|任务|场景)$|^(?:对抗|擦除|插入|替换|非二元)(?:删除)?(?:码|信道)$/u;
function neighbouringBound(text:string){
  if(text.length>210)return;
  const zh=/^(?:只|仅仅?)(?:(?:给出|提供|证明|有)了?)?([上下])界(?:或(?:者)?|、)(.+?)(?:的(?:论文|工作)?)?(?:不算(?:数|在内)?|不纳入|不考虑|不接受|不够|只算相关)[.]?$/u.exec(text);
  if(zh&&zh[2].split(/、|或(?:者)?/u).every(s=>otherObjectZh.test(s)))return zh[1]==="上"?"upper":"lower";
  const tail=nearOnly.exec(text);
  if(!tail)return;
  const list=qualifiedSide.exec(text.slice(0,tail.index));
  if(list&&(list[2]||list[4])&&list[3].split(/, (?:or )?| or /iu).every(s=>otherObject.test(s)))
    return list[1].toLowerCase()==="upper"?"upper":"lower";
}
export function excludedBoundOnly(text:string) {
  const action=text.trim().replace(qualifier,"").trimStart();
  const zh=boundOnly.exec(action);
  if (zh && Boolean(zh[1])!==Boolean(zh[3])) return zh[2]==="上"?"upper":"lower";
  const match=englishOnly.exec(action);
  if (match) return (match[1]||match[2]).toLowerCase()==="upper"?"upper":"lower";
}

function classify(text:string) {
  const action=text.replace(qualifier,"").trimStart();
  if (independence.test(action)) return "required";
  if (optional.test(action) || waived.test(action) || ancillary.test(action) ||
      (!directive.test(action) && !exclusion.test(action) && optionalTail.test(action))) return "optional";
  if (bound.test(action) || /^(?:无[须需]|不需要|不用)(?:微调|标注|监督|预训练|训练|重训|再训练)/u.test(action)) return "required";
  if (excludedBoundOnly(text) || exclusion.test(action) || /^but not\b/iu.test(text)) return "exclude";
  if (directive.test(action) || explicitOrder.test(action) || /^(?:并|同时)/u.test(text)) return "required";
  return "topic";
}

// Keep lists, alternatives, decimal points, abbreviations and thousands
// separators intact. A comma only separates an explicit new instruction.
const sentence=/[。；;！？!?\n]+|(?<!\b(?:e\.g|i\.e|al|vs|Dr|Prof|Fig|Eq|[A-Z]\.[A-Z]))\.\s+(?=[A-Z])/iu;
const separator=/([，,]\s*|\s+(?=but\s+)|(?=但(?:必须|要求|不能|不得|需要|至少|至多|要有|要给出)))/iu;
function parts(scope:string) {
  const clauses:string[]=[];
  for(const line of (scope||"").split(sentence)) {
    const chunks=line.split(separator);
    let part=chunks[0];
    for(let i=1;i<chunks.length;i+=2) {
      const next=chunks[i+1];
      // Keep a cutoff with its subject. Following an optional request or
      // exclusion it starts a new requirement, otherwise "prefer X, at least
      // Y" could silently discard the only measurable constraint.
      const prior=classify(part.trimStart());
      const separateLimit=(prior==="optional"||prior==="exclude") &&
        limitStart.test(next.trimStart().replace(qualifier,"").trimStart());
      if(!separateLimit && !excludedBoundOnly(part) && classify(next.trimStart())==="topic") part+=chunks[i]+next;
      else {
        if(part.trim()) clauses.push(part.trim());
        part=next;
      }
    }
    if(part.trim()) clauses.push(part.trim());
  }
  return clauses.map(text=>({text,kind:classify(text)}));
}

export function requiredScopeClauses(scope="") {
  const clauses=parts(scope).filter(c=>c.kind!=="optional");
  if (!/[?？]/u.test(scope) && !clauses.some(({text,kind})=>kind!=="topic" ||
    requestZh.test(text) || requestEn.test(text) || specified.test(text) || namedResult.test(text) ||
    namesExplicitBound(text) || cutoff.test(text) || inlineExclusion.test(text))) return [];
  return [...new Set(clauses.map(c=>c.text).filter(text=>text.length>=3 || (text.length===2 && /\p{Script=Han}/u.test(text))))];
}

export function positiveResearchScope(scope:string) {
  // An exclusion never becomes a positive search term. Resume at the next
  // instruction even when a user listed exclusions before the main goal.
  return parts(scope).filter(c=>c.kind==="topic" || c.kind==="required")
    .map(c=>c.text.split(inlineExclusion)[0].trim()).filter(Boolean).join(" ");
}

// Discovery keeps its existing admission rules. During verification a
// compound exclusion still needs its own direct, correctly directed result.
export function boundEvidenceRequest(clauses:string[], scope:string) {
  let mixed=false;
  const excluded=clauses.map(text=>{
    const side=excludedBoundOnly(text);
    if(side)return side;
    const other=neighbouringBound(text.trim().replace(qualifier,"").trimStart());
    if(other)mixed=true;
    return other;
  });
  const focus=mixed ? clauses.filter((_,i)=>!excluded[i]).map(positiveResearchScope).filter(Boolean).join(" ") : positiveResearchScope(scope);
  return {focus,excluded};
}
