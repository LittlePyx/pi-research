import { evidenceCriteria, prepareScopeEvidence } from "./recommendation-scope.ts";
import { problemSignature } from "./problem-evidence.ts";
import {replayQuestion, supportsSavedScope, type ReviewSource} from "./current-problem-evidence.ts";
import { arxivPublicationUrl, normalizePublicationDoi, preprintDoi } from "./publication-versions.ts";
import {techRxivDoi} from "./registry-doi.ts";
import { journalSection, scopeSourceUrl } from "./discovery/scope-passages.ts";

export type ReadingCriterion = { label:string; forQuestion?:true; citations:{quote:string;context?:string;sourceUrl?:string;recordDoi?:string}[] };

// Project only verified excerpts for the current paper. Never return model
// reports, internal instructions, third-party links or claims as quotations.
export function readingCriteria(paper:{
  verificationStatus:string; verificationJson:string; abstractText:string;
  doi:string|null; url:string; preprintUrl?:string|null; source?:string; canonicalId?:string; journalDoi?:string|null; journalUrl?:string|null;
},abstractPreprintUrl?:string):ReadingCriterion[] {
  if (!["verified","revised"].includes(paper.verificationStatus)) return [];
  try { return projectReadingCriteria(paper,JSON.parse(paper.verificationJson)?.scopeEvidence,abstractPreprintUrl); }
  catch { return []; }
}

type CheckedScope = ReturnType<ReturnType<typeof prepareScopeEvidence>["check"]>;

// A registry landing page is a way to check the paper, not proof that
// its HTML contains the stored abstract. Never infer it from model output
// or use it as a substitute for an unresolved manuscript attribution.
function abstractRecord(paper:ReviewSource & {source?:string; journalDoi?:string|null; journalUrl?:string|null}) {
  if (!["crossref","openalex","semantic_scholar","europe_pmc"].includes(paper.source||"")) return;
  const doi=normalizePublicationDoi(paper.doi);
  if (!doi || doi.length>255 || !/^10\.\d{4,9}\/[-a-z0-9._;()/]+$/.test(doi) ||
      /\/\.{1,2}(?:\/|$)/.test(doi) || paper.canonicalId?.toLowerCase()!=="doi:"+doi ||
      paper.url.toLowerCase()!=="https://doi.org/"+doi) return;
  if (!preprintDoi(doi)) return paper.preprintUrl ? undefined : doi;
  // A Crossref deposit with no linked journal can refer back to its own
  // registry record. Do not infer a version, manuscript or article URL.
  if (paper.source!=="crossref" || paper.journalDoi!==null || paper.journalUrl!==null ||
      paper.preprintUrl?.toLowerCase()!=="https://doi.org/"+doi) return;
  if (techRxivDoi(doi) || /^10\.(?:2139\/ssrn\.[1-9]\d*|21203\/rs\.3\.rs-[1-9]\d*\/v[1-9]\d*|1101\/(?:\d{4}\.\d{2}\.\d{2}\.\d+|\d{5,7})(?:v\d+)?)$/.test(doi))
    return doi;
}

// Use the validated check directly. A round trip through JSON would repeat
// the same work on every previously recommended paper in the library.
function projectReadingCriteria(paper:ReviewSource,audit:CheckedScope,abstractPreprintUrl?:string):ReadingCriterion[] {
  const source=abstractPreprintUrl&&abstractPreprintUrl===arxivPublicationUrl(paper.preprintUrl)?abstractPreprintUrl:undefined;
  const recordDoi=abstractPreprintUrl?undefined:abstractRecord(paper);
  const abstract=paper.abstractText.replace(/\s+/gu," ").trim();
  const preprint=scopeSourceUrl(paper.url,paper.doi,paper.preprintUrl);
  try {
    if (audit?.passed!==true || !Array.isArray(audit.criteria) || !Array.isArray(audit.checks) ||
        audit.criteria.length!==audit.checks.length || audit.criteria.length>24) return [];
    const results:ReadingCriterion[]=[];
    for (const [index,label] of audit.criteria.entries()) {
      const check=audit.checks[index];
      if (!check || check.criterion!==index+1 || typeof label!=="string" || label.length>1200) return [];
      const citations:ReadingCriterion["citations"]=[];
      for (const c of [check,...(check.additionalEvidence||[])].slice(0,5)) {
        const quote=c?.quote;
        if (typeof quote!=="string" || quote.trim().length<8 || quote.length>260) continue;
        const context=typeof c.context==="string" && c.context.length<=320 && c.context.includes(quote) &&
          (c.sourceUrl || abstract.includes(c.context))?c.context:undefined;
        const citation=context?{quote,context}:{quote};
        if (c.sourceUrl) {
          if (!/^body:[1-3]$/.test(c.evidenceId) || typeof c.sourceUrl!=="string") continue;
          if (journalSection(c.sourceUrl,c.sourceDoi,paper.doi)) citations.push({...citation,sourceUrl:c.sourceUrl});
          else if (!c.sourceDoi && preprint &&
            c.sourceUrl.startsWith(preprint+"#") && /^[a-z0-9][a-z0-9_.:-]{0,90}$/i.test(c.sourceUrl.slice(preprint.length+1)))
            citations.push({...citation,sourceUrl:c.sourceUrl});
        } else if (abstract.includes(quote)) {
          if (source) citations.push({...citation,sourceUrl:source});
          else if (recordDoi && !c.sourceDoi) citations.push({...citation,recordDoi});
          else citations.push(citation);
        }
      }
      // The same words may appear in the abstract and the paper or
      // in different sections with different surrounding qualifications.
      const distinct=citations.filter((c,i)=>citations.findIndex(other=>
        other.sourceUrl===c.sourceUrl && other.recordDoi===c.recordDoi && other.quote===c.quote && other.context===c.context)===i);
      if (distinct.length) results.push({label,citations:distinct});
    }
    return results;
  } catch { return []; }
}
type QuestionPaper=ReviewSource;
type OwnedPaper=QuestionPaper&{
  source?:string;
  previouslyLinked?:number; problemId?:string|null;problemTrackId?:string|null;problemQuestion?:string|null;
};

// Use one decision for the live list and for the evidence tab. Link validation
// here is also required after a successful replay of the original passages.
export function prepareQuestion(question:string) {
  return prepareScopeEvidence(question.trim(),true);
}

export function currentQuestionCriteria(paper:QuestionPaper, question:string | ReturnType<typeof prepareQuestion>, signature:string, abstractPreprintUrl?:string) {
  try {
    const result=replayQuestion(paper,typeof question==="string"?prepareQuestion(question):question,signature);
    if (!result) return;
    const criteria=projectReadingCriteria(paper,result.checked,abstractPreprintUrl);
    if (criteria.length!==result.checked.checks.length) return;
    return {criteria,shared:result.shared,legacy:result.legacy};
  } catch { return; }
}

export async function readingSelectionCriteria(paper:OwnedPaper,abstractPreprintUrl?:string) {
  const space=readingCriteria(paper,abstractPreprintUrl);
  const {problemId:id,problemTrackId:trackId,problemQuestion:question}=paper;
  const independent=()=>{
    if (!space.length) return [];
    try {
      const proof=JSON.parse(paper.verificationJson)?.problemScopeEvidence;
      if ((proof?.shared===true || proof===undefined && paper.previouslyLinked) && !supportsSavedScope(paper)) return [];
      return space;
    } catch { return []; }
  };
  if (!id || !trackId || !question?.trim() || !["verified","revised"].includes(paper.verificationStatus)) return independent();
  const signature=await problemSignature({id,trackId,question});
  const result=currentQuestionCriteria(paper,question,signature,abstractPreprintUrl);
  if (!result) {
    // An identical, jointly reviewed criterion can't become valid again
    // just by losing its question label. Keep independent space evidence.
    try {
      const report=JSON.parse(paper.verificationJson);
      const proof=report?.problemScopeEvidence;
      if (proof?.shared===true && proof.signature===signature) return [];
      if (proof===undefined && space.length &&
          JSON.stringify(report?.scopeEvidence?.criteria)===JSON.stringify(evidenceCriteria(question.trim(),true))) return [];
    } catch { return []; }
    return independent();
  }
  if (result.legacy) return result.criteria;
  const questionEvidence=result.criteria.map(c=>({...c,forQuestion:true as const}));
  return result.shared ? questionEvidence : [...questionEvidence,...space];
}
