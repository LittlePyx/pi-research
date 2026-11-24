import { quantumEditorial } from "./quantum-experiment-preview.mjs";
import type { PaperFigure, PaperFigureResult } from "./paper-figure";

export function editorialPaperFigure(doi?: string | null): PaperFigureResult | null {
  const editorial = quantumEditorial(doi);
  if (!editorial) return null;
  if (editorial.publisherFigures) {
    const [figure, ...moreFigures] = editorial.publisherFigures as PaperFigure[];
    return {status:"available", figure, moreFigures};
  }
  const image = editorial.image;
  if (image) return {status:"available",figure:{
    url:"/brief-demo/"+image.file, caption:image.alt, captionEn:image.altEn,
    label:image.label, credit:image.credit, sourceUrl:image.source, license:"by/4.0",
    version:"version" in image && image.version === "preprint" ? "preprint" : undefined,
  }};
  if (editorial.figureSource) return {status:"unavailable",figure:null,sourceUrl:editorial.figureSource};
  return null;
}
