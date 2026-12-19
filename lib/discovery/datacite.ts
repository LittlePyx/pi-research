import {currentWithdrawal, publicationNotice, repositoryNotice, type PublicationNotice, type RepositoryDate} from "./publication-notice.ts";
import { publicationText } from "../publication-text.ts";
import { normalizePublicationDoi, preprintDoi } from "../registry-doi.ts";
import { arxivPublicationUrl } from "../publication-versions.ts";
import { discoverySearchTerms, normalizeWorkTitle } from "./arxiv.ts";

export type DataCiteArxivRecord = {
  preprintNotice?: PublicationNotice;
  arxivId: string;
  dataCiteDoi: string;
  publishedDoi: string | null;
  conflictingJournalDois?: string[];
  title: string;
  abstract: string;
  authors: string[];
  publishedAt: string | null;
  updatedAt: string | null;
  url: string;
  primaryCategory: string;
  citationCount: number;
};

type DataCitePayload = {
  data?: Array<{
    id?: string;
    attributes?: {
      doi?: string;
      types?: {resourceTypeGeneral?:string};
      url?: string;
      titles?: Array<{ title?: string }>;
      creators?: Array<{ name?: string; givenName?: string; familyName?: string }>;
      descriptions?: Array<{ description?: string; descriptionType?: string }>;
      dates?: RepositoryDate[];
      published?: string;
      updated?: string;
      publicationYear?: number;
      subjects?: Array<{ subject?: string; subjectScheme?: string }>;
      relatedIdentifiers?: Array<{
        relationType?: string;
        relatedIdentifier?: string;
        relatedIdentifierType?: string;
      }>;
      citationCount?: number;
    };
  }>;
};

const QUERY_STOP_WORDS = new Set([
  "about", "after", "against", "and", "are", "based", "current", "for", "from", "into", "modern", "new", "paper", "research", "study", "the", "through", "toward", "towards", "under", "using", "via", "with", "work",
]);

function isoDay(value: string | number | null | undefined) {
  if (value === null || value === undefined || value === "") return null;
  const text=String(value).trim();
  if (/^[1-9]\d{3}(?:-(?:0[1-9]|1[0-2]))?$/.test(text)) return text;
  const prefix=text.match(/^[1-9]\d{3}-\d{2}-\d{2}(?=T|$| )/)?.[0];
  if (!prefix || !Number.isFinite(Date.parse(text))) return null;
  const timestamp=Date.parse(prefix);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0,10)===prefix ? prefix : null;
}

function arxivIdFromDataCiteDoi(value: string) {
  const match = value.match(/^10\.48550\/arxiv\.(.+)$/i);
  return match?.[1]?.replace(/v\d+$/i, "") || "";
}

function cleanMetadataText(value: string) {
  return publicationText(value);
}

// Do this while each creator is still a separate record. Splitting an already
// flattened list on commas cannot distinguish a family name from another author.
export function creatorName(creator: {name?:string; givenName?:string; familyName?:string}) {
  const given = creator.givenName?.trim(), family = creator.familyName?.trim();
  if (given && family) return cleanMetadataText(given + " " + family);
  const label = cleanMetadataText(creator.name || given || family || "");
  const parts = label.split(/\s*,\s*/u);
  return parts.length === 2 && parts.every(Boolean) ? parts[1] + " " + parts[0] : label;
}

export function buildDataCiteArxivQuery(focus: string, from: Date, until: Date) {
  // Limit recent DOI registrations before the provider ranks and paginates a full year's results.
  // Submission dates from each returned record are still checked by the caller.
  if (until.getTime() - from.getTime() <= 14 * 86_400_000) {
    const terms = discoverySearchTerms(focus);
    const field = (term: string) => `(titles.title:"${term}" OR descriptions.description:"${term}")`;
    const dateRange = `created:[${from.toISOString().slice(0, 10)} TO ${until.toISOString().slice(0, 10)}T23:59:59Z]`;
    if (!terms.length) return dateRange;
    const related = terms.slice(1).map(field);
    return [field(terms[0]), ...(related.length ? [`(${related.join(" OR ")})`] : []), dateRange].join(" AND ");
  }
  const terms = normalizeWorkTitle(focus)
    .split(" ")
    .filter((term) => term.length >= 3 && /^[a-z0-9-]+$/i.test(term) && !QUERY_STOP_WORDS.has(term))
    .slice(0, 6);
  const firstYear = Math.min(from.getUTCFullYear(), until.getUTCFullYear());
  const lastYear = Math.max(from.getUTCFullYear(), until.getUTCFullYear());
  const yearWindow = `publicationYear:[${firstYear} TO ${lastYear}]`;
  if (!terms.length) return yearWindow;
  const conceptGroups = Array.from({ length: Math.ceil(terms.length / 2) }, (_, index) => terms.slice(index * 2, index * 2 + 2))
    .filter((group) => group.length === 2 || terms.length === 1)
    .map((group) => `(${group.map((term) => `"${term}"`).join(" AND ")})`)
    .join(" OR ");
  return `(titles.title:(${conceptGroups}) OR descriptions.description:(${conceptGroups})) AND ${yearWindow}`;
}

export function parseDataCiteArxivRecords(payload: unknown,requireList=false,options?:{bibliographyOnly?:boolean;includeNotices?:boolean}): DataCiteArxivRecord[] {
  const data = (payload && typeof payload === "object" ? payload : {}) as DataCitePayload;
  if(requireList&&!Array.isArray(data.data))throw Error("Incomplete DataCite results");
  return (data.data || []).map((entry) => {
    const attributes = entry.attributes || {};
    const dataCiteDoi = String(attributes.doi || entry.id || "").trim().toLocaleLowerCase();
    const url = String(attributes.url || "").trim();
    const objectUrl = arxivPublicationUrl(dataCiteDoi);
    const urlIdentity = url ? arxivPublicationUrl(url) : null;
    const objectType = attributes.types?.resourceTypeGeneral?.toLowerCase();
    const validObject = objectUrl && (!entry.id || normalizePublicationDoi(entry.id) === normalizePublicationDoi(dataCiteDoi))
      && (!url || (urlIdentity === objectUrl)) && (!objectType || ["preprint","text","journalarticle"].includes(objectType));
    const arxivId = validObject ? arxivIdFromDataCiteDoi(dataCiteDoi) : "";
    const submitted = attributes.dates?.find((date) => date.dateType?.toLocaleLowerCase() === "submitted")?.date;
    const issued = attributes.dates?.find((date) => date.dateType?.toLocaleLowerCase() === "issued")?.date;
    const available = attributes.dates?.find((date) => date.dateType?.toLocaleLowerCase() === "available")?.date;
    const abstract = attributes.descriptions?.find((description) => description.descriptionType?.toLocaleLowerCase() === "abstract")?.description || "";
    const category = attributes.subjects?.find((subject) => subject.subjectScheme?.toLocaleLowerCase() === "arxiv")?.subject || "";
    const categoryMatch = category.match(/\(([^()]+)\)\s*$/);
    const versionLinks = new Set((attributes.relatedIdentifiers || []).filter(related =>
      (related.relationType === "IsVersionOf" || related.relationType === "IsIdenticalTo") &&
      related.relatedIdentifierType?.toUpperCase() === "DOI")
      .map(related => normalizePublicationDoi(related.relatedIdentifier)).filter((doi):doi is string => Boolean(doi && !preprintDoi(doi))));
    const publishedDoi = versionLinks.size === 1 ? [...versionLinks][0] || null : null;
    const title=cleanMetadataText(attributes.titles?.[0]?.title || "");
    const summary=cleanMetadataText(abstract);
    const preprintNotice=publicationNotice(title,summary)||
      (currentWithdrawal(attributes.dates) ? "withdrawal" as const :
       attributes.descriptions?.filter(d=>/^other$/i.test(d.descriptionType||""))
        .map(d=>repositoryNotice(cleanMetadataText(d.description||""))).find(Boolean));
    return {
      arxivId,
      dataCiteDoi,
      publishedDoi,
      ...(versionLinks.size>1?{conflictingJournalDois:[...versionLinks]}:{}),
      title,
      abstract: summary,
      ...(preprintNotice?{preprintNotice}:{}),
      authors: (attributes.creators || []).map(creatorName).filter(Boolean),
      publishedAt: isoDay(submitted || attributes.published || issued || available || attributes.publicationYear),
      updatedAt: isoDay(attributes.updated),
      url: url || (arxivId ? `https://arxiv.org/abs/${arxivId}` : dataCiteDoi ? `https://doi.org/${dataCiteDoi}` : ""),
      primaryCategory: categoryMatch?.[1] || category,
      citationCount: Math.max(0, Math.round(Number(attributes.citationCount) || 0)),
    };
  }).filter((record) => Boolean(record.arxivId && record.title && (!record.preprintNotice || options?.includeNotices)
    && (record.abstract || record.preprintNotice || options?.bibliographyOnly)));
}
