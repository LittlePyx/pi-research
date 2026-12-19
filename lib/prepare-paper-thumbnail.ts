import type { PaperFigureResult } from "./paper-figure";
import { directOriginalKey, curatedPaperThumbnail, paperThumbnailKey, PDF_THUMBNAIL_BYTES, rasterImageContentType, reusableThumbnailUrl, thumbnailMetadata } from "./paper-thumbnail";

export type ThumbnailPaper = { id: string; doi: string | null; url: string; canonicalId: string };
async function readImageBytes(response:Response,limit:number){
  if(!response.ok||!response.body||Number(response.headers.get("Content-Length"))>limit){
    await response.body?.cancel();
    return;
  }
  const reader=response.body.getReader(),chunks:Uint8Array[]=[];
  let size=0;
  try{
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>limit){await reader.cancel();return}
      chunks.push(value);
    }
  }finally{reader.releaseLock()}
  const bytes=new Uint8Array(size);
  let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength}
  return bytes;
}

export async function preparePaperThumbnail(
  db: D1Database, spaceId: string, paper: ThumbnailPaper,
  loadFigure: () => Promise<PaperFigureResult | null>, images?: ImagesBinding,
  knownFigure = false,
) {
  if (curatedPaperThumbnail(paper)) return;
  const key = paperThumbnailKey(spaceId, paper);
  const now = new Date();
  const lease = new Date(now.getTime() + 30_000).toISOString();
  const claim = await db.prepare(`INSERT INTO paper_thumbnails(paper_key,state,next_attempt_at)
    VALUES(?,'pending',?) ON CONFLICT(paper_key) DO UPDATE SET state=CASE WHEN length(image)>0 AND state='ready' THEN 'ready' ELSE 'pending' END, next_attempt_at=excluded.next_attempt_at
    WHERE (paper_thumbnails.state!='ready' OR COALESCE(length(paper_thumbnails.image),0)=0 OR
      (? AND json_valid(metadata_json) AND json_extract(metadata_json,'$.storedOriginal') IS NULL AND next_attempt_at<=?))
      AND (paper_thumbnails.next_attempt_at<=? OR (? AND (paper_thumbnails.state IN ('unavailable','ready')
        OR (paper_thumbnails.state='deferred' AND paper_thumbnails.next_attempt_at>?))))`)
    .bind(key, lease, knownFigure ? 1 : 0, now.toISOString(), now.toISOString(), knownFigure ? 1 : 0, new Date(now.getTime()+15*60_000).toISOString()).run();
  if (!claim.meta.changes) return;
  let saved = false;
  let outcome = "deferred";
  try {
    const result = await loadFigure();
    const figure = result?.figure;
    const source = reusableThumbnailUrl(figure);
    if (!source || !figure) { outcome = "unavailable"; return; }
    const signal = AbortSignal.timeout(6000);
    let response = await fetch(source, { redirect: "manual", signal });
    if (source.startsWith("https://ndownloader.figshare.com/files/") && [302, 303, 307].includes(response.status)) {
      const location = response.headers.get("location");
      await response.body?.cancel();
      if (!location || !URL.canParse(location)) return;
      const target = new URL(location);
      if (target.origin !== "https://44c1cec316ec56bca76dfd65d2882b20.r2.cloudflarestorage.com" || target.username || target.password) return;
      response = await fetch(target, { redirect: "manual", signal });
    }
    const storageLimit=1_500_000;
    const original = await readImageBytes(response,images?5_000_000:storageLimit);
    if(!original||!rasterImageContentType(original))return;
    const resized = images && await (async()=>{
      const stream=new Response(original).body!;
      const image=(await images.input(stream).transform({width:288,height:216,fit:"scale-down"})
        .output({format:"image/webp",quality:75})).response();
      const bytes=await readImageBytes(image,PDF_THUMBNAIL_BYTES);
      return bytes&&rasterImageContentType(bytes)==="image/webp"?bytes:undefined;
    })().catch(()=>undefined);
    const full=original.byteLength<=storageLimit?original:images&&await (async()=>{
      const rendered=(await images.input(new Response(original).body!).transform({width:1600,height:1600,fit:"scale-down"})
        .output({format:"image/webp",quality:90})).response();
      const data=await readImageBytes(rendered,storageLimit);
      return data&&rasterImageContentType(data)==="image/webp"?data:undefined;
    })().catch(()=>undefined);
    const bytes=resized||full;
    if(!bytes)return;
    const separate=Boolean(resized&&full);
    const metadata = { ...thumbnailMetadata(figure, ""), originalUrl: source, storedOriginal: full ? (separate ? "separate" : "preview") : undefined, caption: figure.caption, captionEn: figure.captionEn };
    const writePreview=db.prepare(`UPDATE paper_thumbnails SET state='ready', image=?, metadata_json=?,
      updated_at=CURRENT_TIMESTAMP WHERE paper_key=? AND next_attempt_at=?`).bind(bytes, JSON.stringify(metadata), key, lease);
    if(separate&&full){
      // The lease predicate and both writes share one transaction.
      const writeOriginal=db.prepare(`INSERT INTO paper_thumbnails(paper_key,state,image,metadata_json)
        SELECT ?,'ready',?,? WHERE EXISTS(SELECT 1 FROM paper_thumbnails WHERE paper_key=? AND next_attempt_at=?)
        ON CONFLICT(paper_key) DO UPDATE SET state='ready',image=excluded.image,metadata_json=excluded.metadata_json,updated_at=CURRENT_TIMESTAMP`)
        .bind(directOriginalKey(spaceId,paper),full,JSON.stringify(metadata),key,lease);
      const [,preview]=await db.batch([writeOriginal,writePreview]);
      saved=Boolean(preview.meta.changes);
    }else saved=Boolean((await writePreview.run()).meta.changes);
    if(saved)return bytes;
  } finally {
    if (!saved) await db.prepare(`UPDATE paper_thumbnails SET state=CASE WHEN length(image)>0 AND state='ready' THEN 'ready' ELSE ? END, next_attempt_at=?, updated_at=CURRENT_TIMESTAMP
      WHERE paper_key=? AND next_attempt_at=?`).bind(outcome,new Date(Date.now()+(outcome==="deferred"?5*60_000:12*3600_000)).toISOString(),key,lease).run();
  }
}
