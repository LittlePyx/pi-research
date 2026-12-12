import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
const compiled = await build({ entryPoints:[fileURLToPath(new URL('../lib/abstract-recovery.ts',import.meta.url))], bundle:true, write:false, platform:'node', format:'esm' });
const { lookupAbstract, matchesAbstractIdentity } = await import(`data:text/javascript;base64,${Buffer.from(compiled.outputFiles[0].text).toString('base64')}`);
const paper = { doi: '10.1234/paper', title: 'A precise research question', authors: 'Ada Lovelace, Test Author', url: '' };
test('abstract identities reject conflicting DOI and same title with a different author', () => {
  assert.equal(matchesAbstractIdentity(paper, { doi: '10.1234/wrong', title: paper.title, authors: ['Ada Lovelace'] }), false);
  assert.equal(matchesAbstractIdentity(paper, { title: paper.title, authors: ['Other Person'] }), false);
  assert.equal(matchesAbstractIdentity(paper, { title: paper.title, authors: ['Ada Lovelace'] }), true);
});
test('author evidence is a person, never a substring or the boundary between two authors', () => {
  const work = {...paper, authors: 'Ada Lovelace, Grace Hopper, Alan Turing'};
  const match = (...authors) => matchesAbstractIdentity(work, { title: paper.title, authors });
  assert.equal(match('Lovelace, Ada'), true);
  assert.equal(match('Grace Hopper'), true);
  assert.equal(match('Lovelace Grace'), false);
  assert.equal(match('Ada Love'), false);
  assert.equal(match('Hopper'), false);
  assert.equal(match('Alan Turing', 'Unrelated Writer'), false, 'one overlapping author does not resolve a multi-author conflict');
  assert.equal(match('Hopper, Grace', 'Turing, Alan'), true);
});
test('a unique matching preprint supplies an abstract with its own version URL, ambiguous results do not', async () => {
  const abstract = 'A preprint with sufficient abstract metadata for a test. '.repeat(9);
  const entry = id => ({id:'10.48550/arxiv.'+id, attributes:{titles:[{title:paper.title}],
    creators:[{name:'Lovelace, Ada',givenName:'Ada',familyName:'Lovelace'},{name:'Author, Test'}],
    descriptions:[{description:abstract,descriptionType:'Abstract'}]}});
  const find = arr => lookupAbstract(paper, async (_,source) => source==='datacite'
    ? Response.json({data:arr}) : new Response('',{status:404}), true);
  const first = entry('2504.01010'), second = entry('2504.01011');
  const single = await find([first]);
  assert.equal(single.hit?.abstractText, abstract.trim());
  assert.equal(single.hit?.preprintUrl, 'https://arxiv.org/abs/2504.01010');
  const both = await find([first,second]);
  assert.equal(both.hit,null);
  assert.equal(both.diagnostics[0].outcome,'ambiguous');
  const conflict = await lookupAbstract({...paper,url:'https://arxiv.org/abs/2504.01011'},async (_,source)=>
    source==='datacite'?Response.json({data:[first]}):new Response('',{status:404}),true);
  assert.equal(conflict.hit,null);
});
test('lookup skips wrong DOI and finds exact title and author in a preprint', async () => {
  const abstract = 'A verifiable abstract from an isolated fixture, not a scientific finding. '.repeat(4);
  const result = await lookupAbstract(paper, async (_url, source) => {
    if (source === 'crossref') return Response.json({ message: { DOI: '10.1234/wrong', abstract } });
    if (source === 'openalex') return Response.json({ doi: '10.1234/wrong' });
    if (source === 'datacite') return Response.json({ data: [] });
    return new Response(`<feed><entry><id>http://arxiv.org/abs/2506.18613</id><title>${paper.title}</title><summary>${abstract}</summary><author><name>Ada Lovelace</name></author></entry></feed>`);
  });
  assert.equal(result.hit.abstractText, abstract.trim());
  assert.equal(result.hit.sourceUrl, 'https://arxiv.org/abs/2506.18613');
  assert.equal(result.failed, false);
});
test('unavailable sources differ from completed searches with no matching abstract', async () => {
  const missing = await lookupAbstract(paper, async () => new Response('', { status: 404 }));
  const failed = await lookupAbstract(paper, async () => new Response('', { status: 503 }));
  assert.equal(missing.hit, null); assert.equal(missing.failed, false);
  assert.equal(failed.hit, null); assert.equal(failed.failed, true);
});
test('a fuller abstract under another DOI stays separate from the original record', async () => {
  const result = await lookupAbstract(paper, async (url, source) => {
    if (source === 'crossref' && new URL(url).pathname === '/works') return Response.json({ message: { items: [{ DOI:'10.1234/other-version', title:[paper.title], author:[{given:'Ada',family:'Lovelace'},{given:'Test',family:'Author'}], abstract:'Separate version abstract for an isolated test. '.repeat(12) }] } });
    return new Response('',{status:404});
  });
  assert.equal(result.hit, null, 'a DOI mismatch cannot become primary evidence');
  assert.equal(result.related.doi, '10.1234/other-version');
  assert.ok(result.related.abstractText.length >= 400);
});

test('a limited provider does not prevent an exact abstract from another provider', async () => {
  const result = await lookupAbstract(paper, async (_url, source) => {
    if (source === 'crossref') return new Response('', { status: 429 });
    if (source === 'openalex') return new Response('', { status: 404 });
    if (source === 'datacite') return Response.json({ data: [] });
    return new Response(`<feed><entry><id>http://arxiv.org/abs/2506.18613</id><title>${paper.title}</title><summary>${'Verified test abstract. '.repeat(30)}</summary><author><name>Ada Lovelace</name></author></entry></feed>`);
  });
  assert.ok(result.hit);
  assert.equal(result.diagnostics[0].outcome, 'rate_limited');
  assert.equal(result.diagnostics.at(-1).outcome, 'found');
});

test('finding another version does not stop the exact work search', async () => {
  const result = await lookupAbstract(paper, async (url, source) => {
    if (source === 'crossref' && new URL(url).pathname === '/works') return Response.json({ message: { items: [{ DOI:'10.1234/other-version', title:[paper.title], author:[{given:'Ada',family:'Lovelace'},{given:'Test',family:'Author'}], abstract:'Other version. '.repeat(40) }] } });
    if (source === 'arxiv') return new Response(`<feed><entry><id>http://arxiv.org/abs/2506.18613</id><title>${paper.title}</title><summary>${'Exact work. '.repeat(45)}</summary><author><name>Ada Lovelace</name></author></entry></feed>`);
    return new Response('', { status:404 });
  });
  assert.ok(result.related);
  assert.ok(result.hit, 'continue to the exact preprint instead of waiting 24 hours');
});
test('an indexed no-abstract description cannot be accepted as source evidence',async()=>{
 const result=await lookupAbstract(paper,async(url,source)=>source==='crossref'&&new URL(url).pathname!=='/works'?Response.json({message:{DOI:paper.doi,abstract:'A stored description. '.repeat(30)+'The abstract is missing.'}}):new Response('',{status:404}));
 assert.equal(result.hit,null);assert.equal(result.diagnostics[0].outcome,'placeholder');
});
