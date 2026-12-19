import test from 'node:test';
import assert from 'node:assert/strict';
import {matchArxivEntry,openCopyPdfs,numberedArticleFigures,springerOpeningFigure} from '../lib/alternate-figure-sources.ts';

const doi='10.1088/2058-9565/example';
const url='https://iopscience.iop.org/article/'+doi;
const html='<meta content="'+doi+'" name="citation_doi"><figure id="fig1"><img src="/figures/one.jpg"><figcaption>Figure 1. Apparatus</figcaption></figure>';
test('a numbered HTML figure keeps an exact source link even without confirmed reuse rights',()=>{
  assert.deepEqual(numberedArticleFigures(html,url,doi,'Author',false).links.map(x=>x.sourceUrl),[url+'#fig1']);
  assert.equal(numberedArticleFigures(html,url,doi,'Author',false).figures.length,0);
  assert.equal(numberedArticleFigures(html,url,doi,'Author',true).figures[0].label,'1');
  assert.equal(numberedArticleFigures(html,url,doi+'2','Author',true).links.length,0);
});
test('open copies retain the repository version and filter mismatched records and repeated files',()=>{
  const loc={pdf_url:'https://inspirehep.net/files/'+'a'.repeat(32),is_oa:true,version:'acceptedVersion'};
  const work={doi:'https://doi.org/'+doi,locations:[loc,loc,{...loc,pdf_url:'https://example.invalid/file.pdf'}]};
  const [copy,...extra]=openCopyPdfs(work,doi,'Author');
  assert.equal(copy.version,'accepted');assert.equal(copy.license,undefined);assert.equal(extra.length,0);
  assert.deepEqual(openCopyPdfs(work,doi+'2','Author'),[]);
});
test('arXiv discovery checks authors as well as titles',()=>{
  const entry='<entry><id>http://arxiv.org/abs/2510.11585v1</id><title>Test title</title><author><name>Alice Jones</name></author></entry>';
  assert.equal(matchArxivEntry(entry,'Test title','Alice Jones').id,'2510.11585v1');
  assert.equal(matchArxivEntry(entry,'Test title','Mary Jones'),null);
});
test('the Springer satellite must link back to this paper and figure',()=>{
  const id='10.1007/s10409-022-22302-x';
  const html='<a href="/article/'+id+'#Fig1">article</a><figure><img alt="Figure 1" src="//media.springernature.com/full/springer-static/image/art%3A'+encodeURIComponent(id)+'/MediaObjects/example_Fig1_HTML.jpg"></figure>';
  assert.ok(springerOpeningFigure(id,html,'Author',html));
  assert.equal(springerOpeningFigure(id,html.replace('#Fig1','#Fig2'),'Author',html),undefined);
  assert.equal(springerOpeningFigure(id,html,'Author','<section data-title="Abstract">'+html+'</section>').label,'GA');
});
