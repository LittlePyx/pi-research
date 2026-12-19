import assert from "node:assert/strict";
import test from "node:test";
import {build} from "esbuild";
import {parseArxivAtom} from "../lib/discovery/arxiv.ts";
import {parseDataCiteArxivRecords} from "../lib/discovery/datacite.ts";
import {currentWithdrawal,repositoryNotice} from "../lib/discovery/publication-notice.ts";
import {repositoryDoi,partitionPreprintNotices} from "../lib/discovery/preprint-integrity.ts";
import {discoveryAdmission} from "../lib/discovery/admission.ts";
import {discoveryReceipts} from "../lib/discovery/receipts.ts";

const code=await build({entryPoints:["lib/monitor-publication-integrity.ts"],bundle:true,write:false,format:"esm",platform:"node"});
const {publicationHolds}=await import("data:text/javascript;base64,"+Buffer.from(code.outputFiles[0].text).toString("base64"));
const id="2504.09123",doi="10.48550/arxiv."+id,url="https://arxiv.org/abs/"+id,title="Exact bounds on approximation error";
const abstract="We prove an approximation error bound for a class of random matrices.".repeat(4);
const record={id:doi,attributes:{doi,url,titles:[{title}],descriptions:[{descriptionType:"Abstract",description:abstract}]}};
const version=(n,dateType)=>({date:"2026-03-10",dateInformation:"v"+n,dateType});
const withdrawn={...record,attributes:{...record.attributes,dates:[version(1,"Submitted"),version(2,"Withdrawn"),version(2,"Updated"),version(2,"Available")]}};
const own={title,canonicalId:"arxiv:"+id,url:url+"v1?private=ignored",doi:null,abstractText:abstract,source:"arxiv"};
const feed=comment=>"<feed><entry><id>"+url+"v2</id><title>"+title+"</title><summary>"+abstract+"</summary><arxiv:comment>"+comment+"</arxiv:comment></entry></feed>";

test("the old abstract stays out of discovery, recovery and the first-arrival queue",()=>{
  const comment="Withdrawn by the authors because the proof is incorrect.";
  assert.deepEqual(parseArxivAtom(feed(comment),true),[]);
  assert.deepEqual(parseDataCiteArxivRecords({data:[withdrawn]},true),[]);
  const [a]=parseArxivAtom(feed(comment),true,{includeNotices:true});
  const [d]=parseDataCiteArxivRecords({data:[withdrawn]},true,{includeNotices:true});
  const admits=discoveryAdmission("","approximation error bound",["random matrices approximation"]);
  assert.equal(admits(own),true);
  for(const x of [a,d]){
    assert.equal(x.preprintNotice,"withdrawal");
    assert.equal(!!x.abstract,true);
    assert.equal(admits({...own,preprintNotice:x.preprintNotice}),false);
  }
  assert.equal(parseArxivAtom(feed("A previous article was withdrawn."),true)[0].title,title);
  assert.equal(parseDataCiteArxivRecords({data:[record]},true)[0].title,title);
});

test("a new submission supersedes an older withdrawal but technical metadata edits do not",()=>{
  const w=version(3,"Withdrawn");
  assert.equal(currentWithdrawal([w,version(3,"Issued"),version(3,"Updated"),version(3,"Submitted")]),true);
  assert.equal(currentWithdrawal([version(4,"Submitted"),w]),false);
  assert.equal(currentWithdrawal([version(4,"Submitted"),w,version(5,"Withdrawn")]),true);
  assert.equal(currentWithdrawal([{date:"2025-03-01",dateType:"Withdrawn"},{date:"2025-03-02",dateType:"Submitted"}]),false);
  assert.equal(currentWithdrawal([{date:"2025-03-01",dateType:"Withdrawn"},{date:"2026-01-01",dateType:"Available"}]),true);
  for(const text of ["We retract a previous statement in a cited paper.","Our earlier article was withdrawn.","Withdrawal of an external field.","This paper studies withdrawn articles."]){
    assert.equal(repositoryNotice(text),undefined);
  }
  for(const text of ["This work has been withdrawn.","We hereby withdraw this work.","Note: This work is hereby withdrawn."]){
    assert.equal(repositoryNotice(text),"withdrawal");
    assert.deepEqual(parseArxivAtom(feed(text),true),[]);
  }
  assert.equal(repositoryNotice("This work examines the reasons for withdrawn research."),undefined);
  assert.equal(repositoryNotice("This work has been extended after an earlier note was withdrawn."),undefined);
  const comment={descriptionType:"Other",description:"This paper has been withdrawn by its author."};
  const row={...record,attributes:{...record.attributes,descriptions:[...record.attributes.descriptions,comment]}};
  assert.deepEqual(parseDataCiteArxivRecords({data:[row]},true),[]);
});

test("a notice from one feed blocks another copy before merging but cannot retract a journal by title",()=>{
  const notice={...own,preprintNotice:"withdrawal"};
  const same={...own,url:"",canonicalId:"doi:"+doi,doi,source:"openalex"};
  const journal={...own,doi:"10.9912/other",url:"https://doi.org/10.9912/other",version:{preprintUrl:url},canonicalId:"doi:10.9912/other",source:"crossref"};
  const {available,held}=partitionPreprintNotices([notice,same,journal]);
  assert.deepEqual(available,[journal]);
  assert.equal(held.length,2);
  assert.equal(held[1].preprintNotice,"withdrawal");
  assert.equal(same.preprintNotice,undefined);
  assert.equal(repositoryDoi(own),doi);
  assert.equal(repositoryDoi(journal),undefined);
  const receipt=discoveryReceipts([...held,journal],[journal],[journal]);
  assert.deepEqual(receipt.rows.map(r=>r[3]),["selected","publication_hold","publication_hold"]);
  assert.ok(!JSON.stringify(receipt).includes("private"));
});

test("the last check batches only public repository identifiers and maps replies by exact identity",async()=>{
  const history={...own,canonicalId:"history"};
  const other={...own,url:"https://arxiv.org/abs/math/0204111",canonicalId:"other"};
  let calls=0;
  const read=async(_db,href,source,signal)=>{
    calls++;const u=new URL(href);
    assert.equal(source,"datacite");
    assert.equal(u.origin,"https://api.datacite.org");
    assert(signal);
    assert.equal(u.searchParams.get("query"),'doi:"'+doi+'" OR doi:"10.48550/arxiv.math/0204111"');
    return Response.json({data:[withdrawn]});
  };
  const flags=await publicationHolds({},[own,history,other],read);
  assert.equal(calls,1);assert.equal(flags.size,2);
  assert.equal(flags.get(own.canonicalId).reason,"withdrawal");
  assert.equal(flags.get("history").source,"datacite");
  assert(!flags.has("other"));
  const mismatch={...withdrawn,attributes:{...withdrawn.attributes,url:"https://arxiv.org/abs/2504.00123"}};
  assert.equal((await publicationHolds({},[own],async()=>Response.json({data:[mismatch]}))).size,0);
  assert.equal((await publicationHolds({},[own],async()=>new Response(null,{status:503}))).size,0);
  assert.equal((await publicationHolds({},[{...own,preprintNotice:"withdrawal"}],async()=>new Response(null,{status:503}))).size,1);
});
