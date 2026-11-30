import type { SimilarityMap, SimilarityPaper } from './library-similarity';

export type GraphOrigin = Pick<SimilarityPaper, 'id' | 'title' | 'authors' | 'year' | 'canonicalId'>;

export function normalizeOriginQuery(query: string) {
  const value = query.trim().slice(0,240).toLowerCase();
  const doi = value.replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/, '');
  const arxiv = doi.replace(/^(?:10\.48550\/arxiv\.|arxiv:\s*|https?:\/\/(?:www\.|export\.)?arxiv\.org\/(?:abs|pdf|html)\/)/i, '');
  const id = arxiv.match(/^((?:[a-z-]+(?:\.[a-z-]+)?\/\d{7}|\d{4}\.\d{4,5}))(?:v\d+)?(?:\.pdf)?(?:[?#].*)?$/i);
  return id?.[1] || doi;
}

export function partitionOriginNeighbors(first: SimilarityMap, second: SimilarityMap) {
  const key = (paper: SimilarityPaper) => (paper.canonicalId || paper.id).trim().toLowerCase();
  const origins = new Set([key(first.origin), key(second.origin)]);
  const neighbors = (map: SimilarityMap) => new Map(map.papers.filter(p=>!origins.has(key(p))).map(p=>[key(p),p]));
  const left = neighbors(first), right = neighbors(second);
  return {
    shared: [...left].filter(([id])=>right.has(id)).map(([,paper])=>paper),
    firstOnly: [...left].filter(([id])=>!right.has(id)).map(([,paper])=>paper),
    secondOnly: [...right].filter(([id])=>!left.has(id)).map(([,paper])=>paper),
  };
}