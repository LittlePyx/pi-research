// A graph-level split cannot be inferred from node holdout, the number
// of graphs, or their sizes. Look for an explicit split and evaluation
// together in the cited statement.
const unseen=/训练(?:期间|时|中)?(?:完全|从)?未(?:曾)?(?:见(?:过)?|看(?:到)?|出现)(?:的)?|\b(?:previously |completely )?unseen |\bnot (?:seen|present|used) (?:at|during|in|for) training\b/iu;
const englishGraphs=/\b(?:unseen|held[- ]out|holdout) (?:(?:test|random|scale-free|synthetic|real-world|target|citation) ){0,2}graphs?\b(?![- ](?:nodes?|edges?|links?|class(?:es|ification)|data(?:sets?)?|vertices|features?|labels?|embeddings?|samples?|tasks?|splits?)\b)/iu;
const afterGraphs=/\bgraphs? (?:(?:that |which )?(?:are |were |remain )?)?(?:(?:entirely |completely |previously )?(?:unseen|unobserved)|not (?:seen|present|used) (?:at|during|in|for) training|held[- ]out|excluded from training)\b/iu;
const chineseGraphs=/(?:(?:未(?:曾)?(?:见(?:过)?|看(?:到)?|出现)|留出|未(?:参与|用于)训练|训练集?(?:之|以)外)(?:的)?(?:整张|测试|新)?图|(?:整张)?图未(?:参与|用于)训练)(?!像|形|片|标|[中上]的?(?:新|未见)?(?:边|节点))/iu;
const evaluation=/\b(?:test(?:s|ed)? (?:our |the |a |on |using |it )|test(?:ing)? (?:accuracy|error|results?|performance|score)|evaluat(?:e[sd]?|ion (?:was |is )?(?:performed|conducted))|assess(?:ed)?|validat(?:e[ds]?)|(?:measure[ds]?|report(?:ed)?|achiev(?:e|ed|es)) [^.;]{0,36}?(?:accuracy|scores?|error|results?|performance|precision|recall|f1))\b|评估|测试(?:了|结果|误差|准确率)|验证了|取得了/iu;
const noEvaluation=/\b(?:not|never|cannot|can['’]t|unable to) (?:tested|evaluated|assessed|applied|validate|evaluate|test)|\b(?:lack|without|no) (?:an? )?(?:evaluation|validation|tests?|testing)|\byet to be (?:tested|evaluated|assessed)|\b(?:hyperparameters?|model selection|training data only|open problem)\b|未曾在|没有在|未在|未对|调参/iu;
const intention=/\b(?:(?:plan|intend|aim|propose|hope|need|designed|want|applicable) to|(?:goal|objective)s? (?:of|is|are)|discuss|proposed|motivating|(?:can|should) (?:be )?(?:tested|evaluated|used|test|evaluate)|tasks? where|suitable for|capable of|too costly|later work|leaving|would|will)\b|讨论|计划|打算|未来|目标是/iu;
const excluded=/\b(?:instead of|rather than|not|never|except|excluding) (?:on |using |the |any |entirely |previously |completely )*$|(?:而非|并非|未在|不是)(?:在)?$/iu;
const performance=/实测|实验|评估|测试|验证|性能|\b(?:test(?:s|ed|ing)?|evaluat\w*|experiments?|empirical|performance|accuracy)\b/iu;

function graphTarget(s:string) {
  return englishGraphs.exec(s)||afterGraphs.exec(s)||chineseGraphs.exec(s);
}

export function asksForHeldOutGraphs(scope:string) {
  return Boolean(graphTarget(scope));
}

// Reject an explicitly different benchmark. An unlabelled assessment
// still needs the reviewer's evidence for the requested prediction task.
function conflictsWithTask(scope:string,statement:string) {
 const nodeTask=/节点分类|node[- ]classification/iu;
 const linkTask=/链路预测|边预测|(?:link|edge)[- ]prediction/iu;
 const graphTask=/图分类|graph[- ]classification/iu;
 const tasks=[nodeTask,linkTask,graphTask];
 const requested=tasks.filter(pattern=>pattern.test(scope));
 return requested.length>0&&tasks.some(pattern=>pattern.test(statement))&&!requested.some(pattern=>pattern.test(statement));
}

export function supportsEvaluationSplit(scope:string,proof:string[],requireTest=performance.test(scope)) {
  const needsGraph=asksForHeldOutGraphs(scope);
  if(!needsGraph&&(!unseen.test(scope)||!/训练|归纳式|held[- ]out|inductive|train(?:ing|ed)?|test (?:data|set|graphs?)/iu.test(scope)))return true;
  return proof.some(row=>{
    if(noEvaluation.test(row)||intention.test(row)||conflictsWithTask(scope,row))return false;
    const target=needsGraph?graphTarget(row):unseen.exec(row)||/\bheld[- ]out\b/iu.exec(row);
    if(!target||excluded.test(row.slice(0,target.index)))return false;
    const test=evaluation.exec(row);
    if(!test) {
      // A generalization claim only answers a question about the claim.
      return needsGraph&&!requireTest&&/泛化|推广|generali[sz]/iu.test(scope)&&
        /\b(?:our (?:model|method|network)|we) generaliz(?:e|es|ed) to (?:completely |previously )?unseen graphs?\b/iu.test(row);
    }
    const connection=row.slice(Math.min(test.index,target.index),Math.max(test.index,target.index));
    return connection.length<=150&&!/\b(?:discuss|propose|motivat\w*|might|could|possible|for future|aim|intend|plan|would|will)\b|讨论|计划/iu.test(connection);
  });
}
