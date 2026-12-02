import { verifiedPublisherFigureSets } from "./verified-publisher-figures.ts";
import { quantumEditorial } from "./quantum-experiment-preview.mjs";
import { figureArxivId, type PaperFigure, type PaperFigureResult } from "./paper-figure.ts";

const chipHomFullText = "https://www.researching.cn/ArticlePdf/m00072/2026/14/12/5262.pdf";
const metropolitanFibrePreprint = "https://arxiv.org/html/2611.24411v1";
const metropolitanFibreId = "2611.24411";
const hierarchicalMemoryDoi = "10.22331/q-2025-05-05-1728";
const hierarchicalMemoryPdf = "https://preskill.caltech.edu/pubs/preskill-2025-hierarchical.pdf";
const timeLensPdf = "https://tsapps.nist.gov/publication/get_pdf.cfm?pub_id=932718";

const pinnedArxivCovers = {
  "2606.25314": ["2606.25314v2","S2.F1","Sections/FIGURES/FIG301.png","Ryosuke Shiina et al.","全光量子中继的方案架构，展示整条链路、中继站和光学存储单元。","Proposed all-photonic quantum repeater architecture, including the communication chain, repeater stations and optical memory."],
  "2607.02258": ["2607.02258v1","S0.F1","figures/fig1.png","I. M. Morris et al.","金刚石中的镍空位量子器件，以及电稳定与光学控制的方式。","Diamond nickel-vacancy device with electrical stabilization and optical control."],
} as const;

// arXiv records with a verified journal reference and stable figure anchors.
const surfaceCodePreprintSources = [
  { doi:"10.1038/s41586-022-04566-8", arxivId:"2112.03708", figures:[
    ["Sx1.F1","器件概念、架构与性能","Device concept, architecture and performance"],
    ["Sx1.F2","稳定子电路与表征","Stabilizer circuits and characterization"],
    ["Sx2.F3","表面码循环与误差信号","Surface-code cycle and error syndromes"],
    ["Sx3.F4","逻辑态保持与每周期误差","Logical-state preservation and error per cycle"],
  ] },
  { doi:"10.1038/s41586-023-05782-6", arxivId:"2211.09116", figures:[
    ["S0.F1","实验系统","Experimental system"],
    ["Sx1.F2","纠错实现与优化","Error-correction implementation and optimization"],
    ["Sx3.F3","系统相干性","System coherence"],
    ["Sx3.F4","误差信号分析","Analysis of error syndromes"],
  ] },
];

export function figureDoi(doi?:string|null,sourceUrl?:string){
  const quantumArticle=sourceUrl?.match(/^https:\/\/quantum-journal\.org\/papers\/(q-\d{4}-\d{2}-\d{2}-\d+)(?:[/?#]|$)/i)?.[1];
  const apsArticle=sourceUrl?.match(/^https:\/\/journals\.aps\.org\/[a-z][a-z0-9]+\/(?:abstract|article|pdf)\/(10\.1103\/[a-z0-9.-]+)(?:\/?(?:[?#]|$))/i)?.[1];
  const natureArticle=sourceUrl?.match(/^https:\/\/(?:www\.)?nature\.com\/articles\/(s\d{5}-\d{2,4}-\d{4,6}-[\da-z])(?:[/?#]|$)/i)?.[1];
  return (doi?.trim()||sourceUrl?.match(/^https:\/\/doi\.org\/(10\.\d+\/[^?#]+)/i)?.[1]||
    apsArticle||(natureArticle?'10.1038/'+natureArticle:null)||(quantumArticle?'10.22331/'+quantumArticle:null))?.toLowerCase()||null;
}

function preprintIdentity(doi:string|null,sourceUrl?:string){
  return !doi||doi.startsWith("10.48550/arxiv.") ? figureArxivId(doi?"":sourceUrl||"",doi).replace(/v\d+$/,""):"";
}

export function isMetropolitanFibrePaper(doi?:string|null,sourceUrl?:string){
  return preprintIdentity(figureDoi(doi,sourceUrl),sourceUrl)===metropolitanFibreId;
}

export function verifiedPreprintFigures(doi:string|null):PaperFigureResult|null {
  if(doi==="10.1364/opticaq.592786"){
    // arXiv v2 lists the journal DOI, which is also registered by DataCite.
    const preprint="https://arxiv.org/html/2602.00253v2";
    const [figure,...moreFigures]=[
      {label:"1",anchor:"S2.F1",file:"exp_concept_fig_final.png",zh:"24.4 公里现网光纤连接埃文斯顿和芝加哥。量子光子与经典通信、同步信号共用一根光纤。",en:"A 24.4 km deployed fiber carries quantum, classical communications, and synchronization signals between Evanston and Chicago."},
      {label:"2",anchor:"S2.F2",file:"osa_figure.svg",zh:"经典通信链路与同步信号的实测光谱。",en:"Measured optical spectra of the classical communications link and synchronization signal."},
      {label:"3",anchor:"S2.F3",file:"new_sprs_figure.svg",zh:"经典光信号在量子信道波段产生的自发拉曼散射。",en:"Spontaneous Raman scattering from the classical light in the quantum-channel band."},
      {label:"4",anchor:"S2.F4",file:"new_jitter_figure.png",zh:"比较本地与远端同步条件下的到达时间偏差。",en:"Arrival-time differences under local and remote synchronization."},
      {label:"5",anchor:"S2.F5",file:"exp_detail_fig_final.png",zh:"实验装置图，展示纠缠光源、波分复用和两端探测。",en:"Experimental setup showing the entangled-photon source, wavelength multiplexing and detection at both ends."},
      {label:"6",anchor:"S3.F6",file:"tpi_figure.png",zh:"对比空载光纤与经典通信共存时的双光子干涉。",en:"Two-photon interference with dark fiber and with co-propagating classical communications."},
      {label:"7",anchor:"S3.F7",file:"fid_figure.png",zh:"两种链路条件下重建的纠缠态密度矩阵。",en:"Reconstructed entangled-state density matrices under both link conditions."},
    ].map(({label,anchor,file,zh,en}):PaperFigure=>({
      url:preprint+"/"+file,label,sourceUrl:preprint+"#"+anchor,
      caption:zh,captionEn:en,version:"preprint",credit:"Gina M. Talcott et al.",
    }));
    return {status:"available",figure,moreFigures};
  }
  if(doi==="10.1088/2058-9565/aec62d"){
    // Same title and all three authors in Crossref and the pinned arXiv version.
    const preprint="https://arxiv.org/html/2606.09805v1";
    const scenarios=["1-1","2-2","3","4","5","6","7","8"].map(file=>"Figures/scenarios/"+file+".png");
    const [figure,...moreFigures]=[
      {id:"S1.F1",label:"1",images:scenarios,zh:"跨大西洋纠缠分发的八种候选链路，比较上行、下行和卫星与高空平台的组合。",en:"Eight transatlantic entanglement distribution configurations, comparing uplinks, downlinks and satellite and high-altitude platform combinations."},
      {id:"S2.F4",label:"4",images:["Figures/HAP_Diagram4.png"],zh:"卫星携带纠缠光源，两侧平流层平台将光子分别转发到地面站。",en:"A satellite carries the entangled-photon source while two stratospheric platforms relay photons to ground stations."},
    ].map(({id,label,images,zh,en}):PaperFigure=>{
      const [url,...additionalUrls]=images.map(path=>preprint+"/"+path);
      return {url,additionalUrls,label,sourceUrl:preprint+"#"+id,caption:zh,captionEn:en,version:"preprint",credit:"Kimia Mohammadi et al."};
    });
    return {status:"available",figure,moreFigures};
  }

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
    article:"s41586-023-06481-y", arxivId:"2304.05420", pmcId:"PMC10567572",
    asset:"parallel-atom-gates", credit:"Simon J. Evered et al.",
    captions:[
      ["中性原子阵列的并行纠缠门架构，包括光镊排布、里德伯激发和控制脉冲。","Parallel entangling gates in a neutral-atom array, showing the tweezer layout, Rydberg excitation and control pulses."],
      ["通过制备和测量贝尔态评估并行 CZ 门的保真度。","Characterizing parallel CZ gate fidelity by preparing and measuring Bell states."],
    ],
  },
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

// Original arXiv images under CC BY 4.0, with an independently checked journal identity.
const verifiedOpticsPreprints = [
  {doi:"10.48550/arxiv.2308.14385",arxivId:"2308.14385",version:3,credit:"Chunfeng Huang et al.",figures:[
    {label:"1",anchor:"S2.F1",files:["qubit-access-network-figure-1a.png","qubit-access-network-figure-1b.png"],zh:"比较专用同步硬件和基于量子比特同步的两种接入网架构。",en:"Access-network layouts with separate synchronization hardware and with qubit-based synchronization."},
    {label:"3",anchor:"S3.F3",files:["qubit-access-network-figure-3.png"],zh:"上行量子接入网的实验装置，展示发射端、光纤链路与共享接收端。",en:"Experimental layout of the upstream network, with transmitters, fiber links and a shared receiver."},
  ],links:[{label:"2",anchor:"S2.F2",caption:"量子比特同步流程",captionEn:"Qubit-based synchronization procedure"}]},
  {doi:"10.1103/594z-74r2",arxivId:"2604.26791",version:1,credit:"Damien Roux et al.",figures:[
    {label:"1",anchor:"S2.F1",files:["chip-entanglement-1.png"],zh:"芯片到芯片的量子态分发概念图，展示发射芯片、双芯光纤和接收芯片。",en:"Conceptual schematic of quantum state distribution between the transmitter and receiver chips over dual-core fiber."},
    {label:"2",anchor:"S2.F2",files:["chip-entanglement-2.png"],zh:"硅光芯片和实验装置，显示光子对产生、链路稳相和接收端测量。",en:"Experimental setup and integrated silicon photonic chips for photon-pair generation, phase stabilization, and receiver measurements."},
    {label:"3",anchor:"S2.F3",files:["chip-entanglement-3.png"],zh:"80 公里双芯光纤传输后的双光子量子态层析，以及不同链路长度的对照。",en:"Two-photon state tomography after transmission over 80 km and comparison across link lengths."},
  ],links:[{label:"4",anchor:"S2.F4",caption:"安全密钥率随链路长度的变化",captionEn:"Secure key rate versus fiber length"}]},
  {doi:"10.1364/jocn.575396",arxivId:"2504.08927",version:2,credit:"Matheus Sena et al.",figures:[
    {label:"1",anchor:"S1.F1",files:["bearlinq-1.png"],zh:"BearlinQ 实验装置和柏林光纤节点示意，展示可切换链路、偏振补偿和经典业务复用的位置。",en:"BearlinQ layout showing the Berlin fiber nodes, switchable paths, polarization compensation, and classical-channel multiplexing."},
    {label:"4",anchor:"S2.F4",files:["bearlinq-4a.png","bearlinq-4b.png","bearlinq-4c.png","bearlinq-4d.png"],zh:"不同长度光纤链路上的 CHSH 测量。",en:"CHSH measurements across the BearlinQ fiber links."},
  ],links:[{label:"5",anchor:"S3.F5",caption:"持续运行期间的自动多路径切换",captionEn:"Sustained automated multipath switching"}]},
];

export function editorialPaperFigure(doi?: string | null, sourceUrl?:string): PaperFigureResult | null {
  const normalizedDoi=figureDoi(doi,sourceUrl);
  const natureArticle=sourceUrl?.match(/^https:\/\/(?:www\.)?nature\.com\/articles\/(s41586-[\w-]+)(?:[/?#]|$)/i)?.[1]?.toLowerCase();
  const arxivId=preprintIdentity(normalizedDoi,sourceUrl);
  const surfaceCodeSource=surfaceCodePreprintSources.find(item=>item.doi===normalizedDoi||item.arxivId===arxivId);
  if(surfaceCodeSource){
    const requested=figureArxivId(sourceUrl||"",normalizedDoi);
    if(!requested||requested===surfaceCodeSource.arxivId||requested===surfaceCodeSource.arxivId+"v1"){
      const sourceUrl="https://arxiv.org/html/"+surfaceCodeSource.arxivId+"v1";
      return {status:"source_only",sourceNote:"reuse",figure:null,sourceUrl,
        linkedFigures:surfaceCodeSource.figures.map(([anchor,caption,captionEn],index)=>({
          label:String(index+1),sourceUrl:sourceUrl+"#"+anchor,caption,captionEn,
        }))};
    }
  }
  if(normalizedDoi==="10.1103/physrevlett.134.210602"||arxivId==="2405.01332"){
    const requested=figureArxivId(sourceUrl||"",normalizedDoi);
    // The arXiv record links this DOI. Both listed HTML versions and the v2 PDF have no figures.
    if(!requested||/^2405\.01332(?:v[12])?$/.test(requested))
      return {status:"no_figure",figure:null,sourceUrl:"https://arxiv.org/html/"+(requested==="2405.01332v1"?requested:"2405.01332v2")};
  }
  const fitzkePaper=normalizedDoi==="10.1103/prxquantum.3.020341"||arxivId==="2110.13795";
  const duanKimbleDoi="10.1103/physrevapplied.22.044013";
  const publisherDoi=arxivId==="2406.12201"?duanKimbleDoi:fitzkePaper?"10.1103/prxquantum.3.020341":
    arxivId==="2610.03351"?"10.1103/68f1-cjfk":
    arxivId==="2609.02579"?"10.1103/ftkb-pkvp":
    arxivId==="2207.06431"?"10.1038/s41586-022-05434-1":
    arxivId==="2201.08581"?"10.1038/s41586-022-04986-6":
    arxivId==="2105.09890"?"10.1038/s41534-021-00510-2":normalizedDoi;
  const checkedPublisher=publisherDoi?verifiedPublisherFigureSets[publisherDoi]:undefined;
  if(checkedPublisher?.length){
    const [figure,...moreFigures]=checkedPublisher;
    const linkedFigures=fitzkePaper?[{
      label:"8",sourceUrl:"https://journals.aps.org/prxquantum/abstract/10.1103/PRXQuantum.3.020341#f8",
      caption:"现场测试的部署光纤线路",captionEn:"Deployed fiber route used in the field trial",
    }]:publisherDoi===duanKimbleDoi?[{
      label:"1",sourceUrl:"https://journals.aps.org/prapplied/pdf/10.1103/PhysRevApplied.22.044013#page=2",
      caption:"三种单边腔结构（原文标注为改编）",captionEn:"Three single-sided cavity configurations (credited as adapted)",
    }]:undefined;
    return {status:"available",figure,moreFigures,...(linkedFigures?{linkedFigures}:{})};
  }
  if(normalizedDoi==="10.1364/opticaq.592786"||arxivId==="2602.00253")
    return verifiedPreprintFigures("10.1364/opticaq.592786");
  if(normalizedDoi==="10.1088/2058-9565/aec62d"||arxivId==="2606.09805")
    return verifiedPreprintFigures("10.1088/2058-9565/aec62d");
  if(arxivId==="2610.27854"){
    const sourceUrl="https://arxiv.org/html/2610.27854v1";
    return {status:"available",sourceUrl,figure:{
      url:"/brief-demo/innsbruck-repeater-figure-1.png",label:"1",
      caption:"量子中继节点的概念与操作顺序。两个离子先后与光子纠缠，再通过贝尔态测量完成纠缠交换。",
      captionEn:"Quantum repeater node concept and sequence. The ions entangle with photons in turn before a Bell-state measurement swaps the entanglement.",
      sourceUrl:sourceUrl+"#S0.F1",version:"preprint",license:"by/4.0",credit:"K. Fabitha et al. · arXiv:2610.27854v1",
    }};
  }
  const pinned=pinnedArxivCovers[arxivId as keyof typeof pinnedArxivCovers];
  if(pinned){
    const [id,anchor,file,credit,caption,captionEn]=pinned;
    const html="https://arxiv.org/html/"+id;
    return {status:"available",sourceUrl:html,figure:{
      url:html+"/"+file,sourceUrl:html+"#"+anchor,label:"1",credit,caption,captionEn,version:"preprint",
    }};
  }
  if(normalizedDoi==="10.1364/oe.536691"){
    const pdf="https://opg.optica.org/viewmedia.cfm?URI=oe-32-25-43805&seq=0";
    // Pages are counted from the first page of the version of record (journal page 43805).
    const figures=[
      [3,"光纤瑞利后向散射的测量装置","Setup for measuring Rayleigh backscattering"],
      [4,"透射与后向散射光功率及光谱","Transmitted and backscattered power and spectra"],
      [6,"量子与经典方法的信噪比随链长的变化","Signal-to-noise ratio versus fiber length"],
      [6,"250 公里双向时间传递实验装置","250 km two-way time-transfer setup"],
      [8,"有无波分滤波时的光子到达时间关联","Arrival-time correlations with and without wavelength filtering"],
      [8,"双向时间偏差与传递稳定度","Two-way clock offset and time-transfer stability"],
    ] as const;
    const linkedFigures=figures.map(([page,caption,captionEn],i)=>({label:String(i+1),sourceUrl:pdf+"#page="+page,caption,captionEn}));
    // NTSC's report reproduces journal Figs. 4 and 6 as its local Figs. 1 and 2.
    // https://ntsc.cas.cn/xwzx_/kyjz/202412/t20241201_7448648.html
    const original=(number:4|6):PaperFigure=>({...linkedFigures[number-1],
      url:"/brief-demo/shi-250km-time-transfer-figure-"+number+".png",
      credit:"Bingke Shi et al. · NTSC, CAS · Opt. Express 32, 43805–43814 (2024) · © 2024 Optica Publishing Group",
      creditUrl:"https://doi.org/10.1364/OE.536691",version:"published",license:"optica-vor-oa",
    });
    return {status:"available",figure:original(4),moreFigures:[original(6)],sourceUrl:pdf,linkedFigures,
      alternateFullTextUrl:"https://www.researchgate.net/publication/385716258_Quantum_two-way_time_transfer_over_a_250_km_direct_fiber-optic_link"};
  }
  if(normalizedDoi==="10.1364/optica.439827")return {
    status:"source_only",sourceNote:"public_pdf",sourceUrl:timeLensPdf,figure:null,
    linkedFigures:[
      {label:"1",sourceUrl:timeLensPdf+"#page=2",caption:"时间透镜与时域模式分选原理",captionEn:"Time lens and temporal mode sorting"},
      {label:"3",sourceUrl:timeLensPdf+"#page=4",caption:"四波混频时间放大实验装置",captionEn:"Four-wave mixing setup for temporal magnification"},
    ],
  };
  const optics=verifiedOpticsPreprints.find(item=>item.doi===normalizedDoi||item.arxivId===arxivId);
  if(optics){
    const preprint=`https://arxiv.org/html/${optics.arxivId}v${optics.version}`;
    const [figure,...moreFigures]=optics.figures.map(({label,anchor,files,zh,en}):PaperFigure=>{
      const [url,...additionalUrls]=files.map(file=>"/brief-demo/"+file);
      return {url,additionalUrls,label,sourceUrl:preprint+"#"+anchor,caption:zh,captionEn:en,
        credit:optics.credit,license:"by/4.0",version:"preprint"};
    });
    return {status:"available",figure,moreFigures,linkedFigures:optics.links.map(({anchor,...item})=>({...item,sourceUrl:preprint+"#"+anchor}))};
  }
  if(normalizedDoi==="10.1038/s41586-023-06032-5"||arxivId==="2212.12541"){
    const sourceUrl="https://tsapps.nist.gov/publication/get_pdf.cfm?pub_id=935946#page=3";
    return {status:"available",sourceUrl,figure:{
      url:"/brief-demo/caldwell-time-transfer-figure-1b.png",sourceUrl,label:"1b",method:"pdf_crop",version:"accepted",
      credit:"Emily D. Caldwell et al. · Nature 618, 721–726 (2023) · 10.1038/s41586-023-06032-5",
      caption:"B 站光学授时装置。时钟频梳通过自由空间终端发送脉冲，跟踪频梳测出到达时刻，双向测量差用于同步。",
      captionEn:"Site B optical time-transfer system. The clock comb transmits pulses and the tracking comb measures arrival times for two-way synchronization.",
    },linkedFigures:[{label:"1",sourceUrl,caption:"完整图 1（实验链路与装置）",captionEn:"Full Figure 1 (test link and optical setup)"}]};
  }
  if(normalizedDoi==="10.1364/jocn.518226"||arxivId==="2402.00617"){
    const sourceUrl="https://arxiv.org/pdf/2402.00617v2";
    const credit="Anouar Rahmouni et al. · arXiv:2402.00617v2";
    const figure:PaperFigure={
      url:"/brief-demo/rahmouni-fiber-coexistence-figure-1.png",label:"1",sourceUrl:sourceUrl+"#page=2",
      caption:"纠缠源位于 Charlie 节点，光子分别发往 Alice 和 Bob，White Rabbit 同步信号与量子信号沿同一根光纤传输。",
      captionEn:"Charlie distributes entangled photons to Alice and Bob over fibers that also carry White Rabbit synchronization signals.",
      credit:credit+" · White Rabbit logo: Alexandra Lewis / CERN, CC BY-SA 4.0",
      license:"by/4.0",version:"preprint",method:"pdf_crop",
    };
    const setup:PaperFigure={
      url:"/brief-demo/rahmouni-fiber-coexistence-figure-2.png",label:"2",sourceUrl:sourceUrl+"#page=3",
      caption:"NIST 园区光纤路径与三节点实验装置。Charlie 产生纠缠光子，两端配置接收器和光纤盘，分别处理量子信号与同步信号。",
      captionEn:"The NIST campus fiber route and the three-node setup. Charlie generates the photon pairs; the end nodes house the receivers and fiber spools.",
      credit,license:"by/4.0",version:"preprint",method:"pdf_crop",
    };
    return {status:"available",figure,moreFigures:[setup],sourceUrl};
  }
  if(normalizedDoi==="10.1038/s41586-025-08801-w"){
    // The accepted manuscript in the Cambridge repository is CC BY 4.0.
    const pdf="https://www.repository.cam.ac.uk/bitstreams/4e96ac71-1b23-4b03-a0f4-5670a2967fa6/download";
    const [figure,...moreFigures]=[
      {label:"1",page:13,zh:"双场量子密钥分发的三节点部署，展示两个发送端、中间接收端和三层设备。",en:"Three-node twin-field QKD deployment, with two transmitters, a central receiver and three equipment layers."},
      {label:"2",page:14,zh:"三座站点之间的光信号路由，展示服务光纤、量子光纤和中间站的干涉测量。",en:"Optical signal routing across the three sites, showing service and quantum fibers and interference at the central node."},
    ].map(({label,page,zh,en}):PaperFigure=>({
      url:"/brief-demo/field-twin-field-qkd-figure-"+label+".png",label,caption:zh,captionEn:en,
      sourceUrl:pdf+"#page="+page,credit:"Mirko Pittaluga et al.",version:"accepted",license:"by/4.0",method:"pdf_crop",
    }));
    return {status:"available",figure,moreFigures};
  }
  if(normalizedDoi===hierarchicalMemoryDoi||arxivId==='2303.04798'){
    // Author-hosted copy of the Quantum version of record, CC BY 4.0.
    const [figure,...moreFigures]=[
      ['1',5,'双层架构示意。左图是单层量子比特布局，右图是由表面码构成的多个并行单元。','Bilayer architecture: a single qubit layer and parallel tiles built from surface codes.'],
      ['2',7,'在不同门错误率下，比较分层存储与基准表面码存储的逻辑失败率。','Logical failure rate of the hierarchical and baseline surface-code memories versus gate error rate.'],
      ['6',14,'串接码的三个层次，从物理量子比特到上层编码量子比特。','Three levels of the concatenated code, from physical qubits to higher-level encoded qubits.'],
    ].map(([label,page,caption,captionEn]):PaperFigure=>({
      url:'/brief-demo/hierarchical-memory-figure-'+label+'.png',label:String(label),caption:String(caption),captionEn:String(captionEn),
      sourceUrl:hierarchicalMemoryPdf+'#page='+page,credit:'Christopher A. Pattison, Anirudh Krishna & John Preskill',
      version:'published',license:'by/4.0',method:'pdf_crop',
    }));
    return {status:'available',figure,moreFigures};
  }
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
  if(normalizedDoi==="10.1063/5.0073040")return {
    status:"available",
    figure:{url:"/brief-demo/time-bin-wdm-entanglement-figure-1.jpg",label:"1",
      caption:"原文图 1 的分发与三用户接收部分，由 AIP 发布。",captionEn:"Distribution and the three receiving stations, excerpted from Figure 1 by AIP.",
      sourceUrl:"https://www.aip.org/scilights/a-functional-quantum-communication-network-using-time-bin-entanglement",
      credit:"Jin-Hun Kim et al. · APL Photonics 7, 016106 (2022) · 10.1063/5.0073040",version:"published",license:"by/4.0"},
    linkedFigures:[{
      label:"1",sourceUrl:"https://www.researchgate.net/figure/Scheme-for-the-multi-party-quantum-network-in-which-every-member-shares-entangled_fig1_357470444",
      caption:"完整实验装置和网络结构",captionEn:"Complete experimental setup and network diagram",
    }],
  };
  if(normalizedDoi==="10.1038/s41467-024-54691-3"){
    const original=quantumEditorial(normalizedDoi)?.image;
    if(original){
      const source="https://www.nature.com/articles/s41467-024-54691-3/figures/";
      const [figure,...moreFigures]=[
        ["2",original.alt,original.altEn],
        ["1","单侧原子–光子链路，以及成功信号如何返回量子存储器。","The demonstrated atom–photon link and the herald return to the memory."],
        ["3","280 个时间模式的发射与预告信号到达时间。","Emission and remote heralding times for 280 temporal modes."],
        ["4","收到预告后立即读出，存储时长固定。","Readout follows the herald immediately, with a fixed storage time."],
        ["5","在预先指定的时刻读出，存储时长随预告时刻变化。","Readout occurs at a scheduled time, so storage time varies with the herald."],
      ].map(([label,caption,captionEn]):PaperFigure=>({
        url:"/brief-demo/multiplexed-atom-photon-figure-"+label+".png",label,caption,captionEn,
        credit:original.credit,license:"by/4.0",version:"published",sourceUrl:source+label,
      }));
      return {status:"available",figure,moreFigures};
    }
  }
  const editorial = quantumEditorial(normalizedDoi);
  if (!editorial) return null;
  if (editorial.publisherFigures) {
    const [figure, ...moreFigures] = (editorial.publisherFigures as PaperFigure[]).map(item=>({...item,version:'published' as const}));
    return {status:"available", figure, moreFigures, linkedFigures:editorial.linkedFigures};
  }
  const image = editorial.image;
  const deployment:PaperFigure|undefined=normalizedDoi==="10.1038/s41467-022-33919-0"?{
    url:"/brief-demo/transnational-entanglement-figure-1.png", label:"1", version:"published",
    sourceUrl:"https://www.nature.com/articles/s41467-022-33919-0/figures/1",
    credit:"Neumann et al.", license:"by/4.0",
    caption:"维也纳的纠缠光源连接两座接收站，两段在用光纤分别长 129 公里与 119 公里。",
    captionEn:"An entangled-photon source in Vienna connects to two receiver stations over deployed fibers of 129 km and 119 km.",
  }:undefined;
  if (image) return {status:"available",...(deployment?{moreFigures:[deployment]}:{}),figure:{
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
