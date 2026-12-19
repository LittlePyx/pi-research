import "../../workspace-theme.css";
import Image from 'next/image';
import {ResearchBulletin,type BulletinPaper} from '../../components/research-bulletin';

const batteryPaper='https://doi.org/10.1038/s41467-023-37476-y';
const batteryFigure='https://www.nature.com/articles/s41467-023-37476-y/figures/5';
const materials:BulletinPaper={
  id:'lithium-dendrites',
  title:'Effect of pulse-current-based protocols on the lithium dendrite formation and evolution in all-solid-state batteries',
  headline:'固态电池里的锂枝晶，沿着什么路径生长？',
  role:'材料实验',
  authors:'V. Reisecker 等',
  team:'格拉茨工业大学、挪威科技大学、MIT 等机构合作',
  venue:'Nature Communications',
  publishedAt:'2023-04-27',
  source:batteryPaper,
  evidenceUrl:batteryFigure,
  finding:'作者用原位显微与 X 射线追踪锂枝晶，并用实验与力学分析研究脉冲电流如何影响枝晶生长。',
  reason:'如果你在设计固态电解质的失效实验，这篇论文给出可对照的原位观测和裂纹尖端解释。',
  focus:'先看图 5，找到显微图中枝晶的位置，再对照同一区域的 X 射线测量。',
  limit:'把结论放回论文采用的电解质、缺陷几何和电流条件中核对。',
  figure:<figure className="pi-bulletin-figure">
    <a href={batteryFigure} target="_blank" rel="noreferrer" aria-label="查看固态电池原论文图 5">
      <Image unoptimized src="/brief-demo/battery-figure-5.png" width={990} height={492}
        alt="原位光学显微图与 X 射线测量对照，标出枝晶及其周围的测量区域" />
    </a>
    <figcaption>Reisecker 等，<a href={batteryFigure}>原论文图 5</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> · 原图</figcaption>
  </figure>,
};

const systems:BulletinPaper={
  id:'flashattention',
  title:'FlashAttention: Fast and Memory-Efficient Exact Attention with IO-Awareness',
  headline:'注意力计算怎样少搬运数据？',
  role:'计算机系统',
  authors:'Tri Dao、Daniel Y. Fu 等',
  venue:'NeurIPS',
  publishedAt:'2022',
  source:'https://proceedings.neurips.cc/paper/2022/hash/67d57c32e20fd0a7a302cb81d36e40d5-Abstract.html',
  evidenceUrl:'https://arxiv.org/pdf/2205.14135',
  finding:'FlashAttention 通过分块减少 GPU 高带宽内存与片上存储之间的读写，同时计算精确注意力。',
  reason:'如果你在优化长序列模型，可以用这篇论文判断内存读写为何会成为性能瓶颈。',
  focus:'看第三节的分块与 I/O 分析，再看第四节的硬件、序列长度和基线。',
};

export default async function BulletinDemo({searchParams}:{searchParams:Promise<{view?:string}>}) {
  const paired=(await searchParams).view==='paired';
  return <main className="pi-bulletin-preview">
    <nav aria-label="研究快报样刊">
      <a href="/demo#today?space=demo-mathematics">理论专题</a>
      <a href="/demo/brief" aria-current={paired?undefined:'page'}>工程单篇</a>
      <a href="/demo/brief?view=paired" aria-current={paired?'page':undefined}>并列主推</a>
      <a href="/demo?preview=field#today?space=demo-mathematics">未设研究问题</a>
    </nav>
    <ResearchBulletin locale="zh" edition="演示样刊" papers={paired?[materials,systems]:[materials]}/>
  </main>;
}
