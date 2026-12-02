import type {PaperFigure} from "./paper-figure.ts";

// Publisher artwork matched by DOI and verified against the CC BY 4.0 version of record.
export const verifiedPublisherFigureSets: Record<string, PaperFigure[]> = {
  "10.1088/2633-4356/ac3d14": [
    {"url": "/brief-demo/10-1088-2633-4356-ac3d14-fig-1.webp", "label": "1", "caption": "基于量子存储器的量子中继方案。", "captionEn": "Memory-based quantum repeater scheme.", "credit": "Julia Neuwirth, Francesco Basso Basset, Michele B Rota, Emanuele Roccia, Christian Schimpf, Klaus D Jöns, Armando Rastelli, Rinaldo Trotta", "version": "published", "license": "by/4.0", "sourceUrl": "https://iopscience.iop.org/article/10.1088/2633-4356/ac3d14#mqtac3d14f1"},
  ],
  "10.1038/s41566-025-01653-w": [
    {"url": "/brief-demo/10-1038-s41566-025-01653-w-fig-1.webp", "label": "1", "caption": "空间、时间与时空拓扑。", "captionEn": "Space, time and space-time topology.", "credit": "Joshua Feis, Sebastian Weidemann, Tom Sheppard, Hannah M. Price, Alexander Szameit", "version": "published", "license": "by/4.0", "sourceUrl": "https://www.nature.com/articles/s41566-025-01653-w/figures/1"},
  ],
  "10.1007/s42484-023-00136-x": [
    {"url": "/brief-demo/10-1007-s42484-023-00136-x-fig-1.webp", "label": "1", "caption": "论文原图 1。", "captionEn": "Figure 1 from the published paper.", "credit": "Kobayashi, Nozomu, Suimon, Yoshiyuki, Miyamoto, Koichi, Mitarai, Kosuke", "version": "published", "license": "by/4.0", "sourceUrl": "https://link.springer.com/article/10.1007/s42484-023-00136-x#Fig1"},
  ],
  "10.1103/ftkb-pkvp": [
    ["1","实验装置、能级结构、经典存储效率和实验时序。","Experimental setup, energy levels, classical storage efficiency, and pulse sequence."],
    ["2","存储前后的光子相关性测量及回波信号。","Photon correlations and echo measurements before and after storage."],
    ["3","使用 XY4 序列保存预报单光子后，交叉关联随存储时间的变化。","Cross-correlation across heralded single-photon storage times using the XY4 sequence."],
  ].map(([label,caption,captionEn])=>({
    url:"/brief-demo/spin-rephased-memory-figure-"+label+".png",label,caption,captionEn,
    sourceUrl:"https://journals.aps.org/prl/abstract/10.1103/ftkb-pkvp#f"+label,
    credit:"Alberto E. Rodríguez-Moldes et al. · Phys. Rev. Lett. 137, 120803 (2026) · 10.1103/ftkb-pkvp",
    version:"published",license:"by/4.0",
  })),
  "10.1364/optica.606247": [
    {url:"/brief-demo/dual-band-twin-field-figure-s2.png",label:"S2",
      caption:"Optica 补充材料。薄膜铌酸锂芯片显微图，显示电光频梳、编码器、波导交叉和光栅耦合器。",
      captionEn:"Optica supplement. Micrographs show the electro-optic comb, encoder, waveguide crossing and grating coupler.",
      sourceUrl:"https://ndownloader.figshare.com/files/71530456#page=4",
      credit:"Huihong Yuan et al. · Optica 13, 2430–2435 (2026) · Supplement 1",version:"published",license:"by/4.0",method:"pdf_crop"},
    {url:"/brief-demo/dual-band-twin-field-figure-s6.png",label:"S6",
      caption:"Optica 补充材料。偏振反馈与时间同步装置。",
      captionEn:"Optica supplement. Polarization feedback and time synchronization setup.",
      sourceUrl:"https://ndownloader.figshare.com/files/71530456#page=8",
      credit:"Huihong Yuan et al. · Optica 13, 2430–2435 (2026) · Supplement 1",version:"published",license:"by/4.0",method:"pdf_crop"},
  ],
  "10.1103/68f1-cjfk": [
    {url:"/brief-demo/swapped-photon-qkd-figure-1.png",label:"1",
      caption:"单个量子发射器产生两对纠缠光子，经贝尔态测量完成交换，供 Alice 和 Bob 进行密钥分发。",
      captionEn:"A single emitter provides two entangled pairs. A Bell-state measurement swaps entanglement for key distribution between Alice and Bob.",
      sourceUrl:"https://publikationen.bibliothek.kit.edu/1000199020/196100782#page=2",
      credit:"Michele B. Rota et al. · Phys. Rev. Research 8, 043096 (2026) · 10.1103/68f1-cjfk",version:"published",license:"by/4.0",method:"pdf_crop"},
    {url:"/brief-demo/swapped-photon-qkd-figure-3.png",label:"3",
      caption:"纠缠光子源、贝尔态测量和两端偏振测量的实验装置。",
      captionEn:"Experimental setup for the entangled photon source, Bell-state measurement and polarization measurements at both terminals.",
      sourceUrl:"https://publikationen.bibliothek.kit.edu/1000199020/196100782#page=4",
      credit:"Michele B. Rota et al. · Phys. Rev. Research 8, 043096 (2026) · 10.1103/68f1-cjfk",version:"published",license:"by/4.0",method:"pdf_crop"},
  ],
  "10.1103/physrevapplied.22.044013": ([
    ["2","Duan–Kimble 腔原子量子存储的加载方案，包括偏振分束、腔反射和预报探测。","Duan–Kimble cavity-atom memory loading scheme, showing polarization splitting, cavity reflection, and heralding.",2],
    ["3","两条独立原子跃迁及光子、腔模与跃迁频率之间的失谐关系。","Two independent atomic transitions and their detunings from the photon and cavity resonance.",2],
    ["4","腔损耗与原子自发辐射的等效模型。","Effective model of cavity loss and atomic spontaneous emission.",3],
    ["5","共振开关方案与推挽方案的腔反射工作原理。","Cavity reflection in the on–off and push–pull configurations.",7],
    ["6","不同腔损耗下的平均存储加载保真度与预报概率。","Average memory-loading fidelity versus heralding probability for different cavity losses.",8],
    ["7","固定腔损耗下，原子能级间隔对保真度与预报概率的影响。","Fidelity and heralding probability as atomic level separation changes at fixed cavity loss.",9],
    ["8","硅空位色心纳米腔在两种腔损耗条件下的性能。","Performance of a silicon-vacancy nanocavity at two cavity loss rates.",9],
    ["9","低损耗硅空位色心纳米腔中入射光子带宽对加载性能的影响。","Effect of incoming photon bandwidth on memory loading in a low-loss silicon-vacancy nanocavity.",10],
  ] as const).map(([label,caption,captionEn,page])=>({
    url:"/brief-demo/duan-kimble-memory-figure-"+label+".png",label,caption,captionEn,
    sourceUrl:"https://journals.aps.org/prapplied/pdf/10.1103/PhysRevApplied.22.044013#page="+page,
    credit:"Michael G. Raymer, Clark Embleton, and Jeffrey H. Shapiro · Phys. Rev. Applied 22, 044013 (2024) · 10.1103/PhysRevApplied.22.044013",
    version:"published",license:"by/4.0",
  })),
  "10.1038/s41586-022-05434-1": [
    ["1","表面码逻辑量子比特的实现。","Implementing surface code logical qubits."],
    ["2","表面码中的误差检测。","Error detection in the surface code."],
    ["3","距离 3 和距离 5 表面码的逻辑误差率对比。","Logical error rates for the distance-3 and distance-5 surface codes."],
    ["4","面向实用算法的逻辑误差率。","Towards algorithmically relevant error rates."],
  ].map(([label,caption,captionEn])=>({
    url:"/brief-demo/surface-code-scaling-figure-"+label+".png",label,caption,captionEn,
    sourceUrl:"https://www.nature.com/articles/s41586-022-05434-1?error=cookies_not_supported#Fig"+label,
    credit:"Google Quantum AI · Nature 614, 676–681 (2023)",version:"published",license:"by/4.0",
  })),
  "10.1038/s41586-022-04986-6": [
    {url:"/brief-demo/silicon-spin-error-correction-figure-1.png",label:"1",
      caption:"三量子比特相位翻转纠错电路与硅量子点装置。",captionEn:"Three-qubit phase-flip correction and the silicon quantum-dot device.",
      sourceUrl:"https://www.nature.com/articles/s41586-022-04986-6/figures/1",credit:"Kenta Takeda et al.",version:"published",license:"by/4.0"},
    {url:"/brief-demo/silicon-spin-error-correction-figure-2.png",label:"2",
      caption:"三量子比特 GHZ 态的编码和共振驱动 iToffoli 门。",captionEn:"Three-qubit GHZ-state encoding and the resonantly driven iToffoli gate.",
      sourceUrl:"https://www.nature.com/articles/s41586-022-04986-6/figures/2",credit:"Kenta Takeda et al.",version:"published",license:"by/4.0"},
  ],
  "10.1038/s41534-021-00510-2": [
    {url:"/brief-demo/long-lived-transmon-figure-1.png",label:"1",
      caption:"三只 transmon 的弛豫时间测量与拟合。",captionEn:"Measured relaxation times and fits for three transmon qubits.",
      sourceUrl:"https://www.nature.com/articles/s41534-021-00510-2/figures/1",credit:"Chenlu Wang et al.",version:"published",license:"by/4.0"},
    {url:"/brief-demo/long-lived-transmon-figure-4.png",label:"4",
      caption:"封装钽薄膜 transmon 芯片的显微图，标出量子比特、谐振器和测试结构。",captionEn:"Micrograph of the packaged tantalum-film transmon chip with qubits, resonators and test structures.",
      sourceUrl:"https://www.nature.com/articles/s41534-021-00510-2/figures/4",credit:"Chenlu Wang et al.",version:"published",license:"by/4.0"},
  ],
  "10.1088/1361-6382/ae5b1b": [
    {
      "url": "https://content.cld.iop.org/journals/0264-9381/43/22/225023/revision3/cqgae5b1bf1_lr.jpg",
      "label": "1",
      "caption": "不同正则化参数下黑洞度规函数的变化。",
      "captionEn": "Black-hole metric function for different regularization parameters.",
      "sourceUrl": "https://doi.org/10.1088/1361-6382/ae5b1b",
      "credit": "Erdem Sucu et al.",
      "version": "published",
      "license": "by/4.0"
    },
    {
      "url": "https://content.cld.iop.org/journals/0264-9381/43/22/225023/revision3/cqgae5b1bf2_lr.jpg",
      "label": "2",
      "caption": "不同参数下霍金温度随视界半径的变化。",
      "captionEn": "Hawking temperature versus horizon radius.",
      "sourceUrl": "https://doi.org/10.1088/1361-6382/ae5b1b",
      "credit": "Erdem Sucu et al.",
      "version": "published",
      "license": "by/4.0"
    }
  ],
  "10.1007/s10040-026-03211-2": [
    {
      "url": "https://media.springernature.com/full/springer-static/image/art%3A10.1007%2Fs10040-026-03211-2/MediaObjects/10040_2026_3211_Fig1_HTML.png",
      "label": "1",
      "caption": "研究区域和样点分布。",
      "captionEn": "Study area and sampling locations.",
      "sourceUrl": "https://link.springer.com/article/10.1007/s10040-026-03211-2#Fig1",
      "credit": "Karl Johann Holdt et al.",
      "version": "published",
      "license": "by/4.0"
    }
  ],
  "10.1088/2058-9565/aebe5d": [
    {
      "url": "https://content.cld.iop.org/journals/2058-9565/11/4/0450d9/revision2/qstaebe5df1_lr.jpg",
      "label": "1",
      "caption": "对比光谱项和几何项怎样抑制梯度。",
      "captionEn": "Spectral and geometrical mechanisms for gradient suppression.",
      "sourceUrl": "https://doi.org/10.1088/2058-9565/aebe5d",
      "credit": "Fouad Ailabouni et al.",
      "version": "published",
      "license": "by/4.0"
    },
    {
      "url": "https://content.cld.iop.org/journals/2058-9565/11/4/0450d9/revision2/qstaebe5df2_lr.jpg",
      "label": "2",
      "caption": "具有相同动力学李代数的线路，其雅可比矩阵几何仍可不同。",
      "captionEn": "Variational circuits with the same dynamical Lie algebra can have different Jacobian geometry.",
      "sourceUrl": "https://doi.org/10.1088/2058-9565/aebe5d",
      "credit": "Fouad Ailabouni et al.",
      "version": "published",
      "license": "by/4.0"
    }
  ],
  "10.1038/s41534-026-01299-8": [
    {
      "url": "https://media.springernature.com/full/springer-static/image/art%3A10.1038%2Fs41534-026-01299-8/MediaObjects/41534_2026_1299_Fig3_HTML.png",
      "label": "3",
      "caption": "纠缠交换过程示意。",
      "captionEn": "Schematic of entanglement swapping.",
      "sourceUrl": "https://www.nature.com/articles/s41534-026-01299-8/figures/3",
      "credit": "Luca Tavanti",
      "version": "published",
      "license": "by/4.0"
    },
    {
      "url": "https://media.springernature.com/full/springer-static/image/art%3A10.1038%2Fs41534-026-01299-8/MediaObjects/41534_2026_1299_Fig4_HTML.png",
      "label": "4",
      "caption": "迭代纠缠交换方案。",
      "captionEn": "Iterative entanglement swapping scheme.",
      "sourceUrl": "https://www.nature.com/articles/s41534-026-01299-8/figures/4",
      "credit": "Luca Tavanti",
      "version": "published",
      "license": "by/4.0"
    },
    {
      "url": "https://media.springernature.com/full/springer-static/image/art%3A10.1038%2Fs41534-026-01299-8/MediaObjects/41534_2026_1299_Fig5_HTML.png",
      "label": "5",
      "caption": "逐级倍增的纠缠交换方案。",
      "captionEn": "Entanglement swapping with successive doubling.",
      "sourceUrl": "https://www.nature.com/articles/s41534-026-01299-8/figures/5",
      "credit": "Luca Tavanti",
      "version": "published",
      "license": "by/4.0"
    }
  ],
  "10.1038/s41534-022-00558-8": [
    {
      "url": "https://media.springernature.com/full/springer-static/image/art%3A10.1038%2Fs41534-022-00558-8/MediaObjects/41534_2022_558_Fig1_HTML.png",
      "label": "1",
      "caption": "即插即用双场量子密钥分发网络的拓扑。",
      "captionEn": "Topology of a plug-and-play twin-field quantum key distribution network.",
      "sourceUrl": "https://www.nature.com/articles/s41534-022-00558-8/figures/1",
      "credit": "Chang Hoon Park et al.",
      "version": "published",
      "license": "by/4.0"
    },
    {
      "url": "https://media.springernature.com/full/springer-static/image/art%3A10.1038%2Fs41534-022-00558-8/MediaObjects/41534_2022_558_Fig5_HTML.png",
      "label": "5",
      "caption": "双场量子密钥分发网络的完整实验装置。",
      "captionEn": "Full experimental setup for the twin-field quantum key distribution network.",
      "sourceUrl": "https://www.nature.com/articles/s41534-022-00558-8/figures/5",
      "credit": "Chang Hoon Park et al.",
      "version": "published",
      "license": "by/4.0"
    },
    {
      "url": "https://media.springernature.com/full/springer-static/image/art%3A10.1038%2Fs41534-022-00558-8/MediaObjects/41534_2022_558_Fig6_HTML.png",
      "label": "6",
      "caption": "实验中有源器件的时序。",
      "captionEn": "Timing of the active components in the experiment.",
      "sourceUrl": "https://www.nature.com/articles/s41534-022-00558-8/figures/6",
      "credit": "Chang Hoon Park et al.",
      "version": "published",
      "license": "by/4.0"
    }
  ],
  "10.1088/2058-9565/acfe37": [
    {
      "url": "https://content.cld.iop.org/journals/2058-9565/9/1/015003/revision2/qstacfe37f1_hr.jpg",
      "label": "1",
      "caption": "242 公里链路的实验装置，包括纠缠光源、接收端和部署光纤。",
      "captionEn": "Experimental setup for the 242 km link, including the entangled-photon source, receivers and deployed fiber.",
      "sourceUrl": "https://iopscience.iop.org/article/10.1088/2058-9565/acfe37#qstacfe37f1",
      "credit": "Jingyuan Liu et al.",
      "version": "published",
      "license": "by/4.0"
    },
    {
      "url": "https://content.cld.iop.org/journals/2058-9565/9/1/015003/revision2/qstacfe37f2_hr.jpg",
      "label": "2",
      "caption": "传输 242 公里后测得的能量–时间纠缠。",
      "captionEn": "Energy–time entanglement measured after 242 km fiber transmission.",
      "sourceUrl": "https://iopscience.iop.org/article/10.1088/2058-9565/acfe37#qstacfe37f2",
      "credit": "Jingyuan Liu et al.",
      "version": "published",
      "license": "by/4.0"
    }
  ],
  "10.1103/prxquantum.3.020341": [
    {
      "url": "/brief-demo/fitzke-star-qkd-figure-1.png",
      "label": "1",
      "sourceUrl": "https://journals.aps.org/prxquantum/abstract/10.1103/PRXQuantum.3.020341#f1",
      "caption": "基于时隙纠缠的 BBM92 密钥分发原理。",
      "captionEn": "Principle of BBM92 quantum key distribution using time-bin entanglement.",
      "version": "published",
      "license": "by/4.0",
      "credit": "Erik Fitzke et al."
    },
    {
      "url": "/brief-demo/fitzke-star-qkd-figure-2.png",
      "label": "2",
      "sourceUrl": "https://journals.aps.org/prxquantum/abstract/10.1103/PRXQuantum.3.020341#f2",
      "caption": "四用户星形网络的实验装置，展示光子对产生、波分解复用和各节点的接收模块。",
      "captionEn": "Four-user star-network setup showing photon-pair generation, wavelength demultiplexing and the receiving modules.",
      "version": "published",
      "license": "by/4.0",
      "credit": "Erik Fitzke et al."
    },
    {
      "url": "/brief-demo/fitzke-star-qkd-figure-3.png",
      "label": "3",
      "sourceUrl": "https://journals.aps.org/prxquantum/abstract/10.1103/PRXQuantum.3.020341#f3",
      "caption": "光子经 10.5 公里光纤后的到达时间直方图。",
      "captionEn": "Photon arrival-time histogram after transmission through 10.5 km of fiber.",
      "version": "published",
      "license": "by/4.0",
      "credit": "Erik Fitzke et al."
    },
    {
      "url": "/brief-demo/fitzke-star-qkd-figure-4.png",
      "label": "4",
      "sourceUrl": "https://journals.aps.org/prxquantum/abstract/10.1103/PRXQuantum.3.020341#f4",
      "caption": "两组用户同时交换密钥时的误码率和密钥率。",
      "captionEn": "Error rates and key rates for two simultaneous user pairs.",
      "version": "published",
      "license": "by/4.0",
      "credit": "Erik Fitzke et al."
    },
    {
      "url": "/brief-demo/fitzke-star-qkd-figure-5.png",
      "label": "5",
      "sourceUrl": "https://journals.aps.org/prxquantum/abstract/10.1103/PRXQuantum.3.020341#f5",
      "caption": "经光纤盘同时分发密钥时的长期稳定性。",
      "captionEn": "Long-term stability of simultaneous key distribution over fiber spools.",
      "version": "published",
      "license": "by/4.0",
      "credit": "Erik Fitzke et al."
    },
    {
      "url": "/brief-demo/fitzke-star-qkd-figure-6.png",
      "label": "6",
      "sourceUrl": "https://journals.aps.org/prxquantum/abstract/10.1103/PRXQuantum.3.020341#f6",
      "caption": "不同波分信道对在 60.5 公里光纤上的表现。",
      "captionEn": "Performance of different wavelength channel pairs over 60.5 km of fiber.",
      "version": "published",
      "license": "by/4.0",
      "credit": "Erik Fitzke et al."
    },
    {
      "url": "/brief-demo/fitzke-star-qkd-figure-7.png",
      "label": "7",
      "sourceUrl": "https://journals.aps.org/prxquantum/abstract/10.1103/PRXQuantum.3.020341#f7",
      "caption": "四个用户的各个配对在不同链路长度下的误码率和筛选后密钥率。",
      "captionEn": "Error rates and sifted key rates for each pair of four users at different link lengths.",
      "version": "published",
      "license": "by/4.0",
      "credit": "Erik Fitzke et al."
    },
    {
      "url": "/brief-demo/fitzke-star-qkd-figure-9.png",
      "label": "9",
      "sourceUrl": "https://journals.aps.org/prxquantum/abstract/10.1103/PRXQuantum.3.020341#f9",
      "caption": "部署光纤现场测试的误码率与安全密钥率。",
      "captionEn": "Error and secret key rates from the deployed-fiber field trial.",
      "version": "published",
      "license": "by/4.0",
      "credit": "Erik Fitzke et al."
    }
  ]
};
