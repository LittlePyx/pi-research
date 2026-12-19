import assert from "node:assert/strict";
import test from "node:test";
import {
  callRoutedChatCompletion,
  isIndependentVerification,
  ModelRouterError,
  parseProviderRouterEnv,
  resolveProviderUrl,
  resolveStageRoute,
} from "../lib/model-router.ts";

test("parseProviderRouterEnv defaults to DeepSeek and supports multi-provider stage routing", () => {
  const defaultCfg = parseProviderRouterEnv({ DEEPSEEK_API_KEY: "sk-deepseek-test" });
  assert.equal(defaultCfg.primary.provider, "deepseek");
  assert.equal(defaultCfg.primary.model, "deepseek-flash");
  assert.equal(isIndependentVerification(defaultCfg), false);

  const hybridCfg = parseProviderRouterEnv({
    PI_MODEL_PROVIDER: "deepseek",
    DEEPSEEK_API_KEY: "sk-deepseek-test",
    PI_SCREENING_PROVIDER: "ollama",
    PI_SCREENING_MODEL: "qwen2.5:7b",
    OLLAMA_BASE_URL: "http://127.0.0.1:11434/v1",
    PI_VERIFICATION_PROVIDER: "anthropic",
    PI_VERIFICATION_MODEL: "claude-sonnet-4-20250514",
    ANTHROPIC_API_KEY: "sk-ant-test",
  });
  assert.equal(resolveStageRoute(hybridCfg, "screening").provider, "ollama");
  assert.equal(resolveStageRoute(hybridCfg, "screening").model, "qwen2.5:7b");
  assert.equal(resolveStageRoute(hybridCfg, "deep_review").provider, "deepseek");
  assert.equal(resolveStageRoute(hybridCfg, "verification").provider, "anthropic");
  assert.equal(isIndependentVerification(hybridCfg), true);
  assert.equal(resolveProviderUrl(resolveStageRoute(hybridCfg, "screening")), "http://127.0.0.1:11434/v1/chat/completions");
});

test("callRoutedChatCompletion normalizes OpenAI-compatible, Ollama, and Anthropic responses", async () => {
  const seen = [];
  const fakeFetch = async (url, init) => {
    seen.push({ url: String(url), headers: init.headers, body: JSON.parse(init.body) });
    if (String(url).includes("anthropic.com")) {
      return Response.json({
        model: "claude-sonnet-4-20250514",
        content: [{ type: "text", text: '{"verdict":"verified"}' }],
        usage: { input_tokens: 120, output_tokens: 30 },
        stop_reason: "end_turn",
      });
    }
    return Response.json({
      model: "qwen2.5:7b",
      choices: [{ message: { content: '{"score":88}' }, finish_reason: "stop" }],
      usage: { prompt_tokens: 90, completion_tokens: 15 },
    });
  };

  // Ollama works locally without an API key
  const local = await callRoutedChatCompletion(
    { provider: "ollama", model: "qwen2.5:7b", apiKey: "" },
    { messages: [{ role: "user", content: "Screen this paper" }], jsonMode: true },
    fakeFetch,
  );
  assert.equal(local.provider, "ollama");
  assert.equal(local.content, '{"score":88}');
  assert.equal(local.inputTokens, 90);
  assert.equal(seen[0].headers.Authorization, undefined);

  // Anthropic maps system message and x-api-key header properly
  const claude = await callRoutedChatCompletion(
    { provider: "anthropic", model: "claude-sonnet-4-20250514", apiKey: "sk-ant-test" },
    { messages: [{ role: "system", content: "Audit strictly." }, { role: "user", content: "Check claims." }] },
    fakeFetch,
  );
  assert.equal(claude.provider, "anthropic");
  assert.equal(claude.content, '{"verdict":"verified"}');
  assert.equal(claude.inputTokens, 120);
  assert.equal(claude.outputTokens, 30);
  assert.equal(seen[1].headers["x-api-key"], "sk-ant-test");
  assert.equal(seen[1].body.system, "Audit strictly.");
  assert.equal(seen[1].body.messages.length, 1);
});

test("callRoutedChatCompletion returns structured secret-free errors on auth, rate limit, and missing key", async () => {
  await assert.rejects(
    () => callRoutedChatCompletion({ provider: "openai", model: "gpt-4.1-mini", apiKey: "" }, { messages: [{ role: "user", content: "hi" }] }),
    (error) => error instanceof ModelRouterError && error.code === "missing_provider_credential",
  );

  await assert.rejects(
    () => callRoutedChatCompletion(
      { provider: "gemini", model: "gemini-2.5-flash", apiKey: "secret-key-xyz" },
      { messages: [{ role: "user", content: "hi" }] },
      async () => new Response("rate limited secret-key-xyz", { status: 429 }),
    ),
    (error) => error instanceof ModelRouterError && error.code === "provider_rate_limited" && error.httpStatus === 429 && !error.message.includes("secret-key-xyz"),
  );
});
