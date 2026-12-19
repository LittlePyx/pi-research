import { test } from "node:test";
import assert from "node:assert/strict";
import { directMeasurementGaps, hasGraphTestPassage } from "../lib/direct-measurement.ts";
import { extractScopeSource } from "../lib/discovery/scope-passages.ts";

const request = "Find evaluations on graphs not seen during training.";
const questions = [
  request,
  "Find models tested on held-out graphs.",
  "找用留出的整张图做测试的论文。",
  "找在训练中完全未见的图上评估模型的论文。",
];

test("a measured result must use a graph excluded from training", () => {
  const examples = [
    "We report test accuracy on graphs not used in training.",
    "We tested the method on seven entirely unseen scale-free graphs.",
    "We measure accuracy on graphs held out from training.",
    "We achieved a micro-F1 score of 0.77 on the unseen test graphs.",
    "我们在留出的整张图上测试了分类性能。",
  ];
  for (const query of questions) for (const text of examples) {
    assert.equal(hasGraphTestPassage(query, text), true, query + text);
    assert.deepEqual(directMeasurementGaps(query, text, text), [], query + text);
  }
});

test("a mention, node split, future aim or graph size is insufficient", () => {
  const examples = [
    "We test only on seen graphs rather than on unseen random graphs.",
    "We test our model on all graphs except on unseen graphs.",
    "We evaluate only on training graphs although we could also test on unseen graphs.",
    "We train on a graph with 200 nodes and test on its expanded version with 300 nodes.",
    "We evaluated on held-out graph edges.",
    "We report accuracy on unseen graph datasets without graph-level splits.",
    "Performance on unseen graphs has not been evaluated.",
    "Testing on unseen graphs is proposed as future work.",
    "Our benchmark is designed to evaluate on unseen graphs.",
    "We validate on unseen graphs to tune hyperparameters.",
    "We can evaluate node classification on unseen graphs.",
    "We evaluate the model on training data. Generalization to unseen graphs is desirable.",
    "Our method is applicable to unseen graphs. We measure training accuracy.",
    "模型只测试了图中的新节点，未对训练未见的图进行评估。",
    "我们在未见过的图像上进行评估。",
  ];
  for (const query of questions) for (const text of examples) {
    assert.equal(hasGraphTestPassage(query, text), false, query + text);
    assert.ok(directMeasurementGaps(query, text, text).length, query + text);
  }
});

test("a different prediction task cannot supply the requested evaluation", () => {
  const query = "Find node classification tests on held-out graphs.";
  const text = "We measured link prediction performance on held-out graphs.";
  assert.equal(hasGraphTestPassage(query, text), false);
  assert.ok(directMeasurementGaps(query, text, text).length);
});

test("the source selector prioritizes the paragraph describing the test split", () => {
  const paragraphs = [
    "We show that the representation is an efficient representation of graph structure.",
    "We prove a theorem about training complexity for node classification in our model.",
    "We establish the importance of representation learning for node classification.",
    "Our model generalizes to unseen graphs. We show the dimensions of its internal layers.",
    "The network is evaluated on entirely unseen graphs for node classification.",
  ];
  const title = "Representation learning for node classification";
  const article = '<article class="ltx_document"><h1>' + title + '</h1>' +
    paragraphs.map((p, i) => '<p id="p' + i + '" class="ltx_p">' + p + '</p>').join("") + '</article>';
  const url = "https://arxiv.org/html/2001.01234";
  const paper = { canonicalId: "test", title };
  const source = extractScopeSource(article, paper, url, request);
  assert.equal(source.units[0].text, paragraphs.at(-1));
  assert.equal(source.units[0].sourceUrl, url + "#p4");
  const other = extractScopeSource(article, paper, url, "node classification");
  assert.notEqual(other.units[0].text, paragraphs.at(-1));
});
