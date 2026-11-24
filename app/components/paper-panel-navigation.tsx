'use client';
import type {PaperPanel} from '../../lib/workspace-navigation';
export function PaperPanelNavigation({value,locale,onChange}:{value:PaperPanel;locale:'zh'|'en';onChange:(value:PaperPanel)=>void}){
 return <nav className="pi-paper-panel-navigation" aria-label={locale==='zh'?'论文内容':'Paper content'}>{([['reading','阅读','Reading'],['notes','笔记','Notes'],['record','依据','Evidence']] as const).map(([id,zh,en])=><button key={id} type="button" title={id==='record'?(locale==='zh'?'推荐理由、原文出处和书目信息':'Recommendation, source evidence and bibliographic details'):undefined} aria-pressed={value===id} onClick={()=>onChange(id)}>{locale==='zh'?zh:en}</button>)}</nav>;
}
