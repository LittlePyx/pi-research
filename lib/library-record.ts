import {techRxivDoi} from "./registry-doi.ts";
import {crossrefEditionPeer} from "./discovery/registered-editions.ts";
import {isAbstractPlaceholder, isPossiblyTruncatedAbstract} from "./abstract-integrity.ts";
import {parseArxivAtom} from "./discovery/arxiv.ts";
import {crossrefOnlineDate,crossrefPublicationDate,isConferenceChapter} from "./discovery/crossref.ts";
import {parseDataCiteArxivRecords} from "./discovery/datacite.ts";
import {publicationAlerts,publicationNotice} from "./discovery/publication-integrity.ts";
import {publicationText} from "./publication-text.ts";
import {crossrefJournalIdentity} from "./registry-identities.ts";
import {normalizePublicationDoi,preprintDoi,type PublicationVersion} from "./publication-versions.ts";
import {libraryReference,type LibraryReference,type LibraryPreview} from "./library-reference.ts";

type Provider=LibraryPreview["provider"];
export type LibraryRecord=Omit<LibraryPreview,"hasAbstract"> & {
  canonicalId:string; doi:string|null; abstractText:string; incompleteAbstract?:true; version:PublicationVersion;
};

export class LibraryLookupError extends Error {
  constructor(code:"unavailable"|"unsupported"|"notice"|"mismatch"|"incomplete"|"not_found"|"ambiguous"){
    super(code);
    this.name="LibraryLookupError";
  }
}

type Work=Parameters<typeof crossrefPublicationDate>[0] & {
  DOI?:string; type?:string; subtype?:string; title?:string[]; abstract?:string;
  author?:Array<{given?:string;family?:string;name?:string;suffix?:string}>;
  "container-title"?:string[]; relation?:Parameters<typeof crossrefJournalIdentity>[4];
};

function clean(value:unknown) {
  return typeof value==="string" ? publicationText(value).replace(/\s+/gu," ").trim() : "";
}

function byline(names:string[]) {
  const people=names.map(clean).filter(Boolean);
  if(people.length>256 || people.join("; ").length>12000)
    return people.slice(0,80).join("; ")+" et al.";
  return people.join("; ");
}

function article(record:LibraryRecord) {
  if(publicationNotice(record.title,record.abstractText))throw new LibraryLookupError("notice");
  if(!record.title || record.title.length>2000 || record.authors.length>12000 || record.venue.length>1000)
    throw new LibraryLookupError("incomplete");
  if(record.abstractText.length>24000 || isAbstractPlaceholder(record.abstractText))record.abstractText="";
  if(isPossiblyTruncatedAbstract(record.abstractText)){
    record.incompleteAbstract=true;
    record.abstractText="";
  }
  return record;
}

export function crossrefRecord(ref:LibraryReference,payload:unknown) {
  const message=(payload as {message?:Work})?.message;
  if(!message || typeof message.DOI!=="string")throw new LibraryLookupError("incomplete");
  const doi=normalizePublicationDoi(message.DOI);
  if(!doi || ref.kind!=="doi" || doi!==ref.id)throw new LibraryLookupError("mismatch");
  if(publicationAlerts([message],[doi],"crossref").size)throw new LibraryLookupError("notice");
  const declaredPreprint=message.type==="posted-content" && message.subtype==="preprint";
  // The identifier can rule out a journal, but does not establish the type
  // of a posted item. Require the registry's explicit preprint subtype.
  if(techRxivDoi(doi) && !declaredPreprint)throw new LibraryLookupError("unsupported");
  const repository=preprintDoi(doi) || declaredPreprint;
  if(!["journal-article","proceedings-article"].includes(message.type||"") &&
    !isConferenceChapter(message) && !(message.type==="posted-content"&&repository))
    throw new LibraryLookupError("unsupported");
  if(!Array.isArray(message.title) || (message.author!=null&&!Array.isArray(message.author)))
    throw new LibraryLookupError("incomplete");
  const title=clean(message.title[0]);
  const venue=Array.isArray(message["container-title"])?clean(message["container-title"][0]):"";
  const authors=byline((message.author||[]).map(a=>a?.name||[a?.given,a?.family,a?.suffix].map(clean).filter(Boolean).join(" ")));
  const publishedAt=crossrefPublicationDate(message);
  const version:PublicationVersion=repository
    ? {preprintUrl:ref.url,preprintPublishedAt:publishedAt}
    : {journalDoi:doi,journalUrl:ref.url,journalVenue:venue,journalPublishedAt:publishedAt,
       journalPublishedOnline:crossrefOnlineDate(message),
       registryDois:crossrefJournalIdentity(doi,message.type,title,authors,message.relation)};
  const peer=crossrefEditionPeer(message);
  if(peer) version.crossrefPeer=peer;
  return article({title,authors,venue,url:ref.url,publishedAt,doi,version,
    canonicalId:"doi:"+doi,provider:"Crossref",abstractText:clean(typeof message.abstract==="string"
      ?message.abstract.replace(/^\s*<(?:jats:)?title\b[^>]*>\s*(?:abstract|摘要)\s*[:：]?\s*<\/(?:jats:)?title>\s*/iu,"")
      :message.abstract)});
}

export function preprintRecord(ref:LibraryReference,provider:Exclude<Provider,"Crossref">,body:unknown) {
  if(ref.kind!=="arxiv")throw new LibraryLookupError("mismatch");
  const data=(body as {data?:{id?:string;attributes?:{doi?:string;url?:string;types?:{resourceTypeGeneral?:string}}}})?.data;
  if(provider==="DataCite"){
    if(!data || !data.attributes || !(data.id || data.attributes.doi))throw new LibraryLookupError("incomplete");
    for(const id of [data.id,data.attributes.doi,data.attributes.url]){
      if(id && libraryReference(id)?.url!==ref.url)throw new LibraryLookupError("mismatch");
    }
    const type=data.attributes.types?.resourceTypeGeneral;
    if(type && !/^(?:preprint|text|journalarticle)$/iu.test(type))throw new LibraryLookupError("unsupported");
  }
  const papers=provider==="DataCite"
    ? parseDataCiteArxivRecords({data:[data]},false,{bibliographyOnly:true,includeNotices:true})
    : parseArxivAtom(String(body),true,{includeNotices:true});
  if(papers.length>1)throw new LibraryLookupError("ambiguous");
  const paper=papers[0];
  if(!paper)throw new LibraryLookupError("incomplete");
  const matched=libraryReference(paper.url);
  if(paper.arxivId.toLowerCase()!==ref.id || matched?.kind!=="arxiv" || matched.id!==ref.id)
    throw new LibraryLookupError("mismatch");
  if(paper.preprintNotice)throw new LibraryLookupError("notice");
  // Keep a submission date and repository link separate from a journal date
  // and journal link. Never infer the publisher from a similar title.
  const relation=libraryReference("publishedDoi" in paper?paper.publishedDoi:paper.doi);
  const linked=relation?.kind==="doi"&&!preprintDoi(relation.id)?relation:null;
  const version:PublicationVersion={preprintUrl:ref.url,preprintPublishedAt:paper.publishedAt,
    journalDoi:linked?.id,journalUrl:linked?.url};
  return article({title:clean(paper.title),authors:byline(paper.authors),venue:"arXiv",url:ref.url,
    abstractText:clean(paper.abstract),publishedAt:paper.publishedAt,provider,version,doi:linked?.id||null,
    canonicalId:linked?"doi:"+linked.id:"arxiv:"+ref.id});
}
