import { quantumEditorial } from "./quantum-experiment-preview.mjs";

type OverviewPaper = {
  doi?: string | null;
  summaryZh?: string; summaryEn?: string;
  problemZh?: string; problemEn?: string;
  methodZh?: string; methodEn?: string;
  contributionZh?: string; contributionEn?: string;
  verificationStatus?: string;
};

function paragraph(parts: Array<string | undefined>, locale: "zh" | "en") {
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

export function paperOverview(paper: OverviewPaper | null, locale: "zh" | "en"): string | null {
  if(!paper)return null;
  const editorial=quantumEditorial(paper.doi);
  if(editorial?.key==="hybrid-dot-teleportation"){
    return locale==="zh"
      ? "这篇论文属于光量子网络实验。这个领域关心如何让不同节点产生的光子协同传输量子态，难点之一是独立光源发出的光子难以匹配。团队用应变和磁场调谐两枚不同的量子点，在中间节点做贝尔态测量，经光纤和 270 米自由空间链路传送偏振量子态。混合链路在 30 皮秒符合时间窗下测得平均保真度 0.80 ± 0.04，高于经典上限 2/3。"
      : "This experiment addresses how photonic quantum networks can transfer quantum states using photons from separate sources. The team tuned two dissimilar quantum dots with strain and magnetic fields and performed a Bell-state measurement to teleport a polarization state over a hybrid link that included 270 meters of free space. The hybrid link achieved a mean fidelity of 0.80 ± 0.04 in a 30 ps coincidence window, above the classical limit of 2/3.";
  }
  if(editorial){
    const field=editorial.role?.split("·")[0].trim();
    return locale==="zh"
      ? paragraph([field?"论文关注"+field:undefined,editorial.finding,editorial.reason],locale)
      : paragraph([editorial.readingExcerpt.contextEn],locale);
  }
  if(!["verified","revised"].includes(paper.verificationStatus||""))return null;
  const summary=locale==="zh"?paper.summaryZh:paper.summaryEn;
  const limit=locale==="zh"?120:235;
  if((summary?.trim().length||0)>=limit)return paragraph([summary],locale);
  return locale==="zh"
    ? paragraph([paper.problemZh,paper.methodZh,paper.contributionZh,!(paper.problemZh&&paper.methodZh&&paper.contributionZh)?summary:undefined],locale)
    : paragraph([paper.problemEn,paper.methodEn,paper.contributionEn,!(paper.problemEn&&paper.methodEn&&paper.contributionEn)?summary:undefined],locale);
}
