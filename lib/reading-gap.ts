export type ReadingGap = {zh:string;en:string};

const missing = new Map<string,ReadingGap>([
  ["No evidence for randomized block iteration",{
    zh:"请核对迭代是否从随机向量块开始。",en:"Check whether the iteration starts from a random block of vectors."}],
  ["Missing a demonstrated relative error bound or convergence result",{
    zh:"请核对定理中的误差界或收敛保证及其成立条件。",en:"Check the error or convergence guarantee and its assumptions in the theorem."}],
  ["No evidence for the requested tree-ring proxy",{
    zh:"请核对重建使用的树轮指标，以及它是否只用于比较。",en:"Check which tree-ring measurements enter the reconstruction and which are used only for comparison."}],
  ["No evidence for reconstructed summer temperatures",{
    zh:"请核对作者重建的气温对应哪个季节。",en:"Check which season the reconstructed temperatures represent."}],
  ["Missing evidence for the requested reconstruction interval",{
    zh:"请核对重建结果的起止年份是否覆盖所需时段。树轮年表和校准期可能不同。",en:"Check whether the reconstruction covers the requested dates. The tree-ring series and calibration may cover different years."}],
  ["No evidence for the requested reconstruction months",{
    zh:"请核对重建结果覆盖的月份，区分重建目标和校准所用的月份。",en:"Check the months covered by the reconstructed temperatures separately from those used for calibration."}],
  ["The reconstruction covers a different hemisphere",{
    zh:"请核对重建区域是否属于所需的半球。",en:"Check whether the reconstruction covers the requested hemisphere."}],
  ["The stated logical lifetime or relative improvement is not supported",{
    zh:"请区分逻辑寿命、物理比特寿命和相对提升，核对实测数值及单位。",en:"Check the measured units and values for logical lifetime, physical lifetime and relative improvement separately."}],
  ["Missing a measured comparison after physical error correction",{
    zh:"请核对存储装置、纠错方式和逻辑寿命或错误率的实测对照。",en:"Check the storage device, correction procedure and measured comparison of logical lifetime or error rate."}],
  ["Missing evidence for the requested matrix factorization or deterministic algorithm",{
    zh:"请核对算法是否使用随机步骤，以及定理给出的是精确分解还是近似保证。",en:"Check for random steps and whether the theorem guarantees exact factorization or an approximation."}],
  ["Missing a bound on the requested side of the delivery problem",{
    zh:"请核对传输负载的证明方向，区分可达界和逆界。",en:"Check which delivery bound the authors prove, achievability or a converse."}],
  ["Missing a shared-link worst-case delivery guarantee",{
    zh:"请核对共享链路假设，以及最坏情况传输负载的证明。",en:"Check the shared-link assumptions and the proof of the worst-case delivery bound."}],
  ["Cited results do not establish the requested detection or its significance",{
    zh:"请核对检测对象与对应的显著性。",en:"Match each detection to its reported significance."}],
  ["No cited measurement satisfies the requested significance",{
    zh:"请核对实测显著性是否达到要求。",en:"Check whether the measured significance reaches the requested threshold."}],
  ["The cited results do not document the requested training and evaluation separation",{
    zh:"请核对测试样本是否也用于训练。",en:"Check whether the evaluation samples were also used in training."}]
]);

// Only return fixed, user-facing explanations. Do not echo model text,
// search instructions, unverified claims or internal diagnostics.
export function readingGap(paper:{verificationStatus:string; verificationJson:string}):ReadingGap|undefined {
  if(paper.verificationStatus!=="degraded")return;
  try {
    const report=JSON.parse(paper.verificationJson);
    const hold=report?.publicationHold?.reason;
    if(hold==="notice")return {zh:"此条目带有撤稿或撤回通知标记，请核对出版方公告。",
      en:"This entry is flagged as a retraction or withdrawal notice. Check the publisher’s announcement."};
    if(hold==="withdrawal"||hold==="retraction")return {
      zh:"文献来源标注了撤稿或撤回，请在引用前核对出版方公告。",
      en:"A source flags a retraction or withdrawal. Check the publisher’s notice before citing."};
    const scope=report?.scopeEvidence;
    if(scope?.passed===false){
      if(Array.isArray(scope.failures))for(const issue of scope.failures){
        if(typeof issue!=="string") continue;
        const reason=issue.replace(/^Criterion \d+: /u,"");
        const check=missing.get(reason);
        if(check)return check;
        if(/^Missing evidence for a reconstruction spanning \d+ years$/.test(reason))return {
          zh:"请核对气温重建的起止年份，区分重建期、树轮序列长度与校准期。",
          en:"Check the reconstruction dates separately from the tree-ring chronology and the calibration period."};
      }
      return {zh:"现有引文不足以核实全部研究条件，请对照原文。",en:"The saved passages do not establish every research criterion. Check the original paper."};
    }
    if(report?.status==="degraded"||report?.preflight?.ready===false)return {
      zh:"现有材料不足以核实推荐理由，请直接查阅原文。",en:"The available evidence does not verify the proposed reading. Check the original paper."};
  }catch{ /* Historical records can be incomplete. */ }
}
