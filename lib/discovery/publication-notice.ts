// Use the same explicit wording before triage and at final verification.
// References to a withdrawal in ordinary research prose are insufficient.
export function publicationNotice(title:string,abstract=""):"retraction"|"withdrawal"|"notice"|undefined {
  const t=typeof title==="string"?title.trim():"";
  if (/^(?:(?:publisher'?s? )?(?:retraction|withdrawal) (?:note|notice)\b|(?:retraction|withdrawal)(?: (?:of|to|for))?\s*[:：]|notice of (?:retraction|withdrawal)[:：]|撤稿(?:声明|启事|通知|公告))/iu.test(t))return "notice";
  if (/^(?:\[(?:retracted|撤稿)\]|【(?:已)?撤稿】|retracted(?: article| paper)?\s*[:：-])/iu.test(t))return "retraction";
  if (/^(?:\[withdrawn\]|withdrawn(?: article| paper)?\s*[:：-])/iu.test(t))return "withdrawal";
  const text=typeof abstract==="string"?abstract.trim().replace(/^abstract\s*[:：-]?\s*/i,""):"";
  const message=text.match(/^this (?:paper|article|preprint|manuscript|submission|work) (?:has been|was|is(?: hereby)?) (retracted|withdrawn)\b/iu)
    || text.match(/^(?:we|the authors) (?:have |hereby )?(retract(?:ed)?|withdraw(?:n)?) (?:this|our) (?:paper|article|preprint|manuscript|submission|work)\b/iu);
  if (message) return /^retract/i.test(message[1])?"retraction":"withdrawal";
  if (/^本(?:文|论文|稿件)已(?:被)?(?:撤稿|撤回)/u.test(text))return "withdrawal";
}

export type PublicationNotice = NonNullable<ReturnType<typeof publicationNotice>>;
export type RepositoryDate = {dateType?:string; date?:string; dateInformation?:string};

// An arXiv record can retain the old abstract after its current version
// has been withdrawn. Only the notice about this submission counts.
export function repositoryNotice(comment?: string): PublicationNotice|undefined {
  const text=comment?.trim().replace(/^(?:comments?|note)\s*[:：]\s*/iu,"");
  if(!text)return;
  const status=publicationNotice("",text);
  if(status)return status;
  if(/^withdrawn(?:[.!\s]*$|\s+by\s+(?:the\s+)?(?:authors?|submitters?|arxiv)\b|\s+(?:due to|because)\b)/iu.test(text))return "withdrawal";
  if(/^retracted(?:[.!\s]*$|\s+by\s+(?:the\s+)?authors?\b|\s+(?:due to|because)\b)/iu.test(text))return "retraction";
}

// Issued, Available and Updated can all follow a withdrawal. Only a later
// submission supersedes it. A version order resolves same-day changes.
export function currentWithdrawal(dates: RepositoryDate[]|undefined) {
  if(!Array.isArray(dates))return false;
  const submitted=dates.filter(d=>/^submitted$/i.test(d?.dateType||""));
  const version=(d:RepositoryDate)=>Number(d.dateInformation?.trim().match(/^v(\d{1,6})\b/i)?.[1]||0);
  const instant=(d:RepositoryDate)=>/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(d.date||"")?Date.parse(d.date!):NaN;
  return dates.some(d=>/^withdrawn$/i.test(d?.dateType||"") && !submitted.some(s=>{
    const [a,b]=[version(d),version(s)];
    if(a&&b)return b>a;
    return instant(s)>instant(d);
  }));
}

