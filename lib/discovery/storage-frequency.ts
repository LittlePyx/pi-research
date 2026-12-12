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

export function microwaveFrequencyInText(sentence:string) {
  if (/\b(?:simulat\w*|would|might|hypothetical|proposed|design target|estimated|planned|predict\w*|expected|detuning|offset)\b/i.test(sentence)) return false;
  for (const m of sentence.matchAll(/(?<![\d.,-])(\d{1,6}(?:\.\d+)?)\s*(GHz|MHz)\b/g)) {
    if (!inBand(m[1],m[2])) continue;
    const before=sentence.slice(0,m.index),after=sentence.slice(m.index+m[0].length);
    if (/^[- ](?:storage |superconducting |3d |three-dimensional |high-q |quantum ){0,4}(?:cavity|resonator)\b(?! (?:drive|pulse|tone|pump|detuning))/i.test(after) &&
        !/(?:readout|control|ancilla|auxiliary|transmon|probe|pump|drive|driven|tuning|below|above|approximately|[<>≤≥])\s*$/i.test(before)) return true;
    if (/(?:storage mode|cavity|resonator) (?:operat\w* |resonat\w* |frequency |at |of |is |in |the ){1,5}$/i.test(before) &&
        !/\b(?:transmon|control|readout|drive|ancilla|auxiliary|pump|probe)\b.{0,55}(?:mode|cavity|resonator)\b/i.test(before)) return true;
  }
  return false;
}
