import { exampleCitations } from "./example-citations.ts";
import { normalizePublicationDoi, preprintDoi } from "./registry-doi.ts";
import { dateDescribesPreprint } from "./workspace-time.ts";

type Paper = {
  id: string;
  title: string;
  authors: string;
  venue: string;
  url: string;
  doi?: string | null;
  publishedAt?: string | null;
  journalDoi?: string | null;
  journalPublishedOnline?: string | null;
  journalPublishedAt?: string | null;
  preprintUrl?: string | null;
  preprintPublishedAt?: string | null;
};
type Kind = "article" | "conference" | "chapter" | "preprint" | "document";
const bibTypes = {article:"article",conference:"inproceedings",chapter:"incollection",preprint:"unpublished",document:"misc"};
const risTypes = {article:"JOUR",conference:"CONF",chapter:"CHAP",preprint:"MANSCPT",document:"ELEC"};

// Each RIS tag occupies a single line, including when a source supplied a
// multi-line title. Keep raw notes and feedback in the JSON backup only.
function line(text?: string | null) {
  return text?.replace(/\s+/gu," ").trim() || "";
}
function bib(text: string) {
  return line(text).replace(/[\\{}#$%&_~^]/g, char => {
    if (char === "\\") return "\\textbackslash{}";
    if (char === "~") return "\\textasciitilde{}";
    if (char === "^") return "\\textasciicircum{}";
    return "\\" + char;
  });
}
function locator(text: string) {
  // DOI and URL fields are verbatim in bibliography tools.
  return text.replace(/[{}\\\s]/gu, char => encodeURIComponent(char));
}

function authorsOf(display: string) {
  const partial = /\bet al\.?$|(?:…|\.{3})$/iu.test(display);
  const names = display.replace(/\bet al\.?$|(?:…|\.{3})$/iu,"");
  // A comma separates names in provider data. In semicolon-delimited
  // bylines it can instead delimit the family and given names of one person.
  const separator = /[;；·]/u.test(names) ? /\s*(?:[;；]|\s·\s)\s*/u : /\s*[,，]\s*/u;
  const authors = names.split(separator).map(line).filter(Boolean);
  return {authors,partial};
}

function citation(p: Paper) {
  const title = line(p.title), display = line(p.authors);
  const source = normalizePublicationDoi(p.doi);
  // Crossref also registers preprints under journal publishers' own prefixes.
  const repositoryDoi = preprintDoi(source) || (!!source && !p.journalDoi &&
    normalizePublicationDoi(p.preprintUrl) === source);
  const journal = normalizePublicationDoi(p.journalDoi);
  const formal = journal && !preprintDoi(journal) ? journal : !repositoryDoi ? source : null;
  const entry = formal && exampleCitations[formal];
  const example = entry && entry.title === title && entry.displayAuthors === display ? entry : undefined;
  const venue = line(example?.venue || p.venue);
  const date = p.journalPublishedOnline || p.journalPublishedAt || p.publishedAt;
  const year = date?.match(/^([1-9]\d{3})(?:-|$)/u)?.[1] || "";
  const conference = /\b(conference|workshop|symposium|congress|convention record|PMLR|ICML|NeurIPS|ICLR|CVPR|ICCV|ACL|EMNLP)\b|会议论文/iu.test(venue);
  const repository = dateDescribesPreprint(p) || (!date && (
    !!p.preprintUrl || repositoryDoi || /^(arXiv|bioRxiv|medRxiv|SSRN|Research Square)\b/iu.test(venue)));
  const kind: Kind = example?.kind || (repository ? "preprint" : conference ? "conference" : venue ? "article" : "document");
  // A related DOI cannot turn a submission year into a publication year.
  const doi = kind === "preprint" ? (repositoryDoi ? source : null) : formal || source;
  const url = line(kind === "preprint" ? p.preprintUrl || p.url :
    p.journalDoi && formal ? "https://doi.org/" + formal : p.url);
  const preprint = line(p.preprintUrl || (kind === "preprint" ? url : ""));
  const arxiv = preprint.match(/^https?:\/\/(?:www\.|export\.)?arxiv\.org\/(?:abs|html|pdf)\/((?:\d{4}\.\d{4,5}|[a-z.-]+\/\d{7})(?:v\d+)?)(?:\.pdf)?(?:[?#/]|$)/iu)?.[1];
  const {authors,partial} = example ? {authors:example.authors,partial:false} : authorsOf(display);
  const notes = [];
  if (kind === "preprint") {
    notes.push(arxiv ? "arXiv preprint " + arxiv : "Preprint" + (venue ? " (" + venue + ")" : ""));
    if (formal) notes.push("Related publication DOI " + formal);
  } else if (preprint && preprint !== url) notes.push("Preprint " + preprint);
  if (partial) notes.push("Author list abbreviated at source");
  return {kind,title,authors,venue,year,doi,url,arxiv,note:notes.join(". "),example};
}

type Citation = ReturnType<typeof citation>;

// An export position changes with filters and unrelated additions to the
// library. A short suffix from the immutable record ID keeps a key stable.
function citationKey(id:string, c:Citation) {
  const slug = (text:string) => text.normalize("NFKD").replace(/[^a-zA-Z0-9]/g,"");
  const first = c.authors[0] || "";
  const family = first.includes(",") ? first.split(",")[0] : first.split(/\s+/u).at(-1) || "";
  const word = c.title.split(/\s+/u).find(part=>part.length >= 4) || "";
  let hash = 2166136261;
  for (let i=0; i<id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 16777619);
  return (slug(family).slice(0,24) || "PiResearch") + (c.year || "nd") +
    (slug(word).slice(0,20) || "paper") + "-" + (hash >>> 0).toString(36);
}

function bibtex(id:string, c:Citation) {
  const fields:string[] = [];
  const add = (name:string, value:string | undefined) => {
    if (value) fields.push("  " + name + " = {" + value + "}");
  };
  const e = c.example;
  add("title", "{" + bib(c.title) + "}");
  add("author", c.authors.map(name => /\sand\s/iu.test(name) ? "{" + bib(name) + "}" : bib(name)).join(" and "));
  if (c.kind === "article") add("journal",bib(c.venue));
  if (c.kind === "conference" || c.kind === "chapter") add("booktitle",bib(c.venue));
  add("year",c.year);
  add("publisher",e?.publisher && bib(e.publisher));
  add("volume",e?.volume);
  add("number",e?.issue);
  add("pages",e?.pages?.replace(/(\d)-(?=\d)/gu,"$1--"));
  add("eid",e?.article);
  if (c.arxiv) {add("archivePrefix","arXiv"); add("eprint",c.arxiv);}
  if (c.doi) add("doi",locator(c.doi));
  if (c.url) add("url",locator(c.url));
  if (c.note) add("note",bib(c.note));
  return "@" + bibTypes[c.kind] + "{" + citationKey(id,c) + ",\n" + fields.join(",\n") + "\n}\n\n";
}

function ris(c:Citation) {
  const fields:string[] = [];
  const add = (tag:string, text?:string|null) => {
    if (text) fields.push(tag + "  - " + line(text));
  };
  const e = c.example;
  add("TY",risTypes[c.kind]);
  add("TI",c.title);
  for (const author of c.authors) add("AU",author);
  if (c.kind === "article") add("JO",c.venue);
  if (c.kind === "conference" || c.kind === "chapter") add("T2",c.venue);
  add("PY",c.year);
  add("PB",e?.publisher);
  add("VL",e?.volume);
  add("IS",e?.issue);
  const [start,end] = e?.pages?.split(/[-–]/u) || [];
  add("SP",start || e?.article);
  add("EP",end);
  add("DO",c.doi);
  add("UR",c.url);
  add("N1",c.note);
  return fields.join("\r\n") + "\r\nER  - \r\n\r\n";
}

export function exportCitation(paper:Paper, format:"bibtex"|"ris") {
  const record = citation(paper);
  return format==="ris" ? ris(record) : bibtex(paper.id,record);
}
