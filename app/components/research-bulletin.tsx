import type {ReactNode} from 'react';
import {MathText} from './math-text';
import {BulletinReadingTools} from './bulletin-reading-tools';
import './research-bulletin.css';

export type BulletinPaper = {
  id:string; title:string; headline?:string; role?:string;
  authors?:string; team?:string; venue?:string; publishedAt?:string|null; source?:string;
  finding?:string; reason?:string; focus?:string; limit?:string;
  figure?:ReactNode; evidenceUrl?:string; abstractEvidence?:ReactNode;
};

export function ResearchBulletin({locale,papers,topic,deck,date,edition,field,compact=false,onRead,onEvidence}:{
  locale:'zh'|'en'; papers:BulletinPaper[]; topic?:string; deck?:string; date?:string; edition?:string;
  field?:{scope?:string; action:ReactNode}; compact?:boolean;
  onRead?:(id:string)=>void; onEvidence?:(id:string)=>void;
}) {
  const zh=locale==='zh';
  const SectionHeading=compact?'h2':'h3';
  const PaperHeading=topic?(compact?'h3':'h4'):SectionHeading;
  const sentences=new Intl.Segmenter(locale,{granularity:'sentence'});
  return <div className={compact?"pi-bulletin pi-bulletin-compact":"pi-bulletin"}>
    {!compact&&<header className="pi-bulletin-masthead">
      <h2>{zh?'Pi 研究快报':'Pi Research Briefing'}</h2>
      <div>{edition&&<span>{edition}</span>}{date&&<time dateTime={date}>{date}</time>}</div>
    </header>}
    {field&&<section className="pi-bulletin-field" aria-label={zh?'领域精选':'Field picks'}>
      {compact&&field.scope?<details className="pi-bulletin-scope">
        <summary>{zh?'领域精选':'Field picks'}</summary>
        <div className="pi-bulletin-scope-copy"><p><MathText inline>{field.scope}</MathText></p></div>
      </details>:<div>
        <SectionHeading>{zh?'领域精选':'Field picks'}</SectionHeading>
        {field.scope&&<p><MathText inline>{field.scope}</MathText></p>}
      </div>}
      {field.action}
    </section>}
    {papers.length>0&&<section className="pi-bulletin-feature" data-edition={topic?'topic':papers.length===1?'single':'independent'} data-layout={field?'field':undefined}
      aria-label={zh?'本期主推':'Featured papers'}>
      {topic&&<header className="pi-bulletin-lead">
        <SectionHeading><MathText inline>{topic}</MathText></SectionHeading>
        {deck&&<p><MathText inline>{deck}</MathText></p>}
      </header>}
      <div className="pi-bulletin-grid" data-count={papers.length}>
        {papers.map(paper=>{
          const finding=paper.finding?.trim();
          const reason=paper.reason?.trim()===finding?'':paper.reason?.trim()||'';
          const focus=paper.focus?.trim(),limit=paper.limit?.trim();
          const startWith=focus&&focus!==reason&&focus!==finding?focus:'';
          const checkNext=limit&&limit!==reason&&limit!==finding&&limit!==startWith?limit:'';
          const hasGuide=Boolean(startWith||checkNext);
          const preview=hasGuide&&reason.length>(zh?95:200)&&!/[\\$]|<[^>]*math/i.test(reason)
            ?sentences.segment(reason).containing(0)?.segment.trim()||reason:reason;
          const extraReason=reason.slice(preview.length).trim();
          const evidence=onRead&&onEvidence?<button className="pi-bulletin-evidence" type="button"
            aria-expanded={Boolean(paper.abstractEvidence)} onClick={()=>onEvidence(paper.id)}>{zh?'摘要依据':'Abstract evidence'}</button>:null;
          return <article className="pi-bulletin-paper" key={paper.id}>
          <div className="pi-bulletin-story">
            {paper.role&&<p className="pi-bulletin-role">{paper.role}</p>}
            <PaperHeading>{onRead?<button type="button" onClick={()=>onRead(paper.id)}><MathText inline>{paper.headline||paper.title}</MathText></button>:
              <MathText inline>{paper.headline||paper.title}</MathText>}</PaperHeading>
            {paper.headline&&<p className="pi-bulletin-original"><MathText>{paper.title}</MathText></p>}
            {paper.team&&<p className="pi-bulletin-team">{paper.team}</p>}
            {(paper.authors||paper.venue||paper.publishedAt)&&<p className="pi-bulletin-byline">
              {[paper.authors,paper.venue==='arXiv'&&zh?'arXiv 预印本':paper.venue].filter(Boolean).join(' · ')}
              {paper.publishedAt&&<>{(paper.authors||paper.venue)&&' · '}<time dateTime={paper.publishedAt}>{paper.publishedAt}</time></>}
            </p>}
          </div>
          {finding&&<div className="pi-bulletin-finding">
            <div className="pi-bulletin-finding-header">
              <p className="pi-bulletin-label">{zh?'论文要点':'Key finding'}</p>
              {evidence}
            </div>
            <p><MathText inline>{finding}</MathText></p>
            {paper.abstractEvidence}
          </div>}
          {paper.figure&&<div className="pi-bulletin-artwork">{paper.figure}</div>}
          <div className="pi-bulletin-copy">
            {preview&&<div className="pi-bulletin-reason">
              <p className="pi-bulletin-label">{zh?'为什么读':'Why read'}</p>
              <p><MathText inline>{preview}</MathText></p>
            </div>}
            {hasGuide&&<BulletinReadingTools label={zh?'阅读提示':'Reading notes'} guide={<>
              {startWith&&<p><strong>{zh?'先看哪里':'Start with'}</strong> <MathText inline>{startWith}</MathText></p>}
              {checkNext&&<p><strong>{zh?'仍需核对':'Check next'}</strong> <MathText inline>{checkNext}</MathText></p>}
              {extraReason&&<p><MathText inline>{extraReason}</MathText></p>}
            </>}/>}
            {!finding&&<>{evidence}{paper.abstractEvidence}</>}
            {!onRead&&(paper.source||paper.evidenceUrl)&&<footer className="pi-bulletin-actions">
              {paper.source&&<a className="pi-bulletin-read" href={paper.source} target="_blank" rel="noreferrer">{zh?'阅读论文':'Read paper'} ↗</a>}
              {paper.evidenceUrl&&<a href={paper.evidenceUrl} target="_blank" rel="noreferrer">{zh?'查看依据':'View evidence'} ↗</a>}
            </footer>}
          </div>
        </article>})}
      </div>
    </section>}
  </div>;
}
