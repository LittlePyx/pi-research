// Use the original publisher PNGs only where the figure is covered by CC BY 4.0.
function figure(article, label, file, width, height, credit, alt, altEn) {
  return { image: {
    file, width, height, alt, altEn, credit, label,
    source: `https://www.nature.com/articles/${article}/figures/${label}`,
  } };
}

function diagram(source, label, labels, labelsEn, caption, captionEn) {
  return { figureGuide: { source, label, labels, labelsEn, caption, captionEn } };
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
  'hybrid-dot-teleportation': diagram('https://www.nature.com/articles/s41467-025-65911-9/figures/1', '1',
    ['量子点 1 制备偏振态', '经 15 米光纤到贝尔态测量节点', '纠缠光子经 270 米自由空间到接收端'],
    ['Quantum dot 1 prepares the polarization state', '15 m fiber to the Bell-state measurement node', 'Entangled photon travels 270 m through free space'],
    '按原文图 1 的三个节点读：先看在哪里制备，再看在哪里测量，以及哪个光子飞向接收端。',
    'Follow the three nodes in Figure 1 to locate state preparation, the measurement, and the photon delivered to the receiver.'),
  'field-twin-field-qkd': diagram('https://www.nature.com/articles/s41586-025-08801-w/figures/1', '1',
    ['法兰克福与凯尔两端发射', '分别通过两段光纤传输', '在基尔希费尔德中间站探测'],
    ['Frankfurt and Kehl transmit', 'Signals travel over separate fiber spans', 'Kirchfeld detects at the intermediate station'],
    '两个发射端各自把信号送往中间站。对照原图区分量子信号光纤与经典同步光纤。',
    'Both transmitters send to the middle station. The original figure distinguishes quantum-signal fibers from classical synchronization fibers.'),
  'metro-bell-repeater': diagram('https://arxiv.org/html/2508.17940v2#S0.F1', '1',
    ['两端各设一个量子存储节点', '光子分别经过 7.9 与 9.9 公里光纤', '中间站执行贝尔态测量'],
    ['Two quantum-memory nodes', 'Photons travel over 7.9 and 9.9 km fibers', 'Central station measures the Bell state'],
    '原文把两个存储节点的直线距离和到中间站的光纤长度分别报告。',
    'The paper reports the straight-line distance between the memories separately from the fiber lengths to the middle station.'),
  'fibre-franson-clock': diagram('https://arxiv.org/html/2602.21483v1#S3.F5', '5',
    ['发射端制备光子并提供经典时钟', '量子光与时钟信号同传 50 公里', '接收端分离信号并探测'],
    ['Prepare photons and provide a classical clock', 'Transmit photons and clock over the same 50 km fiber', 'Separate signals and detect at the receiver'],
    '对照原图，分别追踪 1310 nm 经典时钟和 1575 nm 量子光，注意本地另一路光子的探测。',
    'Trace the 1310 nm classical clock and 1575 nm quantum light separately, and look for the other photon detected locally.'),
  'daytime-free-space-time-transfer': diagram('https://arxiv.org/html/2307.07371v2#S0.F1', '1',
    ['实验端模拟卫星站', '双向光信号经过 1.6 公里自由空间', '两端通过经典信道交换时间标签'],
    ['One lab station models a satellite', 'Two-way optical signals cross a 1.6 km free-space link', 'Stations exchange timestamps over a classical channel'],
    '原图画的是地面链路。卫星运动在软件中模拟。',
    'The figure shows a ground link. Satellite motion is simulated in software.'),
  'two-way-dispersion-time-transfer': diagram('https://arxiv.org/html/1812.10077v2#S2.F1', '1',
    ['两端制备频率纠缠光子对', '信号光沿最多 20 公里光纤双向传输', '闲频光经色散补偿后在本地探测'],
    ['Prepare frequency-entangled photon pairs at both ends', 'Send signal photons both ways over up to 20 km of fiber', 'Detect idler photons locally after dispersion compensation'],
    '按原图区分远端传输与本地补偿，再查看补偿前后的双向符合峰。',
    'Trace remote transmission and local compensation before comparing the two-way coincidence peaks.'),
};
