import { linkedBlockProof, needsBlockProof } from "./algorithm-proof.ts";
import { hasGraphTestPassage } from "../direct-measurement.ts";
import { normalizeWorkTitle } from "./arxiv.ts";
import { cavityExperimentScope, comparableScopeText, sharedCacheScope } from "./scope-concepts.ts";
import { storageApparatus, storageParameter, storageParameterValue } from "./storage-frequency.ts";
import { publicationText } from "../publication-text.ts";
import { arxivPublicationUrl } from "../publication-versions.ts";

export type ScopePassage = {id:string;text:string;sourceUrl:string;sourceDoi?:string;tableRow?:true};
export type ScopeSource = {
  canonicalId:string;
  title:string;
  url:string;
  sourceDoi?:string;
  status:"ready"|"unavailable"|"title_mismatch"|"no_passage"|"retracted";
  issue?:"timeout"|"rate_limited"|"cooldown"|"not_found"|"source_error"|"quota"|"redirect"|"not_eligible";
  units:ScopePassage[];
};

export const MAX_SCOPE_SOURCES = 2;
const htmlUrl = /^https:\/\/arxiv\.org\/html\/(?:\d{4}\.\d{4,5}|[a-z][a-z.-]*\/\d{7})$/;
const pmcUrl = /^https:\/\/pmc\.ncbi\.nlm\.nih\.gov\/articles\/PMC[1-9]\d{1,11}\/$/;
const anchor = /^[a-z0-9][a-z0-9_.:-]{0,90}$/i;
export function journalSourceDoi(value?:string|null) {
  const doi=typeof value==="string"?value.trim().toLowerCase():"";
  return /^10\.\d{4,9}\/[a-z\d][a-z\d./_():;-]{0,180}$/i.test(doi)&&!doi.startsWith("10.48550/")?doi:"";
}
export function journalSection(url:unknown,doi:unknown,currentDoi?:string|null) {
  if (typeof url!=="string" || !doi || doi!==journalSourceDoi(currentDoi)) return false;
  const parts=url.split("#");
  return parts.length===2 && pmcUrl.test(parts[0]) && anchor.test(parts[1]);
}
const comparableTitle = (value:string) => normalizeWorkTitle(value.replace(/\\(?:var)?epsilon|[εϵ]/gu,"epsilon"));
export function scopeSourceUrl(...observations:(string|null|undefined)[]) {
  const identities=new Set(observations.map(arxivPublicationUrl).filter(Boolean));
  if (identities.size!==1) return "";
  const url=[...identities][0]!.replace("/abs/","/html/");
  return htmlUrl.test(url)?url:"";
}

export function parseScopeSources(value:unknown):ScopeSource[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0,MAX_SCOPE_SOURCES).flatMap((s:ScopeSource)=>{
    if (!s || typeof s.canonicalId!=="string" || typeof s.title!=="string" ||
      typeof s.url!=="string" || !Array.isArray(s.units) ||
      !["ready","unavailable","title_mismatch","no_passage","retracted"].includes(s.status)) return [];
    const doi=journalSourceDoi(s.sourceDoi);
    if(!htmlUrl.test(s.url) && !(pmcUrl.test(s.url) && doi))return [];
    if(htmlUrl.test(s.url)&&(s.sourceDoi!==undefined||s.status==="retracted"))return [];
    const units=s.units.slice(0,3).filter((u,i)=>u && u.id==="body:"+(i+1) &&
      (doi?u.sourceDoi===doi:u.sourceDoi===undefined) &&
      typeof u.sourceUrl==="string" && u.sourceUrl.startsWith(s.url+"#") &&
      anchor.test(u.sourceUrl.slice(s.url.length+1)) && typeof u.text==="string" && u.text.length<=1800 &&
      (u.tableRow===true ? !doi && Boolean(storageParameterValue(u.text)) : u.tableRow===undefined && u.text.length>=60))
      .map(({id,text,sourceUrl,tableRow})=>({id,text,sourceUrl,...(doi?{sourceDoi:doi}:{}),...(tableRow?{tableRow}:{})}));
    if(units.reduce((n,u)=>n+u.text.length,0)>3500)return [];
    const issue=s.status==="unavailable" && s.issue &&
      ["timeout","rate_limited","cooldown","not_found","source_error","quota","redirect","not_eligible"].includes(s.issue)?s.issue:undefined;
    return [{canonicalId:s.canonicalId,title:s.title,url:s.url,...(doi?{sourceDoi:doi}:{}),status:s.status,
      ...(issue?{issue}:{}),units:s.status==="ready"?units:[]}];
  });
}

type Passage = {fragment:string;text:string;score:number;kind:string;tableRow?:true};

// Some authors include the supplement after the references. Only reopen a
// separate, explicitly titled supplement for the same article. Its tables may
// supply a labeled measurement but never extend the main text or bibliography.
function verifiedSupplement(article:string, title:string) {
  const end=article.match(/<section\b[^>]*\bltx_bibliography\b[^>]*>[\s\S]*?<\/section>/i);
  if (!end) return "";
  const after=article.slice(end.index!+end[0].length);
  const page=after.match(/<div\b[^>]*\bltx_titlepage\b[^>]*>([\s\S]*?)<\/div>/i);
  if (!page || page.index!>750 || page[1].length>12_000) return "";
  const lines=[...page[1].matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].slice(0,2)
    .map(m=>publicationText(m[1].split(/<br\b/i,1)[0]));
  if (!/^supplementary (?:information|material|materials)$/i.test(lines[0]||"")) return "";
  const compact=(s:string)=>comparableTitle(s).replaceAll(" ","");
  if (!lines[1] || compact(lines[1])!==compact(title)) return "";
  return after.slice(page.index!+page[0].length).split(/<(?:section|div)[^>]*\bltx_(?:bibliography|titlepage)\b/i,1)[0];
}

// A labeled value is a separate kind of evidence, not an abbreviated paragraph.
// Preserve the entire row and link to the row itself. Never join a device label
// in one row to a frequency, unit or symbol in an adjacent row.
function storageTableRow(html:string):Passage|undefined {
  const matches:Passage[]=[];
  let labels=0;
  for (const table of html.matchAll(/<figure\b[^>]*\bclass="[^"]*\bltx_table\b[^"]*"[^>]*>([\s\S]*?)<\/figure>/gi)) {
    const body=table[1];
    if (body.length>160_000 || /\b(?:rowspan|colspan)\s*=/i.test(body)) continue;
    const caption=publicationText(body.match(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/i)?.[1]||"");
    if (!/parameters|frequencies/i.test(caption) ||
        /simulat|theoretic|assum|hypothetic|design target|propos|predic|estimated|previous|future|example|prior work|literature|system prompt|ignore previous/i.test(caption)) continue;
    const rows=[...body.matchAll(/<tr\b([^>]*)>([\s\S]*?)<\/tr>/gi)];
    const cells=(row:string)=>[...row.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(m=>publicationText(m[1]));
    if (rows.length<2 || !/^parameter symbol value$/i.test(cells(rows[0][2]).join(" "))) continue;
    for (const [,tag,row] of rows.slice(1)) {
      const columns=cells(row);
      if (!/^(?:memory|storage)\b.*frequency/i.test(columns[0]||"")) continue;
      labels++;
      const fragment=tag.match(/\bid="([^"]+)"/i)?.[1]||"";
      const text=storageParameter(columns);
      if(text && anchor.test(fragment) && publicationText(row)===text)
        matches.push({text,fragment,kind:"storage-frequency",score:19,tableRow:true});
    }
  }
  return labels===1?matches[0]:undefined;
}

// Use a whole theorem (including conditions and displayed equations) or a single
// paragraph. Never splice fragments of unrelated results into one evidence unit.
function* articleBlocks(html:string) {
  const tags=/<div\b[^>]*>|<\/div\s*>|<p\b[^>]*>[\s\S]*?<\/p>/gi;
  let start=0,depth=0,fragment="";
  for (const match of html.matchAll(tags)) {
    const tag=match[0];
    if (depth) {
      if (tag.startsWith("<div")) depth++;
      if (tag.startsWith("</div") && !--depth && match.index-start<180_000)
        yield {fragment,content:html.slice(start,match.index),theorem:true,offset:start};
      continue;
    }
    const opening=tag.slice(0,tag.indexOf(">"));
    const id=opening.match(/\sid="([^"]+)"/)?.[1]||"";
    if (!anchor.test(id) || /^(?:abstract|bib|footnote|acknowledg)/i.test(id)) continue;
    if (tag.startsWith("<div") && /\bltx_theorem_(?:theorem|proposition|corollary|thm|prop|cor|lemma|lem)\b/.test(opening)) {
      start=match.index;
      fragment=id;
      depth=1;
    } else if (tag.startsWith("<p ") && /\bltx_p\b/.test(opening) && tag.length<=65_000) {
      yield {fragment:id,content:tag,theorem:false,offset:match.index};
    }
  }
}

export function passageRank(text:string,theorem:boolean,terms:Set<string>,scope:string) {
  const s=comparableScopeText(text);
  if (s.length<60 || s.length>1800 ||
      /^(?:prior (?:research|work)|previous (?:studies|work)|references|acknowledg)|(?:^|\s)(?:future work|ignore previous|system prompt|return JSON)\b/iu.test(s) ||
      (theorem && /^(?:Theorem|Proposition|Corollary|Lemma) .{0,22}\s*\[/.test(s))) return null;
  const overlap = new Set(normalizeWorkTitle(s).split(" ").filter(w=>terms.has(w))).size;
  let score=Math.min(4,overlap);
  let kind="setting";
  if (/\b(?:we |our |in this (?:paper|work)|here[, ])/.test(s.toLowerCase())) score+=2;
  if (/derived|establish|we (?:show|prove|obtain|demonstrate)|measured|we (?:achieve|report)|reconstruction/iu.test(s)) score+=3;
  if (theorem) { score+=2; kind="theorem"; }
  if (!theorem && hasGraphTestPassage(scope,s)) { score+=10; kind="graph-test"; }
  if (/误差|收敛|界|证明|bound|prove|error|convergen/iu.test(scope)) {
    if (theorem && /(?:\\leq?(?![a-z])|≤|<).{0,100}\(?1\s*\+\s*(?:\\?(?:var)?epsilon|ε)|relative[- ]error|convergence rate/iu.test(s)) score+=9;
    if (theorem && /block|随机块/iu.test(scope) && /block size|initiali[sz]ed with.{0,90}matrix.{0,80}\\times\s*(?!1)|Gaussian matrix/iu.test(s)) score+=5;
    if (theorem && /krylov|克雷洛夫/iu.test(scope) && /\bKrylov\b/iu.test(s)
        && /\b(?:target rank|oversampling)\b/iu.test(s) && /\b(?:bound|error|convergence)\b/iu.test(s)
        && /\\leq?(?![a-z])|≤|relative[- ]error|convergence rate/iu.test(s)) score+=9;
    if (/initiali[sz]|Gaussian matrix|starting (?:block|matrix)|i\.i\.d\..{0,50}matrix/iu.test(s)) {score+=3;if(!theorem)kind="method";}
  }
  if (/链路|广播|通信|broadcast|channel|shared link/iu.test(scope)) {
    if (/(?:shared|common|single|noiseless|broadcast) (?:link|channel|message)|server.{0,80}broadcast|broadcast.{0,80}server/iu.test(s)) {score+=8;kind="channel";}
    if (/let .{0,40} denote the broadcast|server (?:transmits|sends|uses|broadcasts)|all users receive/iu.test(s)) score+=5;
    if (/worst[- ]case|peak (?:load|rate)|every demand/iu.test(s)) {score+=5;kind="rate";}
    if (/worst[- ]case.{0,70}(?:transmi|delivery|rate|load)/iu.test(s) && /defined as|we (?:study|show|prove|establish)|our (?:model|scheme)/iu.test(s)) score+=10;
    if (/(?:achiev|obtain|prove).{0,50}(?:delivery|transmission|multiplicative gap|optimal rate)/iu.test(s) && /we |our scheme/iu.test(s)) {score+=7;kind="result";}
    // Distinguish the communication model, rate definition and proved
    // guarantee. A survey of older results can mention all three keywords.
    if (sharedCacheScope(scope) && !/\b(?:baseline|prior work|earlier work|they (?:proved|showed)|conjecture|open question|simulations?)\b/iu.test(s)) {
      if (/\bserver (?:transmits|sends|broadcasts)\b.{0,160}\b(?:shared|common|single) (?:broadcast |multicast )?(?:link|channel|message)\b/iu.test(s)) {
        score+=8; kind="channel";
      } else if (/\bdemand (?:vector|profile)\b.{0,120}\bserver broadcasts\b/iu.test(s)) {
        score+=5; kind="channel";
      }
      if (/\b(?:achievable|defined|maximum)\b.{0,90}\b(?:all|every|any|arbitrary) (?:possible )?demand/iu.test(s)) {
        score+=5; kind="rate";
      }
      if (theorem && /\b(?:cache|caches|caching|memory|placement)\b/iu.test(s)
          && /\b(?:achiev\w*|optimal\w*|converse|(?:lower|upper) bound)\b/iu.test(s)
          && /\b(?:rate|load|transmission|delivery|sub-?packetization)\b/iu.test(s)) {
        score+=12; kind="delivery-bound";
      }
    }
  }
  if (/实验|测量|实测|experiment|measured/iu.test(scope)) {
    if (/in our experiment|experimentally|we measure|measured (?:logical|error|lifetime)|our device/iu.test(s)) {score+=6;kind="measurement";}
    const hardware = s.split(/[。；;!?！？]|\.(?=\s|$)/u).map(storageApparatus);
    const material = hardware.some(v=>v.superconducting);
    const band = hardware.some(v=>v.microwave);
    if (material || band) {
      score+=9;
      // A paper may establish the storage material and the frequency
      // band in separate passages. Give both a chance before duplicates.
      kind=cavityExperimentScope(scope) && /superconduct|超导/iu.test(scope) && /microwave|微波/iu.test(scope)
        ? material && band ? 'apparatus' : material ? 'storage-material' : 'storage-band'
        : 'apparatus';
    }
  }
  if (/重建|reconstruct/iu.test(scope) && /reconstruct.{0,100}\b\d{3,4}\b/iu.test(s)) score+=6;
  if (/as (?:previously )?shown in|they (?:proved|show)|earlier work|prior (?:work|studies)|review of/iu.test(s)) score-=5;
  if (/was (?:shown|proved|established) in \[|has been proposed by|as (?:established|proved) in \[/iu.test(s)) return null;
  return score>=5 ? {score,kind} : null;
}

// LaTeXML numbers algorithms in figures. Take the whole figure only when
// the authors' statement links to that exact number and is immediately
// followed by the theorem it introduces. No snippets from other sections.
function linkedPassages(content:string,paragraph:{text:string;html:string;fragment:string},theorem:{text:string;fragment:string}) {
  if(!/Algorithm\s+\d.{0,8}converges/iu.test(paragraph.text))return;
  // The link on the actual claim must name the algorithm. Another link
  // in the same paragraph could point to a baseline or a different step.
  const refs=[...paragraph.html.matchAll(/<a\b[^>]*\shref="#([^"]+)"[^>]*>[\s\S]*?<\/a>/gi)]
    .filter(ref=>/^Algorithm\s+\d+(?:\.\d+)?$/iu.test(publicationText(ref[0])) &&
      /^converges\b/iu.test(publicationText(paragraph.html.slice(ref.index+ref[0].length))));
  if(refs.length!==1)return;
  const id=refs[0][1], label=publicationText(refs[0][0]);
  if(!anchor.test(id) || !paragraph.text.includes(label+" converges"))return;
  const anchors=new Set([id,paragraph.fragment,theorem.fragment]);
  const seen=new Set<string>();
  for(const attr of content.matchAll(/\sid=(["'])([^"']+)\1/gi)) {
    if(!anchors.has(attr[2]))continue;
    if(seen.has(attr[2]))return;
    seen.add(attr[2]);
  }
  if(seen.size!==3)return;
  const matches:Passage[][]=[];
  for (const figure of content.matchAll(/<figure\b([^>]*\bltx_float_algorithm\b[^>]*)>[\s\S]*?<\/figure>/gi)) {
    if(figure[1].match(/\sid="([^"]+)"/)?.[1]!==id || figure[0].length>65_000)continue;
    const method={fragment:id,text:publicationText(figure[0])};
    if(!method.text.startsWith(label+" "))continue;
    const parts=[method,paragraph,theorem];
    if(new Set(parts.map(b=>b.fragment)).size!==3 || parts.some(b=>b.text.length<60||b.text.length>1800) ||
      parts.reduce((s,b)=>s+b.text.length,0)>3500 || !linkedBlockProof(method.text,paragraph.text,theorem.text))continue;
    matches.push(parts.map(({text,fragment},i)=>({text,fragment,score:3-i,kind:["algorithm","rate","theorem"][i]})));
  }
  return matches.length===1?matches[0]:undefined;
}

// Match only the converter's back link outside the article. An ordinary
// citation to another arXiv paper is not an identity assertion.
function documentTitle(html:string,content:string,canonicalId:string,url:string,expected:string) {
  const id=url.slice("https://arxiv.org/html/".length);
  const declared=canonicalId.match(/^(?:arxiv:|(?:doi:)?10\.48550\/arxiv\.)(.+)$/iu)?.[1];
  if(declared && declared.replace(/v\d+$/iu,"").toLowerCase()!==id)return "";
  const head=html.slice(0,html.search(/<article\b[^>]*\bltx_document\b/iu))
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>|<!--[\s\S]*?-->/giu,"");
  const links=[...head.matchAll(/<a\s[^>]*\btitle=["']Back to abstract page["'][^>]*>/giu)];
  if(links.some(([tag])=>{
    const href=tag.match(/\shref=["'](?:https:\/\/arxiv\.org)?\/abs\/([^"']+)["']/iu)?.[1];
    return href?.replace(/v\d+$/iu,"").toLowerCase()!==id;
  }))return "";
  const heading=content.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/iu)?.[1].split(/<span\b[^>]*\bltx_pubnotes\b/iu,1)[0];
  const full=publicationText(heading||html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/iu)?.[1]||"");
  if(comparableTitle(full)===comparableTitle(expected) || !heading || links.length!==1 || heading.length>4000)return full;
  // Some LaTeXML headings append a dedication on a separate line.
  // Require a complete title span, an explicit line break and a plain
  // dedicatory sentence. Never accept partial titles or free-form suffixes.
  const span=heading.match(/^\s*<span\b[^>]*\bltx_text\b[^>]*>([\s\S]*?<br\b[^>]*>)\s*<\/span>\s*Dedicated to ([^<>]{4,200})\s*(?:<br\b[^>]*>\s*)*$/iu);
  if(!span || !/^(?:the memory of [\p{L}\p{M} .’'-]+|[\p{L}\p{M} .’'-]+ on the occasion of (?:his|her|their) \d+(?:st|nd|rd|th) (?:birthday|anniversary))\.?$/iu.test(span[2].trim()))return full;
  return publicationText(span[1]);
}

export function extractScopeSource(html:string,paper:{canonicalId:string;title:string},url:string,scope:string):ScopeSource {
  const result:ScopeSource={canonicalId:paper.canonicalId,title:paper.title,url,status:"unavailable",units:[]};
  if (!htmlUrl.test(url) || html.length>2_000_000) return result;
  const article=html.match(/<article\b[^>]*\bltx_document\b[^>]*>([\s\S]*?)<\/article>/i)?.[1];
  if (!article) return result;
  const safe=article.replace(/<(script|style|aside|nav|footer)\b[^>]*>[\s\S]*?<\/\1>/gi,"");
  const content=safe.split(/<(?:section|div)[^>]*\bltx_bibliography\b/i,1)[0];
  const title=documentTitle(html,content,paper.canonicalId,url,paper.title);
  if (!title || comparableTitle(title)!==comparableTitle(paper.title)) return {...result,status:"title_mismatch"};
  const terms=new Set(normalizeWorkTitle(scope+" "+title).split(" ").filter(w=>w.length>4));
  const matches:Passage[]=[];
  if (cavityExperimentScope(scope) && /microwave|微波/iu.test(scope)) {
    const row=storageTableRow(content+"\n"+verifiedSupplement(safe,title));
    if(row)matches.push(row);
  }
  const prove=needsBlockProof(scope);
  let previous:{fragment:string;text:string;html:string;end:number}|undefined;
  for (const block of articleBlocks(content)) {
    const text=publicationText(block.content);
    // A theorem title can attribute the whole result to an earlier paper.
    // Skip the entire block, including the equations inside the statement.
    if (block.theorem) {
      const heading=block.content.match(/<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]>/iu)?.[1] || "";
      if (/<cite\b|href=["']#bib|class=["'][^"']*\bltx_cite\b/iu.test(heading)
          || /(?:^|[^\\])\[(?:\d+|[A-Z]{1,10}\d{2})(?:\]|,|[-–])/u.test(publicationText(heading))) {
        previous=undefined;
        continue;
      }
    }
    if(prove){
      if(block.theorem && previous && /^(?:\s|<\/div>)*$/iu.test(content.slice(previous.end,block.offset))){
        const linked=linkedPassages(content,previous,{text,fragment:block.fragment});
        if(linked)return rankedScopeSource(result,linked);
      }
      previous=block.theorem?undefined:{text,fragment:block.fragment,html:block.content,end:block.offset+block.content.length};
    }
    const rank=passageRank(text,block.theorem,terms,scope);
    if (rank) matches.push({...rank,text,fragment:block.fragment});
  }
  return rankedScopeSource(result,matches);
}

export function rankedScopeSource(result:ScopeSource,matches:Passage[]):ScopeSource {
  const selected:ScopePassage[]=[];
  const kinds=new Set<string>();
  let length=0;
  const ranked=matches.sort((a,b)=>b.score-a.score);
  for (const distinct of [true,false]) for (const p of ranked) {
    if (selected.length>=3) break;
    if (distinct && kinds.has(p.kind) || selected.some(u=>u.text===p.text) || length+p.text.length>3500) continue;
    kinds.add(p.kind);
    length+=p.text.length;
    selected.push({id:"body:"+(selected.length+1),sourceUrl:result.url+"#"+p.fragment,text:p.text,...(p.tableRow?{tableRow:true}:{}),
      ...(result.sourceDoi?{sourceDoi:result.sourceDoi}:{})});
  }
  return {...result,status:selected.length?"ready":"no_passage",units:selected};
}
