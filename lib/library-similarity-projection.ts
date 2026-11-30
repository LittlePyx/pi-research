import {graphIdentifier} from './library-graph';
import {buildCitationSimilarity,citationProfile,type ProfiledPaper,type LibrarySimilaritySnapshot} from './library-similarity';

type LibraryGraphPaper={id:string;canonical_id:string;doi:string|null;title:string;authors:string;published_at:string|null;url:string};
const similarityScanLimit=768;
const cachedPaper=(paper:LibraryGraphPaper,links:ProfiledPaper['links']):ProfiledPaper=>({id:paper.id,canonicalId:paper.canonical_id,title:paper.title,authors:paper.authors,year:paper.published_at?.slice(0,4)||'',url:paper.url,links});
const savedLinks=(value:string|undefined):ProfiledPaper['links']=>{
  try{const result=JSON.parse(value||'{}');return Array.isArray(result.items)?result.items:[];}catch{return [];}
};

export async function savedLibrarySimilarity(db:D1Database,spaceId:string,paper:LibraryGraphPaper):Promise<LibrarySimilaritySnapshot>{
  const saved=await db.prepare('SELECT result_json,status FROM library_graph_checks WHERE space_id=? AND paper_id=?')
    .bind(spaceId,paper.id).first<{result_json:string;status:string}>();
  const origin=cachedPaper(paper,savedLinks(saved?.result_json));
  return projectLibrarySimilarity(db,spaceId,origin,saved?.status||(graphIdentifier(paper)?'pending':'missing_id'));
}

export async function projectLibrarySimilarity(db:D1Database,spaceId:string,origin:ProfiledPaper,originStatus:string):Promise<LibrarySimilaritySnapshot>{
  const profile=citationProfile(origin.links);
  const originHasLinks=Boolean(profile.references.size||profile.citing.size);
  const status={originHasLinks,originStatus,limit:similarityScanLimit};
  if(!originHasLinks)return {map:buildCitationSimilarity(origin,[]),scanned:0,...status};

  // Sort only identifiers, not complete upstream JSON documents. The final projection
  // transfers at most 12 profiles, regardless of library size or citation volume.
  const eligible=`FROM library_graph_checks g JOIN monitored_papers p ON p.id=g.paper_id AND p.space_id=g.space_id
    WHERE g.space_id=? AND g.paper_id<>? AND lower(p.canonical_id)<>? AND ('doi:'||lower(coalesce(p.doi,'')))<>?
    AND g.checked_at IS NOT NULL AND json_valid(g.result_json)`;
  const scope=[spaceId,origin.id,origin.canonicalId.toLowerCase(),origin.canonicalId.toLowerCase()];
  const [count,matches]=await Promise.all([
    db.prepare(`SELECT count(*) n ${eligible}`).bind(...scope).first<{n:number}>(),
    db.prepare(`WITH recent AS MATERIALIZED (
        SELECT g.paper_id ${eligible} ORDER BY g.checked_at DESC,g.paper_id LIMIT ?
      ), shared AS (
        SELECT DISTINCT g.paper_id,j.value->>'$.kind' AS kind,lower(j.value->>'$.canonicalId') AS work
        FROM recent r JOIN library_graph_checks g ON g.paper_id=r.paper_id
        JOIN json_each(g.result_json,'$.items') j
        WHERE ((j.value->>'$.kind')='reference' AND lower(j.value->>'$.canonicalId') IN (SELECT value FROM json_each(?)))
           OR ((j.value->>'$.kind')='citation' AND lower(j.value->>'$.canonicalId') IN (SELECT value FROM json_each(?)))
      ), weighted AS (
        SELECT paper_id,1.0/COUNT(*) OVER (PARTITION BY kind,work) AS contribution FROM shared
      ), scores AS (
        SELECT paper_id,SUM(contribution) AS numerator FROM weighted GROUP BY paper_id HAVING count(*)>=2
      )
      SELECT s.paper_id,s.numerator FROM scores s JOIN library_graph_checks g ON g.paper_id=s.paper_id
      ORDER BY s.numerator*s.numerator/max(1,json_array_length(g.result_json,'$.items')) DESC,s.paper_id LIMIT 12`)
      .bind(...scope,similarityScanLimit,JSON.stringify([...profile.references.keys()]),JSON.stringify([...profile.citing.keys()]))
      .all<{paper_id:string;numerator:number}>(),
  ]);
  const numerators=new Map(matches.results.map(row=>[row.paper_id,row.numerator]));
  const rows=matches.results.length?await db.prepare(`SELECT p.id,p.canonical_id,p.doi,p.title,p.authors,p.published_at,p.url,g.result_json
    FROM monitored_papers p JOIN library_graph_checks g ON p.id=g.paper_id AND p.space_id=g.space_id
    WHERE p.space_id=? AND p.id IN (SELECT value FROM json_each(?))`)
    .bind(spaceId,JSON.stringify([...numerators.keys()])).all<LibraryGraphPaper&{result_json:string}>():{results:[]};
  const map=buildCitationSimilarity(origin,rows.results.map(row=>cachedPaper(row,savedLinks(row.result_json))),numerators);
  return {map,scanned:Math.min(count?.n||0,similarityScanLimit),eligible:count?.n||0,...status};

}
