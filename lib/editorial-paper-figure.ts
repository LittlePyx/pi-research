import { quantumEditorial } from "./quantum-experiment-preview.mjs";
import type { PaperFigure, PaperFigureResult } from "./paper-figure";

export function editorialPaperFigure(doi?: string | null): PaperFigureResult | null {
  if (doi?.trim().toLowerCase()==="10.1364/prj.601824") return {
    status:"source_only",figure:null,sourceNote:"subscription",
    sourceUrl:"https://opg.optica.org/prj/upcoming_pdf.cfm?id=601824",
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
