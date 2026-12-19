// Numeric magnitudes in a unit-qualified expression. Callers decide
// whether the value is a duration, a proportion, or a calendar date.
const digits="零一二三四五六七八九";
export function quantityValue(value:string):number {
  if (!value || value.length>32) return NaN;
  if (value==="万" || value==="萬") return 10000;
  if (/^\d+(?:\.\d+)?[千萬万]$/u.test(value))
    return Number(value.slice(0,-1))*(value.endsWith("千")?1000:10000);
  if (/^\d+(?:\.\d+)?$/u.test(value))return Number(value);
  const decimal=value.match(/^([^点]+)点([零〇一二三四五六七八九]+)$/u);
  if (decimal) {
    const fraction=[...decimal[2].replace(/〇/gu,"零")].map(c=>digits.indexOf(c)).join("");
    return Number(quantityValue(decimal[1])+"."+fraction);
  }
  const large=value.match(/^([^萬万]+)[万萬]([^萬万]*)$/u);
  if (large)return quantityValue(large[1])*10000+(large[2]?quantityValue(large[2]):0);
  const units:Record<string,number>={十:10,百:100,千:1000};
  let number=0,digit=0,last=10000;
  for(const letter of value.replace(/[两兩]/gu,"二").replace(/〇/gu,"零")) {
    const n=digits.indexOf(letter);
    if(n>=0) {
      if(digit)return NaN;
      digit=n;
    }else{
      const power=units[letter];
      if(!power||power>=last)return NaN;
      number+=(digit||1)*power;
      last=power;
      digit=0;
    }
  }
  return number+digit;
}

