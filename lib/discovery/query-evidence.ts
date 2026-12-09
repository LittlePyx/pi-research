// Measure overlap across the specific concepts in one planned search. Index scores alone
// cannot compare a preprint from a scoreless feed with a ranked catalogue result.
function words(text: string) {
  return [...new Set((text.toLowerCase().match(/[a-z][a-z0-9]*/g) || [])
    .filter(word => word.length > 2 && !common.has(word))
    .map(word => word.replace(/ies$/, "y").replace(/sses$/, "ss").replace(/(?<!s)s$/, "").replace(/ing$/, "")))];
}

const common = new Set("and are for from the with using based ground via new study research methods recent paper latest".split(" "));

export function queryEvidenceScorer(queries: string[]) {
  const groups = queries.map(words).filter(group => group.length >= 2);
  return (text: string) => {
    const evidence = new Set(words(text));
    return Math.max(0, ...groups.map(group => group.filter(term => evidence.has(term)).length / group.length));
  };
}

export function shortlistByQueryEvidence<T extends { title: string; abstractText: string }>(candidates: T[], queries: string[], limit: number) {
  if (limit <= 0) return [];
  const score = queryEvidenceScorer(queries);
  return candidates.filter(candidate => candidate.abstractText.trim().length >= 120).map(candidate => ({
    candidate, coverage: score(candidate.title + " " + candidate.abstractText),
  })).filter(hit => hit.coverage >= 0.5).sort((a, b) => b.coverage - a.coverage)
    .slice(0, limit).map(hit => hit.candidate);
}