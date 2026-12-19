import { parse, type DefaultTreeAdapterTypes } from "parse5";
import { normalizePublicationDoi } from "./registry-doi.ts";
import type {JournalIdentity} from "./registry-identities.ts";

type Node = DefaultTreeAdapterTypes.Node;
const fold=(s:string)=>s.normalize("NFKC").replace(/\s+/gu,"").toLowerCase();
const attr=(n:Node,key:string)=>"attrs" in n ? n.attrs.find(a=>a.name===key)?.value || "" : "";
function visit(node:Node, matches:(n:Node)=>boolean, result:Node[] = []):Node[] {
  if (matches(node)) result.push(node);
  if ("childNodes" in node) node.childNodes.forEach(n=>visit(n,matches,result));
  return result;
}
function content(node:Node):string {
  if ("value" in node) return node.value;
  if (!("childNodes" in node) || ("tagName" in node && ["script","style","nav","aside","footer"].includes(node.tagName))) return "";
  return node.childNodes.map(content).join("");
}
function publicEndpoint(raw:string) {
  try {
    const u=new URL(raw);
    if(u.protocol!=="https:" || u.port || u.username || u.password || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(u.hostname)
      || /(?:^|\.)(?:local|internal|localhost|test|invalid|example|onion)$/.test(u.hostname)) return null;
    u.hash=""; return u;
  } catch {return null;}
}
export function samePublisher(a:JournalIdentity,b:JournalIdentity) {
  if (!a.registrant || a.registrant!==b.registrant || !a.landingUrl || !b.landingUrl) return false;
  const ah=publicEndpoint(a.landingUrl)?.hostname,bh=publicEndpoint(b.landingUrl)?.hostname;
  return !!ah && !!bh && (ah===bh || ah.endsWith("."+bh) || bh.endsWith("."+ah));
}
export async function fingerprintPublishedArticle(html:string, record:JournalIdentity) {
  const dom=parse(html);
  // DOI in a bibliography, download link or related article is not a self-identifier.
  const identifiers=visit(dom,n=>attr(n,"id")==="pub-id::doi" ||
    ("tagName" in n && n.tagName==="meta" && ["citation_doi","dc.identifier.doi","dc.identifier"].includes(attr(n,"name").toLowerCase())));
  const declared=new Set(identifiers.map(n=>normalizePublicationDoi(attr(n,"content") || content(n).trim().replace(/^doi\s*:\s*/i,""))).filter(Boolean));
  if(declared.size!==1 || !declared.has(record.doi)) return null;
  const bodies=visit(dom,n=>attr(n,"itemprop")==="articleBody" || /(?:^|\s)(?:showtext|article-body|article__body|article-fulltext)(?:\s|$)/.test(attr(n,"class")));
  if(bodies.length!==1) return null;
  const bodyNode=bodies[0];
  // Figures, equations and tables can distinguish works with identical paragraphs.
  const unsupported=visit(bodyNode,n=>n!==bodyNode && "tagName" in n &&
    !/^(?:p|h[1-6]|li|ol|ul|div|section|span|b|strong|i|em|br|sup|sub)$/.test(n.tagName));
  if(unsupported.length) return null;
  const paragraphs=visit(bodyNode,n=>"tagName" in n && /^(?:p|h[1-6]|li)$/.test(n.tagName));
  if(fold(content(bodyNode))!==fold(paragraphs.map(content).join(""))) return null;
  const blocks=paragraphs
    .map(n=>content(n).normalize("NFC").replace(/\s+/gu," ").trim()).filter(Boolean);
  const titleIndex=blocks.slice(0,3).findIndex(text=>fold(text)===fold(record.title));
  if(titleIndex<0 || blocks.length<12) return null;
  const byline=blocks[titleIndex+1] || "";
  if (!byline || byline.length>160 || /^(?:editor(?:ial office)?|admin|unknown|anonymous|作者|编辑部|佚名|匿名)$/i.test(byline) || /(?:摘要|关键词|abstract|introduction|keywords|^doi\b)/i.test(byline)) return null;
  const end=blocks.findIndex((t,i)=>i>titleIndex+5 && /^(?:参考文献|references|bibliography)\s*[:：]?$/i.test(t));
  if(end<0 || !blocks.slice(end+1).some(t=>t.length>=15)) return null;
  const body=blocks.slice(titleIndex+3,end);
  if(body.length<7 || body.filter(t=>t.length>=50).length<4 || body.join("").length<1000) return null;
  // Hash every nonempty content block including notes and references. Preserve
  // punctuation, case and block boundaries; formatting whitespace alone may differ.
  function semanticText(n:Node):string {
    if ("value" in n) return n.value;
    if (!("childNodes" in n)) return "";
    const text=n.childNodes.map(semanticText).join("");
    if ("tagName" in n && n.tagName==="br") return " ";
    return "tagName" in n && /^(?:sup|sub)$/.test(n.tagName) ? "<"+n.tagName+">"+text+"</"+n.tagName+">" : text;
  }
  const raw=paragraphs.map(n=>semanticText(n).normalize("NFC").replace(/\s+/gu," ").trim()).filter(Boolean).join("\n");
  const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(raw));
  return {digest:Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join(""),byline};
}

export async function readPublisherFingerprint(record:JournalIdentity, transport:typeof fetch, signal:AbortSignal) {
  const endpoint=publicEndpoint(record.landingUrl || "");
  if(!endpoint) return null;
  const options={redirect:"manual" as const,signal,headers:{Accept:"text/html"}};
  const resolver=await transport("https://doi.org/"+record.doi,options);
  const location=resolver.headers.get("location");
  await resolver.body?.cancel();
  if(![301,302,303,307,308].includes(resolver.status) || !location) return null;
  const redirected=publicEndpoint(location);
  if(!redirected || redirected.href.replace(/%[0-9a-f]{2}/ig,m=>m.toUpperCase())!==endpoint.href.replace(/%[0-9a-f]{2}/ig,m=>m.toUpperCase())) return null;
  const res=await transport(endpoint,options);
  const maxBytes=512*1024;
  if(res.status!==200 || !/\btext\/html\b/i.test(res.headers.get("content-type") || "") || Number(res.headers.get("content-length"))>maxBytes) {await res.body?.cancel();return null;}
  const reader=res.body?.getReader(); if(!reader) return null;
  const decoder=new TextDecoder("utf-8",{fatal:true});
  let total=0,html="";
  try {
    while(true) {
      const next=await reader.read(); if(next.done) break;
      total+=next.value.byteLength; if(total>maxBytes) return null;
      html+=decoder.decode(next.value,{stream:true});
    }
    html+=decoder.decode();
  } finally {await reader.cancel();}
  return fingerprintPublishedArticle(html,record);
}

export async function verifyPublisherGroups(db:D1Database, spaceId:string, records:JournalIdentity[], transport:typeof fetch=fetch) {
  const eligible=records.filter(r=>r.registrant && r.landingUrl);
  const keys=[...new Set(eligible.map(r=>fold(r.title)))];
  if(!keys.length) return [];
  const old=(await db.prepare(`SELECT r.doi,r.kind,r.title,r.authors,r.identical_to AS identicalTo,r.paper_id AS paperId,
    p.canonical_id AS canonicalId,p.doi AS primaryDoi,l.member AS registrant,l.url AS landingUrl,
    l.digest AS digest,l.byline AS byline,l.checked_at AS checkedAt
    FROM paper_registry_locations l JOIN paper_registry_dois r ON r.space_id=l.space_id AND r.doi=l.doi
    JOIN monitored_papers p ON p.id=r.paper_id AND p.space_id=r.space_id
    WHERE l.space_id=? AND l.title_key IN (SELECT value FROM json_each(?)) LIMIT 256`)
    .bind(spaceId,JSON.stringify(keys)).all<JournalIdentity & {paperId:string;canonicalId:string;primaryDoi:string}>()).results;
  const incoming=new Map(eligible.map(r=>[r.doi,r]));
  const currentOld=old.filter(r=>{
    const latest=incoming.get(r.doi);
    return !latest || (latest.landingUrl===r.landingUrl && latest.registrant===r.registrant);
  });
  const byDoi=new Map([...eligible,...currentOld].map(r=>[r.doi,r]));
  const wanted=new Set<string>();
  for(const incoming of eligible) for(const other of byDoi.values()) {
    if(incoming.doi!==other.doi && fold(incoming.title)===fold(other.title) && samePublisher(incoming,other)) {
      wanted.add(incoming.doi);wanted.add(other.doi);
    }
  }
  const now=Date.now(), signal=AbortSignal.timeout(4500);
  const checks=[...wanted].map(doi=>byDoi.get(doi)!).filter(r=>!r.digest && (!r.checkedAt || now-r.checkedAt>86_400_000)).slice(0,10);
  await Promise.all(checks.map(async r=>{
    try {
      const result=await readPublisherFingerprint(r,transport,signal);
      r.checkedAt=now;
      if(result) Object.assign(r,result);
    } catch {r.checkedAt=now;}
  }));
  for(const r of eligible) {
    const result=byDoi.get(r.doi);
    if(result) { r.digest=result.digest; r.byline=result.byline; r.checkedAt=result.checkedAt; }
  }
  const updates=old.filter(r=>checks.includes(r)).map(r=>db.prepare(`UPDATE paper_registry_locations
    SET digest=COALESCE(digest,?),byline=COALESCE(byline,?),checked_at=? WHERE space_id=? AND doi=?`)
    .bind(r.digest || null,r.byline || null,now,spaceId,r.doi));
  if(updates.length) await db.batch(updates);
  return currentOld;
}
