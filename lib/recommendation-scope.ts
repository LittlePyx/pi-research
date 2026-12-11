import { principalScopeMatch } from "./discovery/scope-concepts.ts";

type EvidenceUnit = {id:string; text:string};

export function requiredScopeClauses(scope = "") {
  if (!/(?:找|要求|重建|排除|必须|给出|证明|通过|比较|测量|研究问题|require|studies (?:of|that)|reconstruct|using|exclude|which|whether|how |must |measure|estimate|compare|至少|不少于|at least|minimum|only include|only studies)/iu.test(scope)) return [];
  return [...new Set(scope.split(/(?:[。；;！？\n]|[，,]\s*(?=(?:并|同时|排除|要求|给出|证明|优先|偏好|最好|prefer|excluding|and (?:give|report|provide|prove|measure))))/iu)
    .map(s=>s.trim()).filter(s=>s.length>=3 && !/^(?:优先|偏好|最好|prefer(?:ably)?\b)/iu.test(s)))];
}

export function requiredReconstructionYears(scope:string) {
  const target=requiredScopeClauses(scope).filter(s=>!/^(?:排除|excluding|exclude|不包括)/iu.test(s)).join(" ");
  if (!/重建|reconstruct/iu.test(target) || /千年(?:内|间|中)发生|events? (?:in|during|within)/iu.test(target)) return 0;
  const explicit=target.match(/(?:至少|覆盖|跨越|过去|over the (?:past|last)|spanning|at least|covering)\s*(\d[\d,]*)\s*[- ]?(?:年|years?)/iu);
  if (explicit) return Number(explicit[1].replaceAll(",",""));
  return /(?:过去|近|覆盖|跨越|至少)(?:一|1)?千年|(?:last|past|entire|full|at least a)\s+millennium|millennial[- ]length/iu.test(target)?1000:0;
}

// Dates of observations used for calibration do not measure reconstruction length.
export function reconstructionSpan(text:string) {
  let longest=0;
  for (const clause of text.normalize("NFKC").split(/[.;；。!?]|\bwhereas\b|\bwhile\b/iu)) {
    if (!/reconstruct|temperatures? (?:record|series|history|were extended back)|气温(?:序列|记录)|重建/iu.test(clause)) continue;
    const clean=clause.split(/(?:calibrat|instrumental (?:period|record)|(?:earlier|previous|prior) (?:studies|work|reconstruction)|校准|前人)/iu)[0];
    for (const m of clean.matchAll(/(?:AD\s*|CE\s*)?(\d{3,4})\s*(?:CE|AD|年)?\s*(?:[-–—]|to|through|until|至|到)\s*(?:AD\s*|CE\s*)?(\d{3,4})(?:\s*(?:CE|AD|年))?/giu))
      longest=Math.max(longest,Number(m[2])-Number(m[1])+1);
    for (const m of clean.matchAll(/(?:over |past |last |spanning |covers? |length of )(\d[\d,]*)[- ](?:years?|yr)\b|(\d[\d,]*)[- ](?:year|yr)[- ](?:long )?(?:temperature |summer )?reconstruction/giu))
      longest=Math.max(longest,Number((m[1]||m[2]).replaceAll(",","")));
    if (/(?:past|last|full|entire) millennium\b|millennium[- ]long|千年(?:气温|温度)重建/iu.test(clean)) longest=Math.max(longest,1000);
  }
  return longest;
}

export function checkScopeEvidence(scope = "", data:unknown, units:EvidenceUnit[], title="") {
  const clauses=requiredScopeClauses(scope);
  const checks=Array.isArray(data)?data:[];
  const failures:string[]=[];
  const accepted:{criterion:number;evidenceId:string;quote:string}[]=[];
  for (const [index,clause] of clauses.entries()) {
    const matches=checks.filter(c=>c?.criterion===index+1);
    const c=matches[0];
    const quote=typeof c?.quote==="string"?c.quote.trim():"";
    const unit=units.find(u=>u.id===c?.evidenceId);
    if (matches.length!==1 || c?.verdict!=="supported" || quote.length<8 || !unit?.text.includes(quote)) {
      failures.push(clause);
    } else accepted.push({criterion:index+1,evidenceId:unit.id,quote});
  }
  const facts=units.map(u=>u.text).join(" ");
  if (/相对误差|收敛保证|relative error|convergence guarantee/iu.test(scope) &&
      /krylov/iu.test(scope) && !facts.split(/[.!?。！？]/u).some(sentence =>
        /(?:\b(?:prov(?:e[sd]?|ing)|establish(?:es|ed)?|deriv(?:e[sd]?|ing)|guarantee[sd]?|obtain(?:s|ed)?|show(?:s|n)?|yield(?:s|ed)?|theorem|bound(?:s|ed)?)\b|证明|给出)/iu.test(sentence) &&
        /(?:approximation (?:guarantee|factor)|factor approximat|relative error|(?:norm|approximation) error bounds?|converg(?:es? (?:linearly|quadratically|geometrically)|ence (?:bound|rate|guarantee))|误差(?:界|上界)|收敛(?:界|率))/iu.test(sentence)))
    failures.push("Missing a demonstrated approximation bound or convergence result");
  if (principalScopeMatch(scope.split(/排除|excluding|exclude/iu)[0],title,units.map(u=>u.text).join(". "))===false) failures.push("Evidence does not establish the requested method and primary outcome");
  const minimum=requiredReconstructionYears(scope);
  if (minimum && !accepted.some(c=>reconstructionSpan(units.find(u=>u.id===c.evidenceId)?.text || "")>=minimum))
    failures.push("Missing evidence for a reconstruction spanning "+minimum+" years");
  return {passed:failures.length===0,criteria:clauses,checks:accepted,failures};
}
