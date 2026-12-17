// Use the original publisher PNGs only where the figure is covered by CC BY 4.0.
function figure(article, label, file, width, height, credit, alt, altEn) {
  return { image: {
    file, width, height, alt, altEn, credit, label,
    source: `https://www.nature.com/articles/${article}/figures/${label}`,
  } };
}

export const quantumExperimentFigures = {
  'transnational-entangled-link': figure('s41467-022-33919-0', '2', 'transnational-entanglement-figure-2.png', 1994, 568, 'Neumann et al.',
    '跨境链路运行期间的量子比特误码率与光子符合计数。', 'Quantum bit error rate and photon coincidences during the transnational link run.'),
  'multiplexed-atom-photon-delivery': figure('s41467-024-54691-3', '2', 'multiplexed-atom-photon-figure-2.png', 1997, 1091, 'Zhang et al.',
    '实验装置将 70 个存储单元与 4 个出射方向组合为 280 个模式。', 'The setup combines 70 memory cells and four emission directions into 280 modes.'),
  'multiplexed-photonic-routing': figure('s41566-025-01806-x', '1', 'multiplexed-routing-figure-1.png', 1835, 857, 'Herrera Valencia et al.',
    '两组四用户网络之间的八模式光子路由。', 'Eight-mode photonic routing between two four-user networks.'),
  'nanophotonic-telecom-memory': figure('s41586-024-07252-z', '1', 'telecom-siv-memory-figure-1.png', 2146, 960, 'Knaut et al.',
    '金刚石硅空位自旋存储节点与电信光纤的连接。', 'Diamond silicon-vacancy spin-memory nodes connected to a telecom fiber link.'),
  'single-atom-telecom-fibre': figure('s41586-022-04764-4', '1', 'single-atom-telecom-figure-1.png', 2117, 638, 'van Leent et al.',
    '两个单原子存储节点通过频率转换和中央贝尔态测量分发纠缠。', 'Two single-atom memory nodes distribute entanglement using frequency conversion and a central Bell-state measurement.'),
  'hybrid-dot-teleportation': {
    // Fig. 1 includes a third-party map. Link to the complete setup at the publisher.
    linkedFigures: [{label:'1',sourceUrl:'https://www.nature.com/articles/s41467-025-65911-9/figures/1'}],
    publisherFigures: [
      ['4','不同符合时间窗下的传态保真度，比较纯光纤与混合链路。','Teleportation fidelity for different coincidence windows, comparing the fiber-only and hybrid links.'],
      ['2','量子点光源的低温装置、发射谱、能量调谐与两光子干涉。','Cryogenic setup, emission spectra, energy tuning, and two-photon interference of the quantum-dot sources.'],
      ['3','量子态传输的理论保真度与实验测得的过程矩阵。','Theoretical state teleportation fidelity and experimental process matrices.'],
    ].map(([label,caption,captionEn])=>({
      url: `https://media.springernature.com/full/springer-static/image/art%3A10.1038%2Fs41467-025-65911-9/MediaObjects/41467_2025_65911_Fig${label}_HTML.png`,
      sourceUrl: `https://www.nature.com/articles/s41467-025-65911-9/figures/${label}`,
      label, credit: 'Laneve et al.', license: 'by-nc-nd/4.0',
      caption,captionEn,
    })),
  },
  'field-twin-field-qkd': { figureSource: 'https://www.repository.cam.ac.uk/handle/1810/383885', sourceNote: 'reuse' },
  'metro-bell-repeater': { figureSource: 'https://arxiv.org/html/2508.17940v2#S0.F1', sourceNote: 'reuse' },
  'fibre-franson-clock': { figureSource: 'https://arxiv.org/html/2602.21483v1#S2.F1', sourceNote: 'reuse' },
  'daytime-free-space-time-transfer': { figureSource: 'https://arxiv.org/html/2307.07371v2#S0.F1', sourceNote: 'reuse' },
  'two-way-dispersion-time-transfer': { figureSource: 'https://arxiv.org/html/1812.10077v2#S2.F1', sourceNote: 'reuse' },
};
