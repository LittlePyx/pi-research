import { quantumCommunicationPapers, quantumMemoryPapers, quantumTimingPapers } from './quantum-experiment-additions.mjs';
import { quantumExperimentFigures } from './quantum-experiment-figures.mjs';

// The workspace stores excerpt as evidence. readingExcerpt is the separately selected passage for the reader.
export const initialQuantumScope = '以量子物理实验为主，首批关注中性原子阵列、超导腔纠错，以及能解释这些实验的理论。';
export const quantumScope = '关注量子网络与通信实验，重点是纠缠分发、量子存储、时钟同步与节点互联，也收录直接关联的实验理论。';

export const quantumPapers = [
  {
    key:'neutral-atoms', doi:'10.1038/s41586-023-06927-3', title:'Logical quantum processor based on reconfigurable atom arrays',
    authors:'Dolev Bluvstein, Simon J. Evered, Alexandra A. Geim et al.', team:'哈佛大学、QuEra、MIT、NIST 与马里兰大学等',
    venue:'Nature', date:'2023-12-06', headline:'中性原子怎样完成搬运、纠缠和读出？',
    role:'中性原子实验', finding:'研究团队在可重构中性原子阵列上实现了可编程的逻辑量子处理器，将存储、纠缠和读出安排在不同区域。',
    reason:'适合了解实验装置怎样把逻辑编码和读出串起来，以及作者怎样评估逻辑电路。',
    focus:'先看图 1 的三区示意，分别记录原子在哪一区停留、在哪一区纠缠、在哪一区读出，再对照后文的逻辑电路。',
    focusEn: 'Start with Fig. 1: locate the storage, entangling and readout zones, then follow the logical circuit.',
    limit:'做平台间比较时，先区分编码后电路的保真度、后选择结果和连续纠错下的存储寿命。',
    excerpt:'Our logical processor architecture, illustrated in Fig. 1a, is split into three zones',
    readingExcerpt:{
      text:'Consistent with Fig. 5b, the 12-logical-qubit circuit XEB increases from 0.156(2) to 0.616(7) when applying error detection (Fig. 5e).',
      locatorZh:'实验结果 · 图 5e',locatorEn:'Results · Fig. 5e',
      contextZh:'XEB 衡量采样与理想分布的吻合程度。这里比较的是同一条 12 逻辑比特电路，读图 5e 时可以把得分与保留的样本比例一起看。',
      contextEn:'XEB measures agreement with the ideal distribution. Fig. 5e pairs this score for the 12-logical-qubit circuit with the fraction of samples retained.',
      sourceUrl:'https://eapg.mit.edu/wp-content/uploads/2024/12/Logical_Quantum_Processor_Bluvstein_Nature.pdf#page=5',
    },
    image:{file:'neutral-atoms-figure-1.png',width:2145,height:1212,alt:'中性原子逻辑处理器的存储、纠缠与读出区',altEn:'Storage, entangling and readout zones of the neutral-atom logical processor',credit:'Bluvstein et al.',label:'1',source:'https://www.nature.com/articles/s41586-023-06927-3/figures/1'},
  },
  {
    key:'break-even', doi:'10.1038/s41586-023-05784-4', title:'Beating the break-even point with a discrete-variable-encoded logical qubit',
    authors:'Zhongchu Ni, Sai Li, Xiaowei Deng et al.', team:'南方科技大学、清华大学、福州大学等',
    venue:'Nature', date:'2023-03-22', headline:'实时纠错能让超导腔中的逻辑量子比特活得更久吗？',
    role:'超导腔实验', finding:'研究团队用实时反馈纠正微波腔中的光子损失。在该装置和对照基线下，编码态存储寿命比所用最佳物理量子比特约长 16%。',
    reason:'这篇给了清晰的实验基线，可用来核对「超过盈亏平衡点」究竟意味着什么。',
    focus:'从图 1 的纠错循环读起，再到正文查寿命曲线的物理基线和拟合口径。',
    focusEn: 'Start with the error-correction cycle in Fig. 1, then check the physical baseline and lifetime fit in the paper.',
    limit:'这一结果针对论文的腔体和单逻辑比特存储任务，跨体系对照时需要重新对齐指标。',
    excerpt:'Here, we demonstrate the exceeding of the QEC break-even point by real-time feedback correction for a discrete-variable photonic qubit in a microwave cavity',
    readingExcerpt:{
      text:'In conclusion, we experimentally demonstrate the prolonged coherence time of quantum information encoded with discrete variables in a bosonic mode by repetitive QEC.',
      locatorZh:'实验结论 · 图 3e 与表 1',locatorEn:'Conclusion · Fig. 3e and Table 1',
      contextZh:'图 3e 给出了对照基线：双层纠错后的拟合存储寿命为 805 ± 18 微秒，同一装置不做纠错的 Fock 比特为 694 ± 10 微秒。',
      contextEn:'Fig. 3e compares fitted storage lifetimes of 805 ± 18 µs with two-layer correction and 694 ± 10 µs for the uncorrected Fock qubit.',
      sourceUrl:'https://www.nature.com/articles/s41586-023-05784-4.pdf#page=4',
    },
    image:{file:'break-even-figure-1.png',width:2151,height:676,alt:'二项式编码和光子损失检测后的实时纠错流程',altEn:'Binomial encoding and real-time correction after photon loss detection',credit:'Ni et al.',label:'1',source:'https://www.nature.com/articles/s41586-023-05784-4/figures/1'},
  },
  {
    key:'atom-theory', doi:'10.1038/s41567-024-02479-z', title:'Constant-overhead fault-tolerant quantum computation with reconfigurable atom arrays',
    authors:'Qian Xu et al.', team:'哈佛大学等合作团队',
    venue:'Nature Physics', date:'2024-04-29', headline:'移动原子阵列的优势，怎样进入容错资源估算？',
    role:'实验相关理论', finding:'论文研究如何利用可重构原子阵列的连通性与量子低密度奇偶校验码，降低容错体系的编码开销。',
    reason:'可以把第一篇的硬件能力与理论假设逐项对应，判断哪些资源估算值得带回实验设计。',
    focus:'先看图 1 的架构和误差模型，再记录哪些并行操作与移动能力是假设。',
    focusEn: 'Use Fig. 1 to check the architecture, then identify which parallel operations and atom moves the error model assumes.',
    limit:'资源与规模是模型估算，实验是否达到相应条件仍需逐项核对。',
    excerpt:'We further find that quantum algorithms involving thousands of logical qubits can be performed using less than',
    readingExcerpt:{
      text:'We further find that quantum algorithms involving thousands of logical qubits can be performed using less than 10⁵ physical qubits.',
      locatorZh:'摘要 · 资源估算',locatorEn:'Abstract · Resource estimate',
      contextZh:'这是论文对所提 qLDPC 架构的资源估算。读这个数字时，应一起核对假设的物理误差率和原子重排能力。',
      contextEn:'This is a resource estimate for the proposed qLDPC architecture. Check the assumed physical error rate and atom-rearrangement capabilities when reading it.',
      sourceUrl:'https://www.nature.com/articles/s41567-024-02479-z#Abs1',
    },
    figureSource:'https://arxiv.org/html/2308.08648v1#S2.F1', sourceNote:'reuse',
  },
];

export const quantumNetworkPapers = [
  {
    key:'metro-solid-state', doi:'10.1126/sciadv.adp6442', title:'Metropolitan-scale heralded entanglement of solid-state qubits',
    authors:'Arian J. Stolk, Kian L. van der Enden, Marie-Christine Slater et al.', team:'代尔夫特理工大学 QuTech、荷兰 TNO 等',
    venue:'Science Advances', date:'2024-10-30', headline:'25 公里城域光纤，怎样把两颗金刚石量子比特连起来？', role:'量子互联 · 封面实验',
    finding:'荷兰团队让相距 10 公里的两座独立节点经 25 公里在用光纤接到中继站，以单光子探测标记金刚石自旋纠缠的生成。',
    reason:'从图 2A 一次看清节点、频率转换、光纤和中点测量，再对照论文的纠缠保真度与生成速率。',
    focus:'看图 2A 的 15 公里与 10 公里两段链路，再对照图 2B–D 的到达时间、光相位和偏振稳定。',
    focusEn: 'Trace the 15 km and 10 km links in Fig. 2A, then check arrival time, phase and polarization in Fig. 2B–D.',
    limit:'25 公里是两段光纤的总长度，10 公里是节点间距。这个实验验证了链路上的预告纠缠，应用层通信和多跳中继仍需单独验证。',
    excerpt:'Here, we report on heralded entanglement between two independently operated quantum network nodes separated by 10 kilometers.',
    readingExcerpt:{
      text:'Last, we use the full network capabilities of heralding and real-time feedback to deliver entangled states shared between the nodes ready for further use.',
      locatorZh:'引言 · 实时交付',locatorEn:'Introduction · Real-time delivery',
      contextZh:'这里的关键是探测到纠缠后，节点当场用反馈交付可继续使用的态。保真度和生成速率要再看图 4。',
      contextEn:'The nodes use feedback on a heralding event to deliver a usable shared state. Fig. 4 gives the fidelity and generation rate.',
      sourceUrl:'https://pure.tudelft.nl/ws/portalfiles/portal/227592030/sciadv.adp6442.pdf#page=1',
    },
    image:{file:'metro-entanglement-figure-2a.png',width:1756,height:752,alt:'代尔夫特、海牙节点和中点，以及 15 公里与 10 公里光纤',altEn:'Delft, The Hague and the midpoint connected by 15 km and 10 km fibre links',credit:'Stolk et al.',label:'2A',source:'https://publications.tno.nl/publication/34643458/DHaYkwRg/stolk-2024-metropolitan-scale.pdf#page=3'},
    note:'已按图 2A 拆解：左端 15 公里、右端 10 公里，节点直线相距约 10 公里。读结果时分别记录预告后的保真度与每秒成功率，并核对相位稳定如何限制生成速率。',
  },
  {
    key:'metro-memory', doi:'10.1038/s41586-024-07308-0', title:'Creation of memory–memory entanglement in a metropolitan quantum network',
    authors:'Jian-Long Liu, Xi-Yu Luo, Yong Yu et al.', team:'中国科学技术大学等合作团队',
    venue:'Nature', date:'2024-05-15', headline:'合肥三座量子存储节点，怎样按需建立两两纠缠？', role:'量子存储 · 多节点实验',
    finding:'团队在合肥布设了三个独立的原子系综量子存储节点，最远两节点相距 12.5 公里，并展示了网络中不同节点对的并行纠缠生成。',
    reason:'把两节点链路扩展成可调度的多节点实验，可以直观看出存储寿命、读出和链路控制各自解决什么问题。',
    focus:'先看图 1 的节点和链路布局，再读方法中的电信波段转换、存储及光子读出。',
    focusEn: 'Locate the nodes and links in Fig. 1, then read the methods for telecom conversion, storage and photon readout.',
    limit:'从论文中区分多条并行的两节点纠缠链路与三方共享纠缠，并核对 12.5 公里的距离口径。',
    excerpt:'Here we report the creation of memory–memory entanglement in a multi-node quantum network over a metropolitan area.',
    readingExcerpt:{
      text:'The memory lifetime is longer than the round-trip communication time.',
      locatorZh:'摘要 · 存储时间',locatorEn:'Abstract · Memory lifetime',
      contextZh:'把存储寿命和链路往返时间放在一起比较，就能判断纠缠成功信号传回来时，节点是否还能保有量子态。',
      contextEn:'Compare the storage lifetime with the round-trip link delay to judge whether the nodes retain the state when the heralding signal returns.',
      sourceUrl:'https://pure.tudelft.nl/ws/portalfiles/portal/206513967/s41586-024-07308-0.pdf#page=1',
    },
    evidence:'https://www.nature.com/articles/s41586-024-07308-0/figures/1',
    figureSource:'https://arxiv.org/html/2309.00221v1#S0.F1', sourceNote:'reuse',
    note:'已读摘要和网络布局。和荷兰实验对照时，共同比较节点间距、实际光纤长度、纠缠成功提示、验证保真度；原子系综的存储与光子读出另列，避免把逐对连接写成三方纠缠。',
  },
  {
    key:'metro-clock', doi:'10.1364/opticaq.571619', title:'Entanglement-verified time distribution in a metropolitan network',
    authors:'Mohammed K. Alqedra, Samuel Gyger, Katharina D. Zeuner et al.', team:'瑞典皇家理工学院（KTH）、爱立信',
    venue:'Optica Quantum', date:'2026-01-08', headline:'两端时钟如何用量子点光子对校准到几十皮秒？', role:'时钟同步 · 授时实验',
    finding:'团队在斯德哥尔摩的光纤上分发量子点产生的光子对，由单程与往返的到达时间相关峰推算两端时钟偏差，并用远程量子态层析验证纠缠。',
    reason:'可以把「怎样算出时间偏差」与「怎样验证收到的是共享纠缠光子」拆开看，弄清两类测量分别用了哪些数据。',
    focus:'看图 2 的单程、往返相关峰和已知光纤延迟对照，再读图 3 的远程态层析。',
    focusEn: 'Use Fig. 2 to compare one-way and round-trip correlations with the known fiber delay, then check remote tomography in Fig. 3.',
    limit:'几十皮秒是论文在特定光纤与长时间积分下的量级。图 2 的各组数据积分 10 至 20 小时，实时更新率和链路不对称要单独核对。',
    excerpt:'By leveraging the tight time correlation between the emitted photons, we achieve a synchronization accuracy of tens of picoseconds.',
    readingExcerpt:{
      text:'By leveraging the tight time correlation between the emitted photons, we achieve a synchronization accuracy of tens of picoseconds.',
      locatorZh:'预印本摘要 · 同步精度',locatorEn:'Preprint abstract · Synchronization accuracy',
      contextZh:'几十皮秒说的是定位光子到达时间相关峰后估算出的钟差精度。图 2 的每组测量积分了 10 到 20 小时。',
      contextEn:'Tens of picoseconds describes the clock-offset estimate made by locating the photon timing correlation peaks. Each measurement in Fig. 2 integrated for 10 to 20 hours.',
      sourceUrl:'https://arxiv.org/html/2504.00802v1#abstract',
    },
    evidence:'https://arxiv.org/pdf/2504.00802#page=5',
    image:{file:'quantum-clock-figure-2.png',width:1068,height:657,alt:'授时实验在加入已知光纤延迟前后的单程与往返相关峰',altEn:'One-way and round-trip correlation peaks before and after introducing known fibre delays',credit:'Alqedra et al.',label:'2',source:'https://arxiv.org/html/2504.00802v1#S2.F2',version:'preprint'},
    note:'已对照图 2 图注。先用单程与往返相关峰解时钟偏差，再看已知延迟检验。把 10–20 小时积分、时钟偏差量级及图 3 的纠缠保真度分别记在三个字段。',
  },
];

/** Only a match on a verified publication identifier uses the curated byline and figure. */
export function quantumEditorial(doi) {
  const normalized=doi?.trim().toLowerCase();
  const paper=[...quantumNetworkPapers,...quantumPapers,...quantumCommunicationPapers,...quantumMemoryPapers,...quantumTimingPapers].find(item=>item.doi===normalized);
  return paper && { ...paper, ...quantumExperimentFigures[paper.key] };
}
