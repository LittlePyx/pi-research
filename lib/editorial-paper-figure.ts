import { quantumEditorial } from "./quantum-experiment-preview.mjs";
import type { PaperFigure, PaperFigureResult } from "./paper-figure";

const chipHomFullText = "https://www.researching.cn/ArticlePdf/m00072/2026/14/12/5262.pdf";

export function editorialPaperFigure(doi?: string | null): PaperFigureResult | null {
  if (doi?.trim().toLowerCase()==="10.1364/prj.601824") return {
    status:"source_only",figure:null,sourceNote:"public_pdf",sourceUrl:chipHomFullText,
    linkedFigures:[
      ["1",2,"芯片与实验装置","Photonic chip and experimental setup"],
      ["2",4,"双光子干涉测量","Two-photon interference measurements"],
      ["3",5,"高维干涉结果","High-dimensional interference results"],
      ["4",6,"纠缠态制备与验证","Entangled-state preparation and verification"],
    ].map(([label,page,caption,captionEn])=>({
      label:String(label),sourceUrl:chipHomFullText+"#page="+page,caption:String(caption),captionEn:String(captionEn),
    })),
  };
  const editorial = quantumEditorial(doi);
  if (!editorial) return null;
  if (editorial.publisherFigures) {
    const [figure, ...moreFigures] = editorial.publisherFigures as PaperFigure[];
    return {status:"available", figure, moreFigures, linkedFigures:editorial.linkedFigures};
  }
  const image = editorial.image;
  if (image) return {status:"available",figure:{
    url:"/brief-demo/"+image.file, caption:image.alt, captionEn:image.altEn,
    label:image.label, credit:image.credit, sourceUrl:image.source, license:"by/4.0",
    version:"version" in image && image.version === "preprint" ? "preprint" : undefined,
  }};
  if (editorial.figureSource) return {
    status:editorial.sourceNote?"source_only":"unavailable",
    figure:null,sourceUrl:editorial.figureSource,sourceNote:editorial.sourceNote,
  };
  return null;
}
