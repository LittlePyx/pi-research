import type {PaperFigure,PaperFigureResult} from './paper-figure.ts';

type RecordEntry = {doi:string|null;arxiv:string|null;version:'published'|'preprint';license:'by/4.0'|'cc0/1.0';
  credit:string;source:string;stem:string;figures:[string,number,string,string][]};

// Crops checked against the original PDF page and the reuse terms for that version.
const records:RecordEntry[] = [
  {
    doi: "10.3390/sym18061063",
    arxiv: null,
    version: "published",
    license: "by/4.0",
    credit: "Naya Nagy · 10.3390/sym18061063",
    source: "https://www.mdpi.com/2073-8994/18/6/1063/pdf",
    stem: "10-3390-sym18061063",
    figures: [
      ["1", 4, "单量子比特的计算基与 Hadamard 基。", "The panels show the most common orthogonal bases used to describe the state of one qubit."],
      ["2", 5, "单量子比特的三元测量。", "The figure shows the vectors of the Trine positive operator-valued measurement of a qubit."],
    ],
  },
  {
    doi: "10.3390/cryst16110736",
    arxiv: null,
    version: "published",
    license: "by/4.0",
    credit: "Ghadah M. Al-Senani, Salhah D. Al-Qahtani, Farah B. Al-Khatib, Juri A. Alharbi, Nouf M. Alqahtani, Rawan F. Alweal, Sara R. Almunif, Mashael A. Alqahtani · 10.3390/cryst16110736",
    source: "https://www.mdpi.com/2073-4352/16/11/736/pdf",
    stem: "10-3390-cryst16110736",
    figures: [
      ["1", 6, "原始 GeC 量子点及羧基功能化衍生物的结构。", "Optimized structures of the pristine GeC-QD and its COOH-functionalized derivatives, showing COOH incorporation at the edge site (e-COOH) and surface site (s-COOH): (a) pristine GeC-QD, (b) GeC-e-COOH, and (c) GeC-s-COOH."],
      ["2", 8, "GeC 量子点体系的前线分子轨道和投影态密度。", "Frontier molecular orbital distributions and PDOS of the finite GeC-QD systems: (a) pristine GeC-QD, (b) GeC-e-COOH, and (c) GeC-s-COOH, together with the corresponding PDOS profiles for (d) GeC-QD, (e) GeC-e-COOH, and (f) GeC-s-COOH."],
    ],
  },
  {
    doi: null,
    arxiv: "2607.10704",
    version: "preprint",
    license: "by/4.0",
    credit: "Churilov, Maxim V. · arXiv:2607.10704",
    source: "https://arxiv.org/pdf/2607.10704",
    stem: "2607-10704",
    figures: [
      ["1", 4, "以散射响应检验无源量子存储接口。", "Operational qualification of the passive interface."],
      ["2", 6, "四种无源对称设计的反射幅度。", "Reflection magnitude for four passive symmetric candidates."],
    ],
  },
  {
    doi: "10.21203/rs.3.rs-11417600/v1",
    arxiv: null,
    version: "preprint",
    license: "by/4.0",
    credit: "Ved Prakash Chaudhary, Kanchan Kumar Singh, Rahul Chaudhary · Research Square · 10.21203/rs.3.rs-11417600/v1",
    source: "https://www.researchsquare.com/article/rs-11417600/v1.pdf",
    stem: "10-21203-rs-3-rs-11417600-v1",
    figures: [
      ["1", 7, "旱直播与机械化播种方式示意图。", "Seeding and planting methods."],
      ["2", 8, "数据集与分析流程。", "Dataset and analysis workflow."],
    ],
  },
  {
    doi: "10.1103/physrevapplied.19.034011",
    arxiv: "2207.14092",
    version: "preprint",
    license: "cc0/1.0",
    credit: "Matanin, A. R., Gerasimov, K. I., Moiseev, E. S., Smirnov, N. S., Ivanov, A. I., Malevannaya, E. I., Polozov, V. I., Zikiy, E. V. · arXiv:2207.14092",
    source: "https://arxiv.org/pdf/2207.14092",
    stem: "10-1103-physrevapplied-19-034011",
    figures: [
      ["1", 2, "超导量子存储器的器件照片与结构。", "(a) Image of the fabricated quantum memory device."],
      ["2", 4, "第一与第二个存储单元的测量信号。", "(a) The signals from the ﬁrst (red solid line) and second (green solid line) memory cells at high power with large average photon number."],
    ],
  },
  {
    doi: "10.3390/eng7090464",
    arxiv: null,
    version: "published",
    license: "by/4.0",
    credit: "Ananda Maiti · 10.3390/eng7090464",
    source: "https://www.mdpi.com/2673-4117/7/9/464/pdf",
    stem: "10-3390-eng7090464",
    figures: [
      ["1", 6, "实时音频分类的滑动时间窗口。", "A time sliding window-based classification for real-time audio classification."],
      ["2", 7, "双处理器设计。", "The dual-processor design."],
    ],
  },
  {
    doi: "10.1103/physrevapplied.20.044030",
    arxiv: "2211.03597",
    version: "preprint",
    license: "by/4.0",
    credit: "Goncharov, Roman, Kiselev, Alexei D., Kiselev, Fedor, Moiseev, Eugene S., Samsonov, Eduard, Moiseev, Sergei A., Egorov, Vladimir · arXiv:2211.03597",
    source: "https://arxiv.org/pdf/2211.03597",
    stem: "10-1103-physrevapplied-20-044030",
    figures: [
      ["1", 3, "子载波量子中继基本链路的光路。", "Optical schematic of the subcarrier wave quantum repeater elementary link."],
      ["2", 5, "分束器输出端不同猫态的概率。", "Probabilities P (−) ± and P (c) ∓ associated with the cat states |Φ±(γbs)⟩at an output port of the beam splitter computed from Eqs."],
    ],
  },
  {
    doi: "10.1140/epjqt/s40507-026-00596-7",
    arxiv: null,
    version: "published",
    license: "by/4.0",
    credit: "Kristóf Tóth, Michael Brang, Fabian Hennig, Malte S. Ubben, Joaquin Veith, Annamária Komáromi, Abdullah Kurudirek, Philipp Bitzenbauer · 10.1140/epjqt/s40507-026-00596-7",
    source: "https://link.springer.com/content/pdf/10.1140/epjqt/s40507-026-00596-7.pdf",
    stem: "10-1140-epjqt-s40507-026-00596-7",
    figures: [
      ["1", 12, "用双折射方解石晶体演示光的偏振。", "The photographs illustrate a macroscopic experiment using a birefringent calcite crystal, performed by students themselves"],
    ],
  },
  {
    doi: "10.1088/2058-9565/aebdc3",
    arxiv: "2503.12424",
    version: "preprint",
    license: "by/4.0",
    credit: "Junkai Zeng, Lin Chen, Xiu-Hao Deng · arXiv:2503.12424",
    source: "https://arxiv.org/pdf/2503.12424",
    stem: "10-1088-2058-9565-aebdc3",
    figures: [
      ["1", 3, "耦合量子比特系统示意图。", "Schematic of the coupled qubit system."],
      ["2", 4, "π 门幺正演化的几何表示。", "Geometric representation of the unitary evolution for a π-gate."],
    ],
  },
  {
    doi: null,
    arxiv: "2607.16276",
    version: "preprint",
    license: "by/4.0",
    credit: "Ganguly, Santanu · arXiv:2607.16276v1",
    source: "https://arxiv.org/pdf/2607.16276v1",
    stem: "2607-16276",
    figures: [
      ["1", 4, "自适应纯化实验使用的线性中继链。", "(Colour online) Linear repeater-chain topologies used in the stationary adaptive-purification experiments."],
      ["2", 5, "事件层模拟的工作流程。", "(Colour online) Event layer simulation workflow."],
    ],
  },
  {
    doi: "10.3390/polym18222918",
    arxiv: null,
    version: "published",
    license: "by/4.0",
    credit: "Roxana Gabriela Ghita, Bogdan Stefanita Calin, Antoniu Moldovan, Eugenia Tanasa, Roxana Cristina Popescu, Irina Alexandra Paun · 10.3390/polym18222918",
    source: "https://www.mdpi.com/2073-4360/18/22/2918/pdf",
    stem: "10-3390-polym18222918",
    figures: [
      ["1", 4, "制备含磁性纳米颗粒的 IP-Visio 光刻胶。", "Preparation of IP-Visio + MNPs formulation by probe ultrasonication of iron oxide MNPs added to pristine IP-Visio."],
      ["2", 5, "微柱阵列的设计几何形状。", "CAD geometry used to compare IP-Visio and IP-Visio + MNPs micropillars."],
    ],
  },
  {
    doi: "10.21203/rs.3.rs-11783071/v1",
    arxiv: null,
    version: "preprint",
    license: "by/4.0",
    credit: "S.U. Dadabaev, R. D. Aloev · Research Square · 10.21203/rs.3.rs-11783071/v1",
    source: "https://www.researchsquare.com/article/rs-11783071/v1.pdf",
    stem: "10-21203-rs-3-rs-11783071-v1",
    figures: [
      ["1", 31, "不同条件下的自由液面高度。", "Free-surface elevation."],
      ["2", 32, "晃荡力与总速度变化。", "Sloshing force and total velocity change."],
    ],
  },
  {
    doi: null,
    arxiv: "2603.24778",
    version: "preprint",
    license: "by/4.0",
    credit: "Reichert, Maximilian, Sanz, Mikel, Fabre, Nicolas · arXiv:2603.24778v2",
    source: "https://arxiv.org/pdf/2603.24778v2",
    stem: "2603-24778",
    figures: [
      ["1", 3, "多模量子态的模式参数估计流程。", "(Top) General mode parameter estimation protocol."],
      ["2", 9, "实现模式参数估计的量子电路。", "Quantum circuit representing the optimal mode parameter estimation protocol."],
    ],
  },
  {
    doi: "10.1145/3839338.3857253",
    arxiv: "2605.04047",
    version: "preprint",
    license: "by/4.0",
    credit: "Priyam Srivastava, Akshat R. Sabavat, Siddharth Jain, Alan Scheller-Wolf, Sridhar Tayur, David Tipper, Prashant Krishnamurthy, Amy Babay · arXiv:2605.04047v2",
    source: "https://arxiv.org/pdf/2605.04047v2",
    stem: "10-1145-3839338-3857253",
    figures: [
      ["1", 4, "量子中继链中链路控制与纠缠交换的两层结构。", "Two-layer architecture for an 𝑛= 4 chain."],
      ["2", 8, "链路层密钥速率与相干时间的关系。", "Link-layer secret-key-rate utility 𝑢skr (bits/s) of the trained WN2M2 link controllers versus the coherence-to- cycle ratio 𝑇int 𝑐/𝜏, for 𝐿= 5 and 𝐿= 10 km."],
    ],
  },
];
export function archivedPdfFigures(doi:string|null,arxiv:string):PaperFigureResult|null {
  const id=arxiv.replace(/v\d+$/,'');
  const record=records.find(item=>(doi&&item.doi===doi||id&&item.arxiv===id)&&
    (!/v\d+$/.test(arxiv)||item.source.endsWith('/'+arxiv)));
  if(!record)return null;
  const [figure,...moreFigures]=record.figures.map(([label,page,caption,captionEn]):PaperFigure=>({
    label,caption,captionEn,url:'/brief-demo/'+record.stem+'-fig-'+label+'.webp',
    sourceUrl:record.source+'#page='+page,license:record.license,version:record.version,credit:record.credit,method:'pdf_crop'
  }));
  return {status:'available',figure,moreFigures,sourceUrl:record.source};
}
