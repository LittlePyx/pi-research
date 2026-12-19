// Provider metadata is formatted as a list of people. A shared word in
// two bylines is not enough to attach a paper's abstract to another work.
function people(byline:string) {
  const text=(byline||"").normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase()
    .replace(/\bet al\.?$/u,"").trim();
  if (!text || /^(?:anonymous|unknown(?: authors?)?|n\/a|佚名|未知作者)$/u.test(text)) return [];
  const delimited=/[;；·、]|\s+and\s+/u.test(text);
  return text.split(delimited?/\s*(?:[;；·、]|\s+and\s+)\s*/u:/[,，]/u).map(name=>{
    // A semicolon-delimited list can preserve "family, given" names.
    const parts=name.split(",").map(p=>p.trim()).filter(Boolean);
    const ordered=delimited && parts.length===2?parts.reverse().join(" "):name;
    return ordered.replace(/[^\p{L}\p{N}]+/gu," ").trim();
  }).filter(Boolean);
}

function samePerson(left:string,right:string) {
  if (left===right) return true;
  const a=left.split(" "),b=right.split(" ");
  if (a.length<2 || b.length<2 || a.at(-1)!==b.at(-1)) return false;
  // A full name can explain an initial, never a different full name.
  return a.slice(0,Math.min(a.length,b.length)-1).every((v,i)=>v===b[i] ||
    (v.length===1 || b[i].length===1) && v[0]===b[i][0]);
}

export function compatibleBylines(left:string,right:string) {
  const a=people(left),b=people(right);
  if (!a.length || !b.length) return false;
  if (a.length===b.length && a.length>1 && [...a].sort().join("|")===[...b].sort().join("|")) return true;
  // Providers routinely truncate after the first few authors. Every
  // overlapping position has to agree, including the first author.
  return a.slice(0,b.length).every((name,i)=>samePerson(name,b[i]));
}

export function bylineSignature(byline:string) {
  // Retain initials and short names, including surnames such as Li and Yu.
  return people(byline).join("|") || "unknown-author";
}
