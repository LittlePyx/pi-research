// Explicitly named frequencies only. Exclude control tones, readout resonators,
// auxiliary qubits and MHz-scale couplings. Use the conservative 1–300 GHz
// range in NASA Electromagnetic Math, "Exploring the Microwave Band".
const quantity = /^(?:storage|memory) (?:cavity|resonator|mode) (?:resonance |resonant )?frequency$/i;
const symbol = /^\\\((?:\\omega|f|\\nu)(?:_(?:[a-zA-Z]|\{[a-zA-Z]{1,12}\}))?(?:\/(?:2\\pi|\(2\\pi\)))?\\\)$/;
const value = /^(\d{1,6}(?:\.\d+)?)\s*(MHz|GHz)$/;
const inBand = (amount:string,unit:string) => {
  const ghz=Number(amount)/(unit==="MHz"?1000:1);
  return ghz>=1 && ghz<=300;
};

export function storageParameter(cells:string[]) {
  if (cells.length!==3 || !quantity.test(cells[0]) || !symbol.test(cells[1])) return;
  const m=value.exec(cells[2]);
  if (m && inBand(m[1],m[2])) return cells.join(" ");
}
export function storageParameterValue(text:string) {
  const row=text.match(/^(.+?) (\\\(.{1,65}\\\)) (\d{1,6}(?:\.\d+)?\s*(?:MHz|GHz))$/);
  if (row && storageParameter(row.slice(1))===text) return row[3];
}

// Exclude explicit assignments to control, comparison or readout hardware.
// Another component can occur in the same sentence as the storage device.
// Test the local phrase around each property, not a list of device keywords.
function otherDevice(before:string,after:string) {
  const left=before.slice(-95).split(/[,，;；]|\b(?:whereas|but|while)\b/iu).at(-1)!;
  const right=after.slice(0,94);
  return /\b(?:read[- ]?out|auxiliary|ancilla|transmon|control|probe|comparison|reference|pump)(?: (?:system|circuit|line|mode|setup|device|module|unit|stage))?(?: (?:relies on|is|was|uses?|includes?|requires?|employs?|consists of|with|via|through|using|performed (?:via|with|by)|resonator is))?(?: (?:a|an|our|the|another|separate|second|only|dedicated)){0,3}\s*$/iu.test(left) ||
    /\b(?:not|never|without|unlike|rather than|instead of|compared (?:with|to)|in contrast to|not using|do not use|lack of)(?: (?:an?|the|our))?\s*$/iu.test(left) ||
    /(?:读出|读取|对照|辅助|控制)(?:装置|器件|回路|谐振器)?(?:采用|使用|依靠|利用|依赖|基于|为|是|的)?\s*$/u.test(left) ||
    /^\s*(?:(?:is|was|were|are|will be|would be|used|employed|needed|required|serves?|acts?|functions?|works?|only|solely|exclusively|dedicated|mainly|the|our|an?|for|in|as|to)\s+){0,7}(?:read[- ]?out|reading out|monitoring the ancilla|control (?:mode|unit|circuit)|comparison|probing the qubit)\b/iu.test(right) ||
    /^\s*(?:is )?couple[ds] to (?:the )?readout only\b/iu.test(right) ||
    /^\s*(?:仅|只|专门|是|来)?(?:用于|用来|作为|充当|进行)?(?:读出|读取|对照)/u.test(right) ||
    /^(?:\s+(?:is|was|would be|could be))?\s+(?:not|absent|omitted|planned|proposed|would|could)\b/iu.test(right);
}

function confirmedApparatus(sentence:string) {
  return !/\b(?:we propose to|we plan to|could (?:use|employ)|if we used|in (?:a |the )?(?:proposed|hypothetical|simulated) device|future (?:device|experiment|work))\b|计划采用|拟使用|假设使用/iu.test(sentence);
}

export function storageApparatus(sentence:string) {
  if (!confirmedApparatus(sentence)) return {superconducting:false,microwave:false};
  const assigned=(phrase:RegExp)=>Array.from(sentence.matchAll(phrase)).some(m=>
    !otherDevice(sentence.slice(0,m.index),sentence.slice(m.index+m[0].length)));
  const superconducting=assigned(/\bsuperconducting (?:microwave |storage |3d |three-dimensional |high-q |alumini?um |quantum ){0,4}(?:cavit(?:y|ies)|resonator)s?\b|\b(?:cavity|resonator) (?:made of superconducting|is superconducting)\b|超导(?:三维|微波|存储|谐振){0,4}(?:腔|谐振器)/giu);
  const microwave=assigned(/\bmicrowave[ -](?:storage |superconducting |3d |three-dimensional |high-q |quantum ){0,4}(?:cavit(?:y|ies)|resonator)s?\b|\b(?:storage mode|cavity|resonator) (?:operat\w* |resonat\w* |frequency |at |of |is |in |the ){1,5}microwave (?:band|range)\b|微波(?:超导|三维|存储|谐振){0,4}(?:腔|谐振器)/giu);
  return {superconducting,microwave:microwave||microwaveFrequencyInText(sentence)};
}

export function microwaveFrequencyInText(sentence:string) {
  if (!confirmedApparatus(sentence) || /\b(?:simulat\w*|would|might|hypothetical|proposed|design target|estimated|planned|predict\w*|expected|detuning|offset)\b/i.test(sentence)) return false;
  for (const m of sentence.matchAll(/(?<![\d.,-])(\d{1,6}(?:\.\d+)?)\s*(GHz|MHz)\b/g)) {
    if (!inBand(m[1],m[2])) continue;
    const before=sentence.slice(0,m.index),after=sentence.slice(m.index+m[0].length);
    const label=after.match(/^[- ](?:storage |superconducting |3d |three-dimensional |high-q |quantum ){0,4}(?:cavity|resonator)\b(?! (?:drive|pulse|tone|pump|detuning))/i);
    if (label && !otherDevice(before,after.slice(label[0].length)) &&
        !/(?:readout|control|ancilla|auxiliary|transmon|probe|pump|drive|driven|tuning|below|above|approximately|[<>≤≥])\s*$/i.test(before)) return true;
    const owner=before.match(/(?:storage mode|cavity|resonator) (?:operat\w* |resonat\w* |frequency |at |of |is |in |the ){1,5}$/i);
    if (owner && !otherDevice(before.slice(0,owner.index),after) &&
        !/\b(?:transmon|control|readout|drive|ancilla|auxiliary|pump|probe)\b.{0,55}(?:mode|cavity|resonator)\b/i.test(before)) return true;
  }
  return false;
}
