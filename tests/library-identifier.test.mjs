import assert from "node:assert/strict";
import test from "node:test";
import {libraryReference} from "../lib/library-reference.ts";
import {lookupRecord} from "../lib/library-lookup.ts";
import {crossrefRecord,preprintRecord} from "../lib/library-record.ts";
import {parseDataCiteArxivRecords} from "../lib/discovery/datacite.ts";
import {exportCitation} from "../lib/citation-export.ts";

const doi="10.5555/conference.2024.001";
const id="2305.12345";
const preprint={data:{id:"10.48550/arxiv."+id,attributes:{url:"https://arxiv.org/abs/"+id,publicationYear:2023,
  creators:[{givenName:"Ada",familyName:"Li",name:"Li, Ada"}],
  relatedIdentifiers:[{relatedIdentifierType:"DOI",relatedIdentifier:doi,relationType:"IsVersionOf"}],
  titles:[{title:"A bound for a sample"}]}}};
const work={message:{DOI:doi,type:"book-chapter",author:[{given:"Ada",family:"Li"}],title:["A bound for a sample"],
  "container-title":["Proceedings of the 2024 Symposium on Examples"],"published-print":{"date-parts":[[2024,3]]}}};

test("public IDs are parsed locally, with no incoming URL forwarded",async()=>{
 const plain=libraryReference(doi);
 for(const text of [doi,"DOI: "+doi.toUpperCase(),"https://doi.org/"+doi+"?q=discard#x","http://dx.doi.org/"+doi.replace("/","%2F")]){
   assert.deepEqual(libraryReference(text),{kind:"doi",id:doi,url:"https://doi.org/"+doi});
 }
 for(const text of [id,"arXiv:"+id,"https://arxiv.org/pdf/"+id+".pdf","https://export.arxiv.org/html/"+id+"/",
    "https://doi.org/10.48550/arXiv."+id]){
    assert.deepEqual(libraryReference(text),{kind:"arxiv",id,url:"https://arxiv.org/abs/"+id});
 }
 const version=libraryReference("https://arxiv.org/pdf/hep-th/9711200v2.pdf#page=5");
 assert.equal(version.id,"hep-th/9711200");assert.equal(version.version,"v2");
 for(const bad of ["","Research question","DOI: "+id,"https://arxiv.org/abs/"+doi,"https://doi.org/2305.12345",
    "https://arxiv.org/user/2305.12345","https://doi.org.example.org/"+doi,"https://doi.org:3000/"+doi,
    "https://alice@doi.org/"+doi,"arxiv:2313.10103","10.48550/arxiv.0000.00000","10.1234/.", "10.1234/a/../b",
    "doi:doi:"+doi,"https://www.example.com/arxiv.org/abs/"+id,"10.1234/work?note=me","A".repeat(513),null,{}]){
    assert.equal(libraryReference(bad),null,String(bad));
 }
 const calls=[];
 await lookupRecord(plain,async(provider,url)=>{calls.push([provider,url]);return work});
 assert.deepEqual(calls,[["Crossref","https://api.crossref.org/works/"+encodeURIComponent(doi)]]);
});

test("an incomplete date and no abstract are valid for a private citation but do not qualify a scan",()=>{
 const paper=crossrefRecord(libraryReference(doi),work);
 assert.equal(paper.publishedAt,"2024-03");assert.equal(paper.abstractText,"");
 const exported=exportCitation({...paper,...paper.version,id:"paper-a"},"bibtex");
 assert.match(exported,/^@inproceedings/);assert.match(exported,/year = \{2024\}/);
 assert.deepEqual(parseDataCiteArxivRecords({data:[preprint.data]}),[]);
 const manuscript=preprintRecord(libraryReference(id),"DataCite",preprint);
 assert.equal(manuscript.version.preprintPublishedAt,"2023");
 assert.equal(manuscript.version.journalPublishedAt,undefined);
 assert.equal(manuscript.version.journalDoi,doi);
 const ris=exportCitation({...manuscript,...manuscript.version,id:"paper-b",url:manuscript.version.journalUrl},"ris");
 assert.match(ris,/^TY {2}- MANSCPT/);assert.match(ris,/PY {2}- 2023/);
 assert.ok(ris.includes("UR  - https://arxiv.org/abs/"+id));
 assert.ok(!ris.includes("DO  - "+doi));assert.ok(ris.includes("Related publication DOI "+doi));
});

test("a different work, a notice, unsupported content or incomplete metadata cannot be silently substituted",async()=>{
 const check=change=>crossrefRecord(libraryReference(doi),{message:{...work.message,...change}});
 assert.throws(()=>check({DOI:"10.5555/other"}),/mismatch/);
 assert.throws(()=>check({"updated-by":[{type:"retraction"}]}),/notice/);
 assert.throws(()=>check({type:"dataset"}),/unsupported/);
 assert.throws(()=>check({type:"journal-article",title:"This must not be truncated to T"}),/incomplete/);
 assert.throws(()=>check({type:"journal-article",title:[]}),/incomplete/);
 await assert.rejects(lookupRecord(libraryReference(doi),async()=>null),/not_found/);
 const calls=[];
 await assert.rejects(lookupRecord(libraryReference(id),async provider=>{
   calls.push(provider);return {data:{...preprint.data,id:"10.48550/arxiv.2305.00001"}};
 }),/mismatch/);
 assert.deepEqual(calls,["DataCite"]);
 const result=await lookupRecord(libraryReference(id),async provider=>{
    if(provider==="DataCite")throw Error("transient");
    return "<feed><entry><id>https://arxiv.org/abs/2305.12345v2</id><title>Record</title><published>2023-05-03T01:00:00Z</published></entry></feed>";
 });
 assert.equal(result.provider,"arXiv");assert.equal(result.canonicalId,"arxiv:"+id);
});

test("a retained abstract cannot override the current repository notice, including via fallback",async()=>{
  const ref=libraryReference(id);
  const flagged={...preprint.data,attributes:{...preprint.data.attributes,
    descriptions:[{descriptionType:"Abstract",description:"We establish a result."},
      {descriptionType:"Other",description:"Withdrawn by the authors due to an error in the proof."}]}};
  const calls=[];
  await assert.rejects(lookupRecord(ref,async provider=>{
    calls.push(provider);return {data:flagged};
  }),/notice/);
  assert.deepEqual(calls,["DataCite"]);
  const empty={...flagged,attributes:{...flagged.attributes,descriptions:[],dates:[{dateType:"Withdrawn",date:"2026-03-01"}]}};
  assert.throws(()=>preprintRecord(ref,"DataCite",{data:empty}),/notice/);
  const xml="<feed><entry><id>https://arxiv.org/abs/"+id+"v2</id><title>Record</title><summary>Original result.</summary>"+
    "<arxiv:comment>This paper has been withdrawn by its authors.</arxiv:comment></entry></feed>";
  await assert.rejects(lookupRecord(ref,async provider=>provider==="arXiv"?xml:null),/notice/);
});

test("a structured abstract heading is not repeated or mistaken for the opening sentence",()=>{
  const paper=abstract=>crossrefRecord(libraryReference(doi),{message:{...work.message,abstract}});
  assert.equal(paper("<jats:title>Abstract</jats:title><jats:p>We prove an inequality.</jats:p>").abstractText,"We prove an inequality.");
  assert.equal(paper("Abstract algebra supplies the examples.").abstractText,"Abstract algebra supplies the examples.");
});

test('registry invitations in an abstract field leave the citation readable without inventing an abstract',()=>{
 const message={...work.message,abstract:'<jats:p>Call for contributions! We invite readers to submit a paper.</jats:p>'};
 const entry=crossrefRecord(libraryReference(doi),{message});
 assert.equal(entry.doi,doi);
 assert.equal(entry.title,message.title[0]);
 assert.equal(entry.abstractText,"");
});

test("an unclosed formula is retried by exact arXiv ID, never shown as a usable source",async()=>{
 const prefix="An estimate for a finite alphabet. ".repeat(15)+"With $N$ trials, $R";
 const body=structuredClone(preprint);
 body.data.attributes.descriptions=[{description:prefix,descriptionType:"Abstract"}];
 const ref=libraryReference(id);
 const title=preprint.data.attributes.titles[0].title;
 const xml="<feed><entry><id>https://arxiv.org/abs/"+id+"v3</id><title>"+title+"</title>"+
  "<author><name>Ada Li</name></author><arxiv:doi>"+doi+"</arxiv:doi>"+
  "<summary>"+prefix+"&lt;C$ is necessary.</summary></entry></feed>";
 const find=response=>lookupRecord(ref,async(provider,url)=>{
   if(provider==="DataCite")return body;
   assert.equal(provider,"arXiv");assert.equal(new URL(url).searchParams.get("id_list"),id);
   if(response instanceof Error)throw response;
   return response;
 });
 const exact=await find(xml);
 assert.equal(exact.provider,"arXiv");assert.equal(exact.abstractText,prefix+"<C$ is necessary.");
 assert.equal(exact.doi,doi);
 for(const failure of [null,new Error("timeout"),"<feed></feed>"]){
   const fallback=await find(failure);
   assert.equal(fallback.provider,"DataCite");
   assert.equal(fallback.abstractText,"");assert.equal(fallback.doi,doi);
 }
 await assert.rejects(find(xml.replace(id,"2305.01234")),/mismatch/);
 await assert.rejects(find(xml.replace(doi,"10.5555/other")),/mismatch/);
 await assert.rejects(find(xml.replace("</entry>","<arxiv:comment>This work has been withdrawn.</arxiv:comment></entry>")),/notice/);
 const journal=crossrefRecord(libraryReference(doi),{message:{...work.message,abstract:prefix}});
 assert.equal(journal.abstractText,"");
});
