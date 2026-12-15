import { problemSignature } from "./problem-evidence.ts";
import { evidenceCriteria } from "./recommendation-scope.ts";
import { arxivPublicationUrl } from "./publication-versions.ts";
import { journalSection, scopeSourceUrl } from "./discovery/scope-passages.ts";

export type ReadingCriterion = { label:string; forQuestion?:true; citations:{quote:string;context?:string;sourceUrl?:string}[] };

// Project only verified excerpts for the current paper. Never return model
// reports, internal instructions, third-party links or claims as quotations.
export function readingCriteria(paper:{
  verificationStatus:string; verificationJson:string; abstractText:string;
  doi:string|null; url:string; preprintUrl?:string|null;
},abstractPreprintUrl?:string):ReadingCriterion[] {
  if (!["verified","revised"].includes(paper.verificationStatus)) return [];
  const source=abstractPreprintUrl&&abstractPreprintUrl===arxivPublicationUrl(paper.preprintUrl)?abstractPreprintUrl:undefined;
  const abstract=paper.abstractText.replace(/\s+/gu," ").trim();
  const preprint=scopeSourceUrl(paper.url,paper.doi,paper.preprintUrl);
  try {
    const audit=JSON.parse(paper.verificationJson)?.scopeEvidence;
    if (audit?.passed!==true || !Array.isArray(audit.criteria) || !Array.isArray(audit.checks) ||
        audit.criteria.length!==audit.checks.length || audit.criteria.length>24) return [];
    const results:ReadingCriterion[]=[];
    for (const [index,label] of audit.criteria.entries()) {
      const check=audit.checks[index];
      if (!check || check.criterion!==index+1 || typeof label!=="string" || label.length>1200) return [];
      const citations:ReadingCriterion["citations"]=[];
      for (const c of [check,...(check.additionalEvidence||[])].slice(0,5)) {
        const quote=c?.quote;
        if (typeof quote!=="string" || quote.trim().length<8 || quote.length>260 || citations.some(v=>v.quote===quote)) continue;
        const context=typeof c.context==="string" && c.context.length<=320 && c.context.includes(quote) &&
          (c.sourceUrl || abstract.includes(c.context))?c.context:undefined;
        const citation=context?{quote,context}:{quote};
        if (c.sourceUrl) {
          if (!/^body:[1-3]$/.test(c.evidenceId) || typeof c.sourceUrl!=="string") continue;
          if (journalSection(c.sourceUrl,c.sourceDoi,paper.doi)) citations.push({...citation,sourceUrl:c.sourceUrl});
          else if (!c.sourceDoi && preprint &&
            c.sourceUrl.startsWith(preprint+"#") && /^[a-z0-9][a-z0-9_.:-]{0,90}$/i.test(c.sourceUrl.slice(preprint.length+1)))
            citations.push({...citation,sourceUrl:c.sourceUrl});
        } else if (abstract.includes(quote)) citations.push(source?{...citation,sourceUrl:source}:citation);
      }
      if (citations.length) results.push({label,citations});
    }
    return results;
  } catch { return []; }
}
type OwnedPaper=Parameters<typeof readingCriteria>[0]&{
  problemId?:string|null;problemTrackId?:string|null;problemQuestion?:string|null;
};

// Reconstruct labels from the current confirmed question, never from generated
// review text. Don't expose a partial set as support for a complete question.
export async function readingSelectionCriteria(paper:OwnedPaper,abstractPreprintUrl?:string) {
  const space=readingCriteria(paper,abstractPreprintUrl);
  const {problemId:id,problemTrackId:trackId,problemQuestion:question}=paper;
  if (!id || !trackId || !question?.trim() || !["verified","revised"].includes(paper.verificationStatus))return space;
  try {
    const report=JSON.parse(paper.verificationJson);
    const proof=report?.problemScopeEvidence;
    if (report?.scopeEvidence?.passed!==true || proof?.passed!==true || !Array.isArray(proof.checks) ||
        proof.signature!==await problemSignature({id,trackId,question})) return space;
    const criteria=evidenceCriteria(question.trim(),true);
    if (!criteria.length || criteria.length!==proof.required || criteria.length!==proof.checks.length) return space;
    // Reuse the same quote, DOI, manuscript version and source-link checks.
    const checked=readingCriteria({...paper,verificationJson:JSON.stringify({
      scopeEvidence:{passed:proof.passed,criteria,checks:proof.checks}
    })},abstractPreprintUrl);
    if (checked.length!==criteria.length) return space;
    const questionEvidence=checked.map(c=>({...c,forQuestion:true as const}));
    return proof.shared===true ? questionEvidence : [...questionEvidence,...space];
  } catch { return space; }
}
