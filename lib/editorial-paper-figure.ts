import { quantumEditorial } from "./quantum-experiment-preview.mjs";
import { figureArxivId, type PaperFigure, type PaperFigureResult } from "./paper-figure.ts";

const chipHomFullText = "https://www.researching.cn/ArticlePdf/m00072/2026/14/12/5262.pdf";
const metropolitanFibrePreprint = "https://arxiv.org/html/2611.24411v1";
const metropolitanFibreId = "2611.24411";

export function figureDoi(doi?:string|null,sourceUrl?:string){
  return (doi?.trim()||sourceUrl?.match(/^https:\/\/doi\.org\/(10\.\d+\/[^?#]+)/i)?.[1])?.toLowerCase()||null;
}

function preprintIdentity(doi:string|null,sourceUrl?:string){
  return !doi||doi.startsWith("10.48550/arxiv.") ? figureArxivId(doi?"":sourceUrl||"",doi).replace(/v\d+$/,""):"";
}

export function isMetropolitanFibrePaper(doi?:string|null,sourceUrl?:string){
  return preprintIdentity(figureDoi(doi,sourceUrl),sourceUrl)===metropolitanFibreId;
}

export function verifiedPreprintFigures(doi:string|null):PaperFigureResult|null {
  if(doi!=="10.1103/physrevlett.130.090803")return null;
  // The Oxford lab lists this DOI and the matching arXiv paper together.
  // Link the author's original hosted SVGs. This version has no CC license for PDF crops.
  const preprint="https://arxiv.org/html/2210.11447v2";
  const [figure,...moreFigures]=[
    {files:[0,1],caption:"混合种类离子阱装置和激光几何，以及锶、钙离子承担网络和存储任务的能级结构。",captionEn:"Mixed-species ion trap, laser geometry, and the strontium and calcium levels used for networking and memory."},
    {files:[2],caption:"锶离子到钙离子的 iSWAP 电路和过程层析结果。",captionEn:"Strontium-to-calcium iSWAP circuit and process tomography."},
    {files:[3,4],caption:"存储实验序列和离子—光子纠缠保真度随存储时间的变化。",captionEn:"Memory experiment sequences and ion–photon entanglement fidelity versus storage time."},
    {files:[5],caption:"反复激发网络离子时，测量存储量子比特的相位、相干性和离子运动模式的温度。",captionEn:"Effects of repeated excitation attempts on memory-qubit phase and coherence and on the ion-motion mode temperature."},
  ].map(({files,caption,captionEn},index):PaperFigure=>{
    const label=String(index+1);
    const [url,...additionalUrls]=files.map(file=>preprint+"/ca-photon-paper-figure"+file+".svg");
    return {url,additionalUrls,caption,captionEn,label,sourceUrl:preprint+"#S0.F"+label,version:"preprint",credit:"Drmota et al."};
  });
  return {status:"available",figure,moreFigures};
}

// Unmodified publisher PNGs. Each figure is covered by the article's CC BY 4.0 license.
const verifiedNatureSources = [
  {
    article:"s41586-024-07107-7", arxivId:"2308.07915", pmcId:"PMC10972743",
    asset:"fault-tolerant-quantum-memory", credit:"Bravyi et al.",
    captions:[
      ["量子低密度奇偶校验码的连线结构，以及它与表面码的连接方式。","Connectivity of the quantum LDPC code and its interface with a surface code."],
      ["一个综合征测量周期内，数据比特与辅助比特的八轮操作。","Eight rounds of operations on data and ancilla qubits in one syndrome measurement cycle."],
    ],
  },
  {
    article:"s41586-022-04592-6", arxivId:"2112.03923", pmcId:"PMC9021024",
    asset:"coherent-atom-array-transport", credit:"Bluvstein et al.",
    captions:[
      ["光镊在二维阵列中搬运纠缠原子，以及搬运前后的相干性测量。","Optical-tweezer transport of entangled atoms in a two-dimensional array and coherence measurements with and without motion."],
      ["利用原子搬运制备一维簇态和七比特 Steane 码态的电路与测量。","Circuits and measurements for a one-dimensional cluster state and a seven-qubit Steane code state."],
    ],
  },
];

export function editorialPaperFigure(doi?: string | null, sourceUrl?:string): PaperFigureResult | null {
  const normalizedDoi=figureDoi(doi,sourceUrl);
  const natureArticle=sourceUrl?.match(/^https:\/\/(?:www\.)?nature\.com\/articles\/(s41586-[\w-]+)(?:[/?#]|$)/i)?.[1]?.toLowerCase();
  const arxivId=preprintIdentity(normalizedDoi,sourceUrl);
  if(arxivId===metropolitanFibreId){
    // The separately credited Google map is in panel 1a. Publish only the authors' b and c panels.
    const panels=[
      ["1b","1","png","纠缠光源与两端独立接收机（从原文图 1 裁出）。","Entanglement source and independent receivers (cropped from original Figure 1)."],
      ["1c","1","png","时钟、频率、相位和偏振恢复，以及跨节点同步和正交分量对齐（从原文图 1 裁出）。","Clock, frequency, phase and polarization recovery, followed by synchronization and quadrature alignment (cropped from original Figure 1)."],
      ["2","2","png","实验室演示中的数字恢复与协方差矩阵。","Digital recovery and covariance matrices in the laboratory demonstration."],
      ["3","3","svg","部署光纤实验中的 Simon–Duan 值和对数负性。","Simon–Duan values and logarithmic negativity for the deployed-fibre experiment."],
    ];
    const [figure,...moreFigures]=panels.map(([label,anchor,ext,caption,captionEn]):PaperFigure=>({
      url:"/brief-demo/cv-metropolitan-fibre-"+label+"."+ext,
      sourceUrl:metropolitanFibrePreprint+"#S0.F"+anchor,
      label,caption,captionEn,credit:"Nguyen et al.",license:"by/4.0",version:"preprint",
    }));
    return {status:"available",figure,moreFigures,linkedFigures:[{
      label:"1",sourceUrl:metropolitanFibrePreprint+"#S0.F1",caption:"完整图（含部署地图）",captionEn:"Complete figure with deployment map",
    }]};
  }
  const known=verifiedNatureSources.find(source=>normalizedDoi==="10.1038/"+source.article
    || (!normalizedDoi&&natureArticle===source.article)
    || arxivId===source.arxivId);
  if(known){
    const [figure,...moreFigures]=known.captions.map(([caption,captionEn],index):PaperFigure=>{
      const label=String(index+1);
      return {url:"/brief-demo/"+known.asset+"-figure-"+label+".png",label,caption,captionEn,
        credit:known.credit,license:"by/4.0",version:"published",sourceUrl:"https://pmc.ncbi.nlm.nih.gov/articles/"+known.pmcId+"/#Fig"+label};
    });
    return {status:"available",figure,moreFigures};
  }
  if (normalizedDoi==="10.1364/prj.601824") return {
    status:"available",sourceNote:"public_pdf",sourceUrl:chipHomFullText,
    figure:{
      url:"/brief-demo/prj-601824-figure-1.png",label:"1",sourceUrl:chipHomFullText+"#page=2",
      caption:"片上轨道角动量分束器、波导显微图、双光子干涉实验装置，以及测得的 Hong–Ou–Mandel 干涉曲线。",
      captionEn:"On-chip orbital-angular-momentum beam splitter, waveguide micrograph, two-photon experimental setup, and measured Hong–Ou–Mandel interference.",
      credit:"Hui-Ming Wang et al. · Photonics Research · © 2026 Chinese Laser Press",version:"published",method:"pdf_crop",
    },
    linkedFigures:[
      ["2",4,"双光子干涉测量","Two-photon interference measurements"],
      ["3",5,"高维干涉结果","High-dimensional interference results"],
      ["4",6,"纠缠态制备与验证","Entangled-state preparation and verification"],
    ].map(([label,page,caption,captionEn])=>({
      label:String(label),sourceUrl:chipHomFullText+"#page="+page,caption:String(caption),captionEn:String(captionEn),
    })),
  };
  const editorial = quantumEditorial(normalizedDoi);
  if (!editorial) return null;
  if (editorial.publisherFigures) {
    const [figure, ...moreFigures] = (editorial.publisherFigures as PaperFigure[]).map(item=>({...item,version:'published' as const}));
    return {status:"available", figure, moreFigures, linkedFigures:editorial.linkedFigures};
  }
  const image = editorial.image;
  if (image) return {status:"available",figure:{
    url:"/brief-demo/"+image.file, caption:image.alt, captionEn:image.altEn,
    label:image.label, credit:image.credit, sourceUrl:image.source, license:"by/4.0",
    version:"version" in image && image.version === "preprint" ? "preprint" : "published",
  }};
  if (editorial.figureSource) return {
    status:editorial.sourceNote?"source_only":"unavailable",
    figure:null,sourceUrl:editorial.figureSource,sourceNote:editorial.sourceNote,
  };
  return null;
}
