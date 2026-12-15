import assert from "node:assert/strict";
import test from "node:test";
import {missingLifetimeResult as missing} from "../lib/discovery/lifetime-result.ts";

const examples=[
  [
    "要求实测逻辑存储寿命至少达到 100 毫秒。",
    [
      "We measured a logical lifetime of 120 ms.",
      "We report a logical qubit lifetime of 0.1 seconds.",
      "Our measured logical storage lifetime is 102000 μs.",
      "The measured lifetime of the logical qubit was 0.13 seconds.",
      "The logical lifetime increased from 92 ms to 117 ms.",
      "We obtained a 102-ms logical lifetime.",
      "我们测得纠错后的逻辑寿命为0.1秒。",
      "该逻辑存储寿命超过一百毫秒。",
      "We measure a logical lifetime of 110 ± 3 ms.",
      "We measure a logical lifetime of at least 100 milliseconds.",
      "The measured logical lifetime was 0.107 s.",
      "The physical lifetime is 28 ms and the logical lifetime is 122 ms.",
      "The measured logical lifetime is 105±5 ms.",
      "The measured logical lifetime is 110 ms ± 5 ms.",
      "We report a logical lifetime of 0.1 s (100 ms).",
      "We measure an encoded lifetime of 102 ms for the logical qubit.",
      "Our lower bound on the logical lifetime is 135 ms.",
      "我们测得逻辑寿命的下限为一百二十毫秒。",
      "The logical lifetime is 101 ms ± 1000 μs."
    ],
    [
      "We measure a logical lifetime of 99.9 ms.",
      "We demonstrate a logical qubit beyond the photon-lifetime limit by about 5%.",
      "The logical lifetime is 130 μs.",
      "The physical qubit lifetime is 0.15 s.",
      "We measured a logical lifetime of at most 120 ms.",
      "We previously measured a logical lifetime of 120 ms.",
      "Our target is a logical lifetime of 120 ms.",
      "We measure a logical lifetime of 80 ms using a 120 ms pulse.",
      "We measured physical lifetime of 120 ms and a logical lifetime of 28 ms.",
      "We measured a logical lifetime of 40 ms, compared with 0.2 s for the uncorrected state.",
      "The logical lifetime changed from 120 ms to 87 ms.",
      "The logical lifetime of 102 ± 5 ms was measured.",
      "Our simulation gives a logical lifetime of 230 ms.",
      "Our logical lifetime increases by 105 ms.",
      "我们测得逻辑寿命为50毫秒，物理比特寿命达到120毫秒。",
      "逻辑寿命没有达到毫秒量级，延迟为150毫秒。",
      "The logical lifetime is less than 110 ms.",
      "Our measured logical lifetime of 101 ms ± 6 ms.",
      "Our measured logical lifetime of 90–125 ms.",
      "The logical lifetime is in the range of 80 to 120 ms.",
      "The logical lifetime is about 0.1 s.",
      "The logical lifetime never exceeded 125 ms.",
      "We aim for a 200 ms logical lifetime.",
      "The logical lifetime and measurement time are 21 ms and 119 ms.",
      "The logical lifetime is small, and another experiment took 150 ms.",
      "The logical lifetime trial lasted 300 ms.",
      "Compared with a 130 ms logical lifetime in the earlier work, ours lasted 70 ms.",
      "Our 105 ms gate is longer than the logical lifetime.",
      "The logical lifetime can reach 120 ms in theory.",
      "We found no evidence for a logical lifetime of 130 ms.",
      "逻辑寿命未超过120毫秒。",
      "The logical lifetime has an upper bound of 120 ms.",
      "The logical lifetime is limited to 130 ms.",
      "我们测得逻辑寿命的上限为一百二十毫秒。",
      "The logical lifetime is 101 ms ± 1200 μs.",
      "Our measured logical lifetime is 0.099999999999999999 seconds."
    ]
  ],
  [
    "Require a logical qubit lifetime above 100 ms.",
    [
      "We measured a logical lifetime exceeding 0.10001 s.",
      "We measured a logical lifetime of 100.01 ms."
    ],
    [
      "We measured a logical lifetime of 100 ms.",
      "The logical lifetime was at least 100 ms.",
      "We obtained a logical lifetime of 0.1 s."
    ]
  ],
  [
    "要求纠错后逻辑寿命至少提高 20%。",
    [
      "The logical lifetime increased by 21%.",
      "We demonstrate a 20% improvement in logical lifetime.",
      "实验表明，纠错后逻辑寿命提高了25%。",
      "The logical lifetime is 25% longer.",
      "我们的逻辑寿命提升了百分之二十。",
      "The logical lifetime is improved by 22 percent."
    ],
    [
      "The logical lifetime increased by 5%.",
      "The logical lifetime decreased by 35%.",
      "The logical lifetime increased to 20 ms.",
      "We increased the logical lifetime and measured a fidelity of 95%.",
      "The logical lifetime increased in 80% of trials.",
      "In 40% of the measurements the logical lifetime increased.",
      "The logical lifetime improves as a result of 30% more cycles.",
      "The logical lifetime is improved to 25% of its original value.",
      "我们把保真度提高了30%，逻辑寿命不变。"
    ]
  ],
  [
    "Require a logical memory lifetime of at least 90 μs.",
    [
      "Our measured logical lifetime was 0.09 ms.",
      "The measured logical lifetime was \\(105\\,\\mu \\mathrm{s}\\)."
    ],
    [
      "The measured logical lifetime was 90 ns.",
      "The estimated photon lifetime is 120 μs."
    ]
  ],
  [
    "要求实测逻辑寿命达到一百毫秒。",
    [
      "The measured logical lifetime is 0.12 seconds.",
      "The logical lifetime increased from 50 to 120 ms."
    ],
    [
      "We measured a logical lifetime of 17 ms.",
      "Our measured logical lifetime is 120 μs."
    ]
  ]
];
for(const [request,supporting,insufficient] of examples) {
  test("logical lifetime, units and magnitude for "+request,()=>{
    for(const quote of supporting) assert.equal(missing(request,[quote]),false,quote);
    for(const quote of insufficient) assert.equal(missing(request,[quote]),true,quote);
  });
}

test("separate requested results cannot be substituted for one another",()=>{
  const claim="要求逻辑寿命至少达到100毫秒且提升至少百分之二十。";
  const duration="The measured logical lifetime was 110 ms.";
  const gain="We demonstrate a 21% improvement in logical lifetime.";
  for(const part of [duration,gain]){
    assert.ok(missing(claim,[part]));
    assert.equal(missing(claim.replace("且","或"),[part]),false);
  }
  assert.equal(missing(claim,[duration,gain]),false);
  assert.equal(missing("要求纠错后逻辑寿命至少提升百分之二十。",["The logical lifetime increases by 19%."]),true);
  assert.equal(missing("要求逻辑寿命超过 100 ms。",["The logical lifetime is 101 ms ± 1 ms."]),true);
  assert.equal(missing("要求逻辑寿命超过 100 ms。",["The logical lifetime is greater than 100 ms."]),false);
  assert.equal(missing("测量逻辑量子比特寿命",[]),false);
  assert.equal(missing("We need an experiment with a 100 ms control sequence.",[]),false);
});
