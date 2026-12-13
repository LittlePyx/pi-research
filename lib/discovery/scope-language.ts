// Discovery, prioritization and verification share one interpretation of
// positive requirements. Keep the user's original wording for the reviewer.
const requestZh=/找|推荐(?!系统|算法|模型|机制|技术|服务)|请(?:列出|提供|筛选|搜索|检索|给我)|想(?:看|要|了解)|(?:只|仅)(?:看|要|限|收录|关注|考虑|接受|推荐)|要求|重建|检出|探测到|测得|检测到|训练(?:时|中)|必须|需要|给出|证明|通过|比较|测量|研究问题|实测|至少|不少于|不低于|至多|不超过/u;
const requestEn=/\b(?:find|recommend|prove|show me|looking for|(?:i|we) (?:need|want|seek)|list (?:the |all |recent )?(?:papers|articles|studies)|only|must|requir(?:e[sd]?|ing|ements?)|studies (?:of|that)|using|unseen|detect(?:ions?|ed|ing)?|reconstruct(?:ion|ing|ed|s)?|which|whether|how|measure(?:s|d|ments?)?|estimat(?:e[ds]?|ing|ion)|compar(?:e[ds]?|ing)|at (?:least|most)|minimum|worst[- ]case|relative error|convergence guarantee|empirical evidence)\b/iu;
const optional=/^(?:优先|偏好|最好|希望尽量|不(?:排除|强制|要求)|(?:i |we )?prefer(?:ably|red)?\b|ideally\b|if possible\b|(?:do not|don't|never) (?:exclude|require)\b)/iu;
const exclusion=/^(?:排除|不(?:包括|考虑|关注|纳入|含|接受)|不要|不能|不得|剔除|去掉|(?:exclude|excluding|omit|avoid|do not include|don't include|except|no)\b)/iu;
const inlineExclusion=/(?<!不)排除|不包括|不考虑|不关注|不纳入|(?<!not |don't |never )\b(?:excluding|exclude|but not|do not include|omit)\b/iu;
const bound=/^(?:(?:不能|不得|不要)(?:少于|低于|小于|大于|高于|超过)|no (?:less|more|fewer|greater|later|earlier)\b)/iu;
const directive=/^(?:找|只(?:看|要|收录|接受|考虑)|仅(?:限|看|收录|接受|考虑)|要求|给出|证明|必须|需要|须(?:有|给出|提供)|(?:give|report|provide|prove|measure|must|require[sd]?|only|we need)\b)/iu;
const qualifier=/^(?:(?:并且|同时|但是|但|并|请|且|再|先)|(?:and|but|please)\s+){1,3}/iu;

function classify(text:string) {
  const action=text.replace(qualifier,"").trimStart();
  if (optional.test(action)) return "optional";
  if (bound.test(action)) return "required";
  if (exclusion.test(action) || /^but not\b/iu.test(text)) return "exclude";
  if (directive.test(action) || /^(?:并|同时)/u.test(text)) return "required";
  return "topic";
}

// Keep lists, alternatives, decimal points, abbreviations and thousands
// separators intact. A comma only separates an explicit new instruction.
const sentence=/[。；;！？!?\n]+|(?<!\b(?:e\.g|i\.e|al|vs|Dr|Prof|Fig|Eq|[A-Z]\.[A-Z]))\.\s+(?=[A-Z])/iu;
const separator=/([，,]\s*|\s+(?=but\s+)|(?=但(?:必须|要求|不能|不得|需要)))/iu;
function parts(scope:string) {
  const clauses:string[]=[];
  for(const line of (scope||"").split(sentence)) {
    const chunks=line.split(separator);
    let part=chunks[0];
    for(let i=1;i<chunks.length;i+=2) {
      const next=chunks[i+1];
      if(classify(next.trimStart())==="topic") part+=chunks[i]+next;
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
    requestZh.test(text) || requestEn.test(text) || inlineExclusion.test(text))) return [];
  return [...new Set(clauses.map(c=>c.text).filter(text=>text.length>=3 || (text.length===2 && /\p{Script=Han}/u.test(text))))];
}

export function positiveResearchScope(scope:string) {
  // An exclusion never becomes a positive search term. Resume at the next
  // instruction even when a user listed exclusions before the main goal.
  return parts(scope).filter(c=>c.kind==="topic" || c.kind==="required")
    .map(c=>c.text.split(inlineExclusion)[0].trim()).filter(Boolean).join(" ");
}
