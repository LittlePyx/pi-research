export type OverviewPaper = {
  doi?: string | null;
  summaryZh?: string; summaryEn?: string;
  problemZh?: string; problemEn?: string;
  methodZh?: string; methodEn?: string;
  contributionZh?: string; contributionEn?: string;
  verificationStatus?: string;
  citedMeasurement?: boolean;
};

export function paragraph(parts: Array<string | undefined>, locale: "zh" | "en") {
  const used: string[] = [];
  const normalize = (value:string) => value.replace(/[\s。.!！?？]+/g,"").toLowerCase();
  for(const part of parts){
    const sentence=part?.trim().replace(/\s+/g," ");
    if(!sentence)continue;
    const normalized=normalize(sentence);
    if(!normalized||used.some(text=>normalize(text).includes(normalized)))continue;
    used.push(/[。.!！?？]$/.test(sentence)?sentence:sentence+(locale==="zh"?"。":"."));
  }
  return used.length ? used.join(locale==="zh"?"":" ") : null;
}

// A missing public illustration bundle must never hide a verified summary.
export function verifiedOverview(paper: OverviewPaper, locale: "zh" | "en"): string | null {
  if(!["verified","revised"].includes(paper.verificationStatus||""))return null;
  const summary=locale==="zh"?paper.summaryZh:paper.summaryEn;
  const limit=locale==="zh"?120:235;
  if((summary?.trim().length||0)>=limit)return paragraph([summary],locale);
  if (paper.citedMeasurement===true && summary?.trim()) {
    return locale==="zh" ? paragraph([paper.problemZh,paper.methodZh,summary],locale)
      : paragraph([paper.problemEn,paper.methodEn,summary],locale);
  }
  return locale==="zh"
    ? paragraph([paper.problemZh,paper.methodZh,paper.contributionZh,!(paper.problemZh&&paper.methodZh&&paper.contributionZh)?summary:undefined],locale)
    : paragraph([paper.problemEn,paper.methodEn,paper.contributionEn,!(paper.problemEn&&paper.methodEn&&paper.contributionEn)?summary:undefined],locale);
}
