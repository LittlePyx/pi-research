import { quantumEditorial } from "./quantum-experiment-preview.mjs";

import { paragraph, verifiedOverview, type OverviewPaper } from "./verified-overview.ts";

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
  return verifiedOverview(paper,locale);
}
