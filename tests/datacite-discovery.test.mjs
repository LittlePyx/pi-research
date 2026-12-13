import assert from "node:assert/strict";
import test from "node:test";

import { buildDataCiteArxivQuery, parseDataCiteArxivRecords } from "../lib/discovery/datacite.ts";

test("DataCite uses structured names and never promotes comments, methods or other descriptions to abstracts",()=>{
  const parse = descriptions => parseDataCiteArxivRecords({data:[{id:"10.48550/arxiv.2509.12345",attributes:{
    titles:[{title:"Structured metadata"}],creators:[{name:"Curie, Marie",familyName:"Curie",givenName:"Marie"},{name:"Noether, Emmy"}],descriptions}}]});
  const note = {descriptionType:"Other",description:"Comments: proceedings, revised pagination and acknowledgements."};
  assert.deepEqual(parse([note]),[]);
  assert.deepEqual(parse([note,{descriptionType:"Abstract",description:"Results."}])[0].authors,["Marie Curie","Emmy Noether"]);
});

test("DataCite preserves incomplete dates and rejects impossible dates",()=>{
  const parse=published=>parseDataCiteArxivRecords({data:[{id:"10.48550/arxiv.2509.12345",attributes:{
    titles:[{title:"Structured metadata"}],creators:[{name:"Curie, Marie"}],published,
    descriptions:[{descriptionType:"Abstract",description:"Results."}]}}]})[0].publishedAt;
  assert.equal(parse(2026),"2026");
  assert.equal(parse("2026-02"),"2026-02");
  assert.equal(parse("2026-02-29"),null);
  assert.equal(parse("2026-01-01T00:00:00Z"),"2026-01-01");
});

test("DataCite arXiv fallback builds a bounded fielded year-window query", () => {
  const query = buildDataCiteArxivQuery(
    "information theory research using modern coding methods",
    new Date("2025-01-01T00:00:00.000Z"),
    new Date("2026-09-01T00:00:00.000Z"),
  );

  assert.match(query, /titles\.title:\(\("information" AND "theory"\) OR \("coding" AND "methods"\)\)/);
  assert.match(query, /descriptions\.description:/);
  assert.match(query, /publicationYear:\[2025 TO 2026\]/);
  assert.doesNotMatch(query, /"research"|"using"|"modern"/);
});

test("recent DataCite topics combine source fields and restrict registrations before pagination", () => {
  const query = buildDataCiteArxivQuery("TESS transiting planet mass RV",new Date("2026-11-25Z"),new Date("2026-12-08Z"));
  assert.match(query,/created:\[2026-11-25 TO 2026-12-08T23:59:59Z\]/);
  assert.match(query,/titles\.title:"tess" OR descriptions\.description:"tess"/);
  assert.match(query,/descriptions\.description:"rv"/);
});

test("DataCite arXiv fallback keeps abstract evidence and stable arXiv identity", () => {
  const records = parseDataCiteArxivRecords({
    data: [
      {
        id: "10.48550/arxiv.2608.12345v2",
        attributes: {
          doi: "10.48550/arXiv.2608.12345v2",
          url: "https://arxiv.org/abs/2608.12345v2",
          titles: [{ title: "A &amp; B <em>Information</em> Result" }],
          creators: [{ givenName: "Ada", familyName: "Lovelace" }],
          descriptions: [{ descriptionType: "Abstract", description: "A structured abstract with usable evidence." }],
          dates: [{ dateType: "Submitted", date: "2026-08-20T08:30:00Z" }],
          updated: "2026-08-21T09:00:00Z",
          subjects: [{ subjectScheme: "arXiv", subject: "Information Theory (cs.IT)" }],
          relatedIdentifiers: [{ relationType: "IsVersionOf", relatedIdentifierType: "DOI", relatedIdentifier: "10.1000/PUBLISHED.1" }],
          citationCount: 7,
        },
      },
      {
        id: "10.48550/arxiv.2608.00000",
        attributes: { titles: [{ title: "Metadata only" }], descriptions: [] },
      },
    ],
  });

  assert.equal(records.length, 1);
  assert.deepEqual(records[0], {
    arxivId: "2608.12345",
    dataCiteDoi: "10.48550/arxiv.2608.12345v2",
    publishedDoi: "10.1000/published.1",
    title: "A &amp; B Information Result",
    abstract: "A structured abstract with usable evidence.",
    authors: ["Ada Lovelace"],
    publishedAt: "2026-08-20",
    updatedAt: "2026-08-21",
    url: "https://arxiv.org/abs/2608.12345v2",
    primaryCategory: "cs.IT",
    citationCount: 7,
  });
});


test("a registered arXiv object can identify one related journal DOI, never an associated dataset or an ambiguous link", () => {
  const doi="10.48550/arxiv.2601.12345";
  const link=(doi,type="IsIdenticalTo")=>({relationType:type,relatedIdentifierType:"DOI",relatedIdentifier:doi});
  const record=(overrides={})=>({data:[{id:doi,attributes:{doi,url:"https://arxiv.org/abs/2601.12345",
    titles:[{title:"A measured result"}],descriptions:[{descriptionType:"Abstract",description:"A result."}],
    relatedIdentifiers:[link("10.1234/paper")], ...overrides}}]});
  assert.equal(parseDataCiteArxivRecords(record())[0].publishedDoi,"10.1234/paper");
  assert.equal(parseDataCiteArxivRecords(record({relatedIdentifiers:[link("10.1234/paper"),link("10.1234/other","IsVersionOf")]}))[0].publishedDoi,null);
  assert.equal(parseDataCiteArxivRecords(record({relatedIdentifiers:[link("10.1234/paper","IsSupplementTo")]}))[0].publishedDoi,null);
  for(const changed of [{doi:"10.1234/other"},{url:"https://other.test/arxiv.org/abs/2601.12345"},
    {url:"https://arxiv.org/abs/2601.99999"},{types:{resourceTypeGeneral:"Dataset"}}])
    assert.deepEqual(parseDataCiteArxivRecords(record(changed)),[]);
});
