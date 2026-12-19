// A locator can help find evidence, but cannot stand in for a quotation.
// Match the entire fragment before adding any neighbouring sentence.
const identifiers = [
  /^(?:https?:\/\/|www\.)[\x21-\x7e]+$/iu,
  /^(?:\d+,\s*)?(?:(?:https?:\/\/)?(?:dx\.)?doi\.org\/|doi\s*:?\s*)?10\.\d{4,9}\/[\x21-\x7e]+(?:\/ [a-z]*\d+)?(?: \(\d{4}\))?$/iu,
  /^arxiv\s*:\s*(?:\d{4}\.\d{4,5}|[a-z.-]+\/\d{7})(?:v\d+)?(?: \[[\w.-]+\])?(?: \(\d{4}\))?$/iu,
  /^pmc?id\s*:?\s*(?:pmc)?\d{5,}$/iu,
  /^\\cite[tp]?\{[\w.\/:,-]+\}$/iu,
];
const pages = String.raw`(?:pp?\.? *)?[A-Z]?\d+(?: *- *[A-Z]?\d+)?`;
const volume = String.raw`(?:vol\.? *)?\d{1,5}(?:\(\d{1,4}\))?`;
const year = String.raw`(?:1[5-9]|20)\d\d[a-z]?`;
// Strings up to the start of the coordinates are checked separately. A
// result containing a citation may end in the same numbers as the journal.
const coordinates = new RegExp(String.raw`(?:^|[ ,])(?:`+[
  String.raw`${volume} *[,:] *${pages} *\(${year}\)`,
  String.raw`${volume} *\(${year}\)(?:[,:] *| +)(?:${pages}|pp)`,
  String.raw`${year}[,;] *${volume} *: *${pages}`,
  String.raw`vol\.? *\d+, *no\.? *\d+, *${pages}, *${year}`,
].join('|')+')$','iu');

function nameOnly(name:string) {
  const words=name.split(/[ ,.&]+/u).filter(Boolean);
  return words.length>0 && words.length<=18 &&
    words.every(w=>/^(?:\p{Lu}[\p{L}'’-]*|and|of|in|for|the|de|van|von|[\p{Script=Han}]{2,9}(?:学报|杂志|期刊))$/u.test(w));
}

function reference(value:string) {
  let text=value.trim().replace(/[.。]+$/u,'');
  if (text.startsWith('(') && text.endsWith(')')) text=text.slice(1,-1).trim();
  if (/^(?:see |参?见)?(?:(?:refs?\.?|citation|文献) *)?\[\d+(?: *[,-] *\d+)*\](?:(?:,? | and |,)?\[\d+(?: *[,-] *\d+)*\])*$/iu.test(text)) return true;
  if (/^(?:see )?refs?\.? *\d+(?: *[,-] *\d+)*$/iu.test(text)) return true;
  if (/^(?:see )?(?:supplementary )?(?:(?:fig(?:ure)?s?|table|eq(?:uation)?|theorem|lemma)\.? *\(?[A-Z]?\d+(?:\.\d+)?[a-z]?\)?(?: and \d+)?|appendix [A-Z])$/iu.test(text) ||
      /^(?:如|参?见)?(?:附录)?(?:图|表|式|定理|引理) *\(?[A-Z]?\d+(?:\.\d+)?[a-z]?\)? *(?:所示)?$/iu.test(text)) return true;
  text=text.replace(/^\[\d+\] */u,'');
  if (text.startsWith('[') && text.endsWith(']')) text=text.slice(1,-1).trim();
  else if (!text.includes('[')) text=text.replace(/\]$/u,'');
  if (!text) return false;
  if (identifiers.some(p=>p.test(text)) || /^pp?\.? *\d+ *- *\d+$/iu.test(text)) return true;
  // The same record may give both journal coordinates and a DOI.
  const suffix=text.match(/, ((?:doi[: ]|https?:\/\/doi\.org\/).+)$/iu);
  if (suffix && identifiers.some(p=>p.test(suffix[1]))) text=text.slice(0,suffix.index).replace(/\.$/u,'');
  const match=coordinates.exec(text);
  if (match && (match.index===0 || nameOnly(text.slice(0,match.index)))) return true;
  if (/^[\p{Script=Han}]{2,5}等 *\(\d{4}\)$/u.test(text)) return true;
  const authors=text.replace(/^(?:In )?\d{4}, */u,'').replace(/,? *(?:\(\d{4}[a-z]?\)| \d{4}[a-z]?)$/u,'');
  if (/ et al\.?$/iu.test(authors)) return nameOnly(authors.replace(/ et al\.?$/iu,''));
  return /(?:\(\d{4}[a-z]?\)|, \d{4}[a-z]?)$/u.test(text) && nameOnly(authors) &&
    /^(?:\p{Lu}[\p{L}'’-]+)$|(?:,|&| and )/u.test(authors);
}

export function referenceOnly(quote:string) {
  const text=quote.normalize('NFKC').replace(/[‐‑‒–—−]|--+/gu,'-')
    .replace(/\\(?:textit|textbf|mathbf|mathrm|emph)\{([^{}]+)\}/gu,'$1').replace(/\s+/gu,' ').trim();
  if (reference(text)) return true;
  const list=text.replace(/^\((.+)\)$/u,'$1').split(/; */u);
  return list.length>1 && list.every(reference);
}
