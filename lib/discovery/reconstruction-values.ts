import { quantityValue } from "./quantity-value.ts";
import { comparableScopeText } from "./scope-concepts.ts";
import { established, reconstructionOutcome, sentences } from "./statement-context.ts";
import { reconstructionDates, requestedSummer, seasonalText, summerReconstruction } from "./reconstruction-target.ts";

// A calendar range is neither endpoint in isolation nor a requested length.
// Keep positions so publication, validation and input periods can be ignored.
const calendar=/(?<!\d)(?:(?:AD|CE)\s*|公元\s*)?(\d{3,4})\s*(?:CE|AD|年)?\s*(?:-|to|through|until|至|到)\s*(?:(?:AD|CE)\s*|公元\s*)?(\d{3,4})(?!\d)(?!\s*(?:BCE?|BP|years?|yrs?)\b)(?:\s*(?:CE|AD|年))?/giu;

function calendarIntervals(text:string) {
  return [...text.matchAll(calendar)].filter(match=>{
    // Ranges of elevations and specimen counts can look exactly like dates.
    const suffix=text.slice(match.index+match[0].length);
    return !/^\s*(?:(?:mm|cm|km|m|metres?|meters?|samples?|trees?|plots?|specimens?|cores?|sites?|records?|yr|yrs|ka|kyr|years?)\b|米|千米|公里|毫米|厘米|[份根棵株个枚件处]|样本|树芯)/iu.test(suffix);
  });
}

export function withoutCalendarYears(scope:string) {
  return scope.replace(calendar," ");
}

// Normalize lengths only when a year unit follows. Leave dates, sample
// counts and ages of individual events alone.
export function normalizedYearLengths(text:string) {
  return text
    .replace(/(?<![\d.])(\d+(?:\.\d+)?)\s*(?:kyrs?|thousand[- ]years?)\b(?!\s*(?:ago|BP)\b)/giu,
      (_part,n)=>Number(n)*1000+" years")
    .replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten)[- ]thousand[- ]years?\b(?!\s*(?:ago|BP)\b)/giu,
      (_part,n)=>["","one","two","three","four","five","six","seven","eight","nine","ten"].indexOf(n.toLowerCase())*1000+" years")
    .replace(/(?<![\d.])(\d+(?:\.\d+)?\s*[千萬万]|[零〇一二三四五六七八九十百千萬万两兩]+)\s*年(?!以?前|代|级|紀|纪|(?:内|间|中)发生)/gu,(all,n)=>{
      const length=quantityValue(n.replace(/\s/gu,""));
      return Number.isSafeInteger(length)&&length>=100 ? length+"年":all;
    });
}

function otherPeriod(before:string,after:string) {
  if (/\b(?:chronolog(?:y|ies)|tree[- ]ring(?:s| records?)?|proxy (?:data|records?)) (?:spanning|covering)\s*(?:AD|CE)?\s*$|(?:树轮序列|年表).{0,6}(?:覆盖|起止|跨越)(?:的)?\s*$/iu.test(before)) return true;
  const prefix=before.slice(-85).split(/[,，;；]|\b(?:reconstruct\w*|covering|spanning)\b|重建|覆盖|跨越/iu).at(-1)||"";
  if (/\b(?:publish\w*|appeared|publication|released?|dated|calibrat\w*|validat\w*|observations?|instrumental|training|chronolog(?:y|ies)|tree[- ]ring\w*|measured)\b|发表|出版|刊登|校准|校验|验证|拟合|观测|年表/iu.test(prefix)) return true;
  return /^\s*(?:年间|年|间)?\s*(?:的|为|作(?:为)?)?(?:发表|出版|刊登|校准|校验|验证|拟合|观测|年表|树轮序列|\s*(?:publication|calibration|validation|training|reference|instrumental|observations?|tree[- ]ring (?:series|chronology))\b)/iu.test(after);
}

export function coversRequestedDates(scope:string,facts:string,season:string) {
  scope=seasonalText(comparableScopeText(scope));
  const required=calendarIntervals(scope).filter(m=>
    !otherPeriod(scope.slice(0,m.index),scope.slice(m.index+m[0].length)));
  if (!required.length) return true;
  const dates=outputs(facts,season).flatMap(v=>v.ranges);
  return required.every(m=>{
    const start=Number(m[1]),end=Number(m[2]);
    return start<=end && dates.some(r=>r.start<=start && r.end>=end);
  });
}

// These are calendar intervals, inclusive of both endpoints. Dates of
// instruments and input series have already been removed from the result.
// An age (e.g. 10,000 years ago) is a point in time, even when
// the author reconstructs temperature at that particular date.
export function durationText(text:string) {
  return normalizedYearLengths(text)
    .replace(/\d[\d,.]*[- ](?:years?|yrs?)\s*(?:ago|BP|before present)\b/giu," ")
    .replace(/\d[\d,.]*\s*年\s*(?:以?前|代)/gu," ");
}

function periods(text:string) {
  text=durationText(text);
  const ranges:{start:number;end:number}[]=[], lengths:number[]=[];
  for (const m of calendarIntervals(text)) {
    ranges.push({start:Number(m[1]),end:Number(m[2])});
  }
  for (const m of text.matchAll(/(?:over |past |last |spanning |spans? |covers? |covering |for |length of |reconstruct(?:ed|ing)? )(\d[\d,]*)[- ](?:years?|yrs?)\b|(\d[\d,]*)[- ](?:year|yr)[- ](?:long )?(?:(?:M?JJ(?:AS?)?|JAS?|temperature|summer|mean|air) ){0,5}reconstruction|(?:过去|覆盖|跨越|近|重建(?:了)?)\s*(\d[\d,]{2,7})\s*年(?!至|到|-)|(\d[\d,]*) years? long\b/giu)) {
    lengths.push(Number((m[1]||m[2]||m[3]||m[4]).replaceAll(",","")));
  }
  const millennium=/(?:past|last|full|entire) millennium\b|millenni(?:um|al)[- ](?:long|length) (?:(?:M?JJ(?:AS?)?|JAS?|summer|temperature|air|mean|regional|annual|surface) ){0,6}reconstruction\b|千年(?:夏季)?(?:气温|温度)重建/iu.test(text);
  return {ranges,lengths,millennium};
}

function outputs(text:string,season:string) {
  const matches:ReturnType<typeof periods>[]=[];
  for (const clause of sentences(text)) {
    if (!/reconstruct|temperatures? (?:record|series|history|were extended back)|气温(?:序列|记录)|重建/iu.test(clause) ||
        !established(clause) || /model simulations?|simulated temperatures?|early observations?|no reconstruction|未重建/iu.test(clause) ||
        !reconstructionOutcome(clause)) continue;
    const target=season ? summerReconstruction(clause,season) : clause;
    if (!target) continue;
    const clean=reconstructionDates(seasonalText(target));
    if (!clean) continue;
    const values=periods(clean);
    if (values.ranges.some(({start,end})=>start<=0 || start>end || end>new Date().getUTCFullYear()+1)) continue;
    matches.push(values);
  }
  return matches;
}

// An explicit reconstruction interval takes precedence over a loose
// description of the era, including in a different sentence.
export function reconstructionSpan(text:string,season:boolean|string=false) {
  let interval=0, duration=0;
  for (const values of outputs(text,season===true?"summer":season||"")) {
    for (const {start,end} of values.ranges) interval=Math.max(interval,end-start+1);
    duration=Math.max(duration,...values.lengths,values.millennium?1000:0);
  }
  return interval || duration;
}

function statedPeriods(text:string) {
  if (!/重建|reconstruct/iu.test(text)) return [];
  return sentences(text).flatMap(clause=>{
    if (!/重建|reconstruct/iu.test(clause) || !/temperatures?|气温|温度/iu.test(clause)) return [];
    const result=reconstructionDates(seasonalText(clause));
    const season=requestedSummer(result);
    const values=periods(result);
    return values.ranges.length || values.lengths.length || values.millennium || (season && season!=="summer")
      ? [{...values,season}] : [];
  });
}

// A new number, date pair or explicit season in a displayed field must
// match a cited result for that same field. Duration alone cannot verify
// the start and end dates or turn a calibration into a reconstruction.
export function supportsReconstructionClaims(claim:string,evidence:string[]) {
  return statedPeriods(claim).every(stated=>evidence.some(text=>outputs(text,stated.season).some(given=>{
    if (!stated.ranges.every(({start,end})=>given.ranges.some(r=>r.start===start && r.end===end))) return false;
    const years=given.ranges.length ? given.ranges.map(r=>r.end-r.start+1) : given.lengths;
    if (stated.millennium && !(years.some(n=>n>=1000) || (!years.length && given.millennium))) return false;
    return stated.lengths.every(n=>years.includes(n));
  })));
}
