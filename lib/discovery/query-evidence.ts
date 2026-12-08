// Measure overlap across the specific concepts in one planned search. Index scores alone
// cannot compare a preprint from a scoreless feed with a ranked catalogue result.
function words(text: string) {
  return [...new Set((text.toLowerCase().match(/[a-z][a-z0-9]*/g) || [])
    .filter(word => word.length > 2 && !common.has(word))
    .map(word => word.replace(/ies$/, "y").replace(/sses$/, "ss").replace(/(?<!s)s$/, "").replace(/ing$/, "")))];
}

const common = new Set("and are for from the with using based ground via new study research methods recent paper latest".split(" "));

export function shortlistByQueryEvidence<T extends { title: string; abstractText: string }>(candidates: T[], queries: string[], limit: number) {
  if (limit <= 0) return [];
  const groups = queries.map(words).filter(group => group.length >= 2);
  if (!groups.length) return [];
  return candidates.filter(candidate => candidate.abstractText.trim().length >= 120).map(candidate => {
    const evidence = new Set(words(candidate.title + " " + candidate.abstractText));
    const coverage = Math.max(...groups.map(group => group.filter(term => evidence.has(term)).length / group.length));
    return { candidate, coverage };
  }).filter(hit => hit.coverage >= 0.5).sort((a, b) => b.coverage - a.coverage)
    .slice(0, limit).map(hit => hit.candidate);
}