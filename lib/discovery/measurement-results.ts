// Keep studies of feasibility eligible when feasibility is the question.
export function requestsMeasurement(text:string) {
  return /\b(?:observational (?:[a-z-]+ ){0,4}(?:measurements?|evidence|data|results?|constraints?|studies|study)|observations? of|observed|measured|detected|(?:empirical|direct|actual) (?:measurements?|detection|observations?)|measurements? (?:of|from))\b|实测|实验证实|实际观测|观测(?:到|数据|结果)|测得|探测到|检出/iu.test(text)
    && !/\b(?:can|could|might|may)\b[^.!?;]{0,140}\bbe (?:\w+ ){0,2}(?:measured|observed|detected)\b|\b(?:feasibility (?:of|study)|how (?:can|could|to (?:measure|detect|observe)))\b|能否|能不能|如何测量|是否可以|可行性/iu.test(text);
}

// A method that could detect a signal is not itself a detection.
export function measurementCapability(sentence:string) {
  const prerequisite = /^(?:in order )?to (?:demonstrate|show|claim|establish|confirm|detect|measure)\b[^.;]{0,200}\b(?:observations?|data|we|measurements?|experiment\w*) (?:must|would have to|need to)\b|为(?:证明|确认|测量|探测).{1,60}(?:需(?:要)?|必须)/iu;
  return (prerequisite.test(sentence.trim()) || /\b(?:can|could|may|might|would) (?:(?:only|also|potentially|still|in principle|easily|accurately) )?be (?:\w+ ){0,2}(?:measured|observed|detected)\b|(?:可以|有望|可能|能被)(?:被|直接|通过.{1,16})?(?:测量|测得|观测到|探测到|检出)/iu.test(sentence))
    && !/\b(?:we|our (?:team|study)|the authors) (?:also |directly |have |experimentally ){0,4}(?:(?:measure|observe)[ds]?|detect(?:ed|s)?)\b|\b(?:was|were|has been|have been) (?:directly )?(?:detected|observed|measured)\b|(?:我们|本(?:研究|文))(?:也|已经|已|直接)*(?:测得|观测到|探测到|检出)/iu.test(sentence);
}

// The authors must also report a completed measurement themselves.
export function ownMeasurement(sentence:string) {
  return /\b(?:we|our (?:analysis|results?|measurements?|data|observations?|study)) (?:have |also |directly |now |independently |experimentally |first ){0,4}(?:(?:(?:observe|measure)[ds]?|(?:detect|confirm)(?:ed|s)?)\b|(?:report(?:ed|s)?|provide[sd]?|finds?|found|show(?:s|ed)?) (?:\w+ ){0,4}(?:evidence|measurements?|detection|observations?)\b)|(?:我们|本研究|本文)(?:还|也|已|直接|首次)*(?:实测|测得|探测到|观测到|检出)/iu.test(sentence)
    && !/\b(?:simulat\w*|synthetic|mocks?|forecast\w*|no|lack|absence|not|future|bias|tentative|candidate|prior|previous|possibility|feasibility|uncertain)\b|仿真|模拟|尚未|缺乏|合成数据|预测/iu.test(sentence);
}

// Explaining previously reported findings does not report a new observation.
export function describesWorkOfOthers(sentence:string) {
  return /^(?:\s*we (?:explain|review|summari[sz]e|answer|address|discuss) (?:the |some |frequently asked ){0,3}(?:questions?|literature|prior (?:measurements?|findings)|previous (?:measurements?|findings))\b|(?:本文|我们)(?:介绍|总结|回顾|解答)(?:先前|以往|已有|常见问题))/iu.test(sentence);
}
