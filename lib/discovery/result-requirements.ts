import { established, sentences } from "./statement-context.ts";

const matrix=/\b(?:matri(?:x|ces)|svd|singular[- ]value|factorization|factorisation|eigenvalues?|low[- ]rank|krylov)\b|矩阵|低秩|奇异值|特征值/iu;
const deterministic=/\bdeterministic(?:ally)?\b|确定性/iu;
const random=/\b(?:randomi[sz]ed|stochastic|probabilistic)\b|随机|概率性/iu;
const exact=/\b(?:exact(?:ly)? (?:[a-z-]+ ){0,3}(?:factori[sz](?:ation|es?)|decompos(?:ition|es?)|svd|singular[- ]value decomposition)|(?:factori[sz](?:ation|es?)|decompos(?:ition|es?)) (?:is |the matrix )?exact(?:ly)?)\b|(?:精确|准确无误|无误差)(?:的)?(?:低秩|矩阵|奇异值|SVD){0,2}(?:分解|SVD)|(?:矩阵|奇异值)分解.{0,4}精确/iu;
const approximate=/\bapproximat\w*|近似/iu;
const alternative=/\bor\b|或/iu;
const method=/\b(?:algorithms?|methods?|approach|procedure|scheme|iteration|svd|factori[sz]\w*|decompos\w*)\b|算法|方法|过程|分解/iu;
const disallowed=/\b(?:aim\w*|goal|assume[ds]?|hope\w*|targeting|not|neither|cannot|without|never|past|prior|previous|baseline|unlike|existing|standard|other algorithms?|would|if|whether|instead of|rather than)\b|并非|并未|无法|不能|不(?:是|涉及|保证)|非确定性|而非|尝试|目标|假设|既有|已有|前人|对照|此前|是否/iu;

// A probabilistic error bound is not an exact decomposition. Keep the
// modifiers attached to the same algorithm, not to a comparison baseline.
export function missingMatrixGuarantee(request:string, facts:string) {
  if (!matrix.test(request)) return false;
  const needsExact=exact.test(request) && !(alternative.test(request)&&approximate.test(request));
  const needsDeterminism=deterministic.test(request) && method.test(request) &&
    !(alternative.test(request)&&random.test(request));
  if (!needsExact && !needsDeterminism) return false;
  return !sentences(facts).flatMap(s=>s.split(/\b(?:but|whereas|while)\b|[；;]|但是|然而/iu))
    .some(s=>established(s) && !disallowed.test(s) && method.test(s)
      && (!needsDeterminism || deterministic.test(s) && !random.test(s))
      && (!needsExact || exact.test(s) && !/\b(?:near|almost|approximately|inexact)\b|接近|几乎/iu.test(s)));
}

const deliveryMetric=/\b(?:(?:transmission|delivery|broadcast|communication|peak|worst[- ]case)(?:[- ](?:transmission|delivery|broadcast|communication))?[- ](?:rate|load|cost)|(?:rate|load)[- ]memory|memory[- ](?:rate|load))\b|(?:最坏(?:情况|情形)?|峰值|广播|传输|交付)(?:传输|交付)?(?:负载|速率|开销)/iu;
const converse=/\b(?:converse|lower[- ]bound(?:s|ed)?|outer[- ]bound(?:s)?)\b|逆界|下界|外界/iu;
const achievable=/\b(?:achievable|achievability|upper[- ]bound(?:s|ed)?|inner[- ]bounds?)\b|可达(?:性)?界|上界|内界/iu;
const optimalPoints=/\boptimal (?:load[- ]memory|memory[- ]load|rate[- ]memory|memory[- ]rate)(?: trade[- ]?off)? points? (?:is|are|equals?)\b[^;]{0,140}=/iu;
const known=/\b(?:known|existing|classical|previous|baseline|prior|their|reported|matching the|matches (?:a|the)|follows? from)\b|已有|先前|前人|引用|匹配(?:了)?已知/iu;

// "Order optimal" can be a construction compared against a prior bound.
// Neither a metric definition nor an achieved load proves a new converse.
export function missingDeliveryBound(request:string,results:()=>string[]) {
  if (!deliveryMetric.test(request)) return false;
  const lower=converse.test(request), upper=achievable.test(request);
  if (!lower&&!upper) return false;
  const statements=results().flatMap(s=>s.split(/\b(?:but|whereas|while)\b|[；;]|但是|然而/iu))
    .map(s=>s.split(/\b(?:than (?:the )?(?:earlier|existing|known|previous)|and compare (?:with|against)|compared (?:to|with))\b/iu)[0])
    .filter(s=>deliveryMetric.test(s) && !known.test(s) && established(s) &&
      !/\b(?:cannot|without|not|goal|unproved|open problem|assuming|would|whether|rather than|instead of)\b|^\s*if\b|并非|并未|目标|无法|假设|而非|是否/iu.test(s));
  const hasConverse=statements.some(s=>converse.test(s)
    && !/\b(?:an? |the )?(?:delay|subpacketization|memory|storage|time|complexity)[- ]lower[- ]bound|lower bound (?:on|for) (?:the )?(?:number|size|storage|memory|time|delay|subpacketization)\b|(?:时延|复杂度|子分包数|内存)(?:的)?下界/iu.test(s));
  const hasConstruction=statements.some(s=>achievable.test(s) || optimalPoints.test(s) ||
    /\b(?:achieve[sd]?|attains?|at most|obtain(?:s|ed)? (?:an? |the )?(?:improved |new )?(?:scheme|code))\b|达到了?|实现了?|至多/iu.test(s));
  if (lower&&upper&&alternative.test(request)) return !(hasConverse||hasConstruction);
  return lower&&!hasConverse || upper&&!hasConstruction;
}
