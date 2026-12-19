import test from 'node:test';
import assert from 'node:assert/strict';
import { readingGap } from '../lib/reading-gap.ts';

const paper=(fields)=>({verificationStatus:'degraded',verificationJson:JSON.stringify(fields)});
test('an incomplete review explains what to check without exposing scope, raw reports or unverified claims',()=>{
 const privateText='untrusted or private original text';
 const row=paper({reason:privateText,scopeEvidence:{passed:false,failures:[privateText,"Missing evidence for a reconstruction spanning 1000 years"]}});
 const gap=readingGap(row);
 assert.match(gap.zh,/重建的起止年份/);
 assert.match(gap.en,/calibration period/);
 assert.ok(!JSON.stringify(gap).includes(privateText));
 const fallback=readingGap(paper({scopeEvidence:{passed:false,failures:[privateText]}}));
 assert.match(fallback.zh,/研究条件/);
 assert.ok(!JSON.stringify(fallback).includes(privateText));
 assert.equal(readingGap({...row,verificationStatus:'verified'}),undefined);
 assert.equal(readingGap({...row,verificationStatus:'revised'}),undefined);
 assert.equal(readingGap({...row,verificationJson:'{' }),undefined);
 assert.equal(readingGap(paper({scopeEvidence:{passed:true}})),undefined);
});
test('a publication notice and an article with a withdrawal flag have different descriptions',()=>{
 const notice=readingGap(paper({publicationHold:{reason:'notice'}}));
 const article=readingGap(paper({publicationHold:{reason:'retraction'}}));
 assert.match(notice.zh,/通知标记/);assert.match(notice.en,/notice/);
 assert.match(article.zh,/来源标注/);assert.match(article.en,/source flags/);
 assert.equal(readingGap(paper({publicationHold:{reason:'unknown'}})),undefined);
});
