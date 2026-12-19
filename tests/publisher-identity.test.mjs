import test from "node:test";
import assert from "node:assert/strict";
import {fingerprintPublishedArticle,readPublisherFingerprint,verifyPublisherGroups} from "../lib/publisher-identity.ts";

const record={doi:"10.5555/first",kind:"journal-article",title:"Independent results on ice conductivity",
  authors:"A Researcher",registrant:"12",landingUrl:"https://journal.example.org/articles/First/"};
const passage="We measured a different set of coherent conductivity estimates at each site under controlled pressure. ";
function page(doi=record.doi,extra="",ending="These measurements support the reported result.") {
  const blocks=[record.title,record.authors,"Institute","Abstract: We studied conductivity.","Introduction",
    ...Array.from({length:11},(_,i)=>i+" "+passage.repeat(2)),ending,"References","1. A prior measurement published in the journal."];
  return '<meta name="citation_doi" content="'+doi+'"><section itemprop="articleBody">'+blocks.map(s=>"<p>"+s+"</p>").join("")+extra+"</section>";
}
test("only a self-identified full article, including byline, results and references, yields a publisher fingerprint", async()=>{
  const base=await fingerprintPublishedArticle(page(),record);
  assert.ok(base?.digest);
  assert.notEqual((await fingerprintPublishedArticle(page(record.doi,"","These measurements contradict the reported result."),record)).digest,base.digest);
  assert.notEqual((await fingerprintPublishedArticle(page().replace("We measured","Wemeasured"),record)).digest,base.digest);
  for(const html of [page("10.5555/other"),page(record.doi,"<table><tr><td>different results</td></tr></table>"),
    page().replace("References","Download"),page().replace("A Researcher","Editorial Office"),
    page().replace("articleBody","abstract"),page().replace('name="citation_doi"','name="reference_doi"')])
    assert.equal(await fingerprintPublishedArticle(html,record),null);
});
test("a 404, offsite redirect, path mismatch, wrong self DOI, or stalled publisher cannot be taken as proof", async()=>{
  for(const [location,status,html,calls] of [
    ["https://other.example.org/articles/First/",200,page(),1],[record.landingUrl.toLowerCase(),200,page(),1],
    [record.landingUrl,404,page(),2],[record.landingUrl,200,page("10.5555/other"),2],[record.landingUrl,302,page(),2]]) {
    let read=0;
    const fetcher=async(url,opts)=>{
      read++;assert.equal(opts.redirect,"manual");
      if(String(url).startsWith("https://doi.org/"))return new Response(null,{status:302,headers:{location}});
      return new Response(html,{status,headers:{"content-type":"text/html"}});
    };
    assert.equal(await readPublisherFingerprint(record,fetcher,AbortSignal.timeout(3000)),null);
    assert.equal(read,calls);
  }
  const db={prepare:()=>({bind:()=>({all:async()=>({results:[]})})})};
  const other={...record,doi:"10.5555/second",landingUrl:"https://journal.example.org/articles/Second/"};
  let count=0;
  const stalled=async()=>{count++;throw new DOMException("Timed out","TimeoutError");};
  await verifyPublisherGroups(db,"space",[record],stalled);
  assert.equal(count,0);
  await verifyPublisherGroups(db,"space",[record,{...other,title:"Entirely different title"}],stalled);
  assert.equal(count,0);
  const pending=[{...record},{...other}];
  await verifyPublisherGroups(db,"space",pending,stalled);
  assert.equal(count,2);
  assert.ok(pending.every(r=>r.checkedAt && !r.digest));
  await verifyPublisherGroups(db,"space",pending,stalled);
  assert.equal(count,2);
});
