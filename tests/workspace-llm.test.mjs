import test from "node:test";
import assert from "node:assert/strict";

import {
  getActiveWorkspaceModelProfile,
  resolveWorkspaceStageEndpoint,
  runWithWorkspaceModel,
  workspaceChatCompletion,
  workspaceCredentialToken,
} from "../lib/workspace-llm.ts";
import { requestWorkbookModel } from "../lib/workbook-model.ts";

test("workspaceChatCompletion preserves exact DeepSeek fast-path when no workspace context is active", async () => {
  const calls = [];
  const fakeFetch = async (url, init) => {
    calls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
    return Response.json({
      choices: [{ message: { content: '{"ok":true}' }, finish_reason: "stop" }],
      usage: { prompt_tokens: 12, completion_tokens: 4 },
    });
  };

  assert.equal(getActiveWorkspaceModelProfile(), null);
  const res = await workspaceChatCompletion(
    "deep_review",
    "sk-legacy-deepseek",
    {
      model: "deepseek-flash",
      messages: [{ role: "user", content: "hello" }],
      thinking: { type: "enabled" },
      reasoning_effort: "high",
      user_id: "space-1",
    },
    { fetchImpl: fakeFetch },
  );

  assert.equal(res.ok, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.deepseek.com/chat/completions");
  assert.equal(calls[0].headers.Authorization, "Bearer sk-legacy-deepseek");
  assert.deepEqual(calls[0].body.thinking, { type: "enabled" });
  assert.equal(calls[0].body.reasoning_effort, "high");
  assert.equal(calls[0].body.user_id, "space-1");
});

test("runWithWorkspaceModel routes OpenAI BYOK profile and strips DeepSeek-only fields", async () => {
  const calls = [];
  const fakeFetch = async (url, init) => {
    calls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
    return Response.json({
      choices: [{ message: { content: '{"result":"openai"}' }, finish_reason: "stop" }],
      usage: { prompt_tokens: 20, completion_tokens: 8 },
    });
  };

  const profile = {
    provider: "openai",
    model: "gpt-4.1-mini",
    apiKey: "sk-openai-test",
    source: "browser",
    independentVerification: false,
  };

  await runWithWorkspaceModel(profile, async () => {
    const res = await workspaceChatCompletion(
      "deep_review",
      workspaceCredentialToken(profile),
      {
        model: "deepseek-flash",
        messages: [
          { role: "system", content: "sys" },
          { role: "user", content: "usr" },
        ],
        thinking: { type: "enabled" },
        reasoning_effort: "high",
        user_id: "space-2",
        max_tokens: 512,
        response_format: { type: "json_object" },
      },
      { fetchImpl: fakeFetch },
    );
    assert.equal(res.ok, true);
  });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.openai.com/v1/chat/completions");
  assert.equal(calls[0].headers.Authorization, "Bearer sk-openai-test");
  assert.equal(calls[0].body.model, "gpt-4.1-mini");
  assert.equal("thinking" in calls[0].body, false);
  assert.equal("reasoning_effort" in calls[0].body, false);
  assert.equal("user_id" in calls[0].body, false);
  assert.deepEqual(calls[0].body.response_format, { type: "json_object" });
});

test("workspaceChatCompletion adapts Anthropic Messages API back to OpenAI-shaped Response", async () => {
  const calls = [];
  const fakeFetch = async (url, init) => {
    calls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
    return Response.json({
      model: "claude-3-5-sonnet-latest",
      stop_reason: "max_tokens",
      content: [{ type: "text", text: '{"verdict":"supported"}' }],
      usage: { input_tokens: 100, output_tokens: 45 },
    });
  };

  const profile = {
    provider: "anthropic",
    model: "claude-3-5-sonnet-latest",
    apiKey: "sk-ant-test",
    source: "browser",
    independentVerification: false,
  };

  const normalized = await runWithWorkspaceModel(profile, async () => {
    const res = await workspaceChatCompletion(
      "deep_review",
      workspaceCredentialToken(profile),
      {
        model: "deepseek-flash",
        messages: [
          { role: "system", content: "Audit strictly." },
          { role: "user", content: "Check this claim." },
        ],
        max_tokens: 1024,
      },
      { fetchImpl: fakeFetch },
    );
    return res.json();
  });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.anthropic.com/v1/messages");
  assert.equal(calls[0].headers["x-api-key"], "sk-ant-test");
  assert.equal(calls[0].headers["anthropic-version"], "2023-06-01");
  assert.equal(calls[0].body.system, "Audit strictly.");
  assert.deepEqual(calls[0].body.messages, [{ role: "user", content: "Check this claim." }]);
  assert.equal(normalized.choices[0].message.content, '{"verdict":"supported"}');
  assert.equal(normalized.choices[0].finish_reason, "length");
  assert.deepEqual(normalized.usage, { prompt_tokens: 100, completion_tokens: 45, total_tokens: 145 });
});

test("keyless local Ollama profile passes credential guard and omits Authorization header", async () => {
  const calls = [];
  const fakeFetch = async (url, init) => {
    calls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
    return Response.json({
      choices: [{ message: { content: '{"ok":true}' }, finish_reason: "stop" }],
      usage: { prompt_tokens: 5, completion_tokens: 3 },
    });
  };

  const profile = {
    provider: "ollama",
    model: "qwen2.5:14b",
    apiKey: "",
    baseUrl: "http://127.0.0.1:11434/v1",
    source: "browser",
    independentVerification: false,
  };

  const token = workspaceCredentialToken(profile);
  assert.equal(token, "ollama-local");

  await runWithWorkspaceModel(profile, async () => {
    const res = await workspaceChatCompletion(
      "screening",
      token,
      { messages: [{ role: "user", content: "screen" }] },
      { fetchImpl: fakeFetch },
    );
    assert.equal(res.ok, true);
  });

  assert.equal(calls[0].url, "http://127.0.0.1:11434/v1/chat/completions");
  assert.equal("Authorization" in calls[0].headers, false);
  assert.equal(calls[0].body.model, "qwen2.5:14b");
});

test("verification stage routes to independent verifier model (same-provider and cross-provider via workbook)", async () => {
  const calls = [];
  const fakeFetch = async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push({ url, model: body.model, headers: init.headers });
    if (url.includes("anthropic.com")) {
      return Response.json({
        model: body.model,
        stop_reason: "end_turn",
        content: [{ type: "text", text: '{"verdict":"supported","checks":[]}' }],
        usage: { input_tokens: 30, output_tokens: 10 },
      });
    }
    return Response.json({
      choices: [{ message: { content: '{"draft":"ok"}' }, finish_reason: "stop" }],
      usage: { prompt_tokens: 15, completion_tokens: 6 },
    });
  };

  const crossProfile = {
    provider: "openai",
    model: "gpt-4o-mini",
    apiKey: "sk-openai-primary",
    source: "browser",
    verifierProvider: "anthropic",
    verifierModel: "claude-3-5-haiku-latest",
    independentVerification: true,
  };

  await runWithWorkspaceModel(
    crossProfile,
    async () => {
      const draft = await requestWorkbookModel(workspaceCredentialToken(crossProfile), "draft prompt", false, fakeFetch);
      assert.deepEqual(draft.raw, { draft: "ok" });

      const review = await requestWorkbookModel(workspaceCredentialToken(crossProfile), "audit prompt", true, fakeFetch);
      assert.deepEqual(review.raw, { verdict: "supported", checks: [] });
    },
    { ANTHROPIC_API_KEY: "sk-ant-verifier" },
  );

  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, "https://api.openai.com/v1/chat/completions");
  assert.equal(calls[0].model, "gpt-4o-mini");
  assert.equal(calls[1].url, "https://api.anthropic.com/v1/messages");
  assert.equal(calls[1].model, "claude-3-5-haiku-latest");
  assert.equal(calls[1].headers["x-api-key"], "sk-ant-verifier");
});

test("server-sourced env stage overrides route screening cheaply while keeping concurrent contexts isolated", async () => {
  const serverProfile = {
    provider: "deepseek",
    model: "deepseek-flash",
    apiKey: "sk-ds-server",
    source: "server",
    independentVerification: false,
  };
  const env = {
    PI_SCREENING_PROVIDER: "ollama",
    PI_SCREENING_MODEL: "qwen2.5:7b",
    PI_VERIFICATION_PROVIDER: "openai",
    PI_VERIFICATION_MODEL: "gpt-4.1-mini",
    OPENAI_API_KEY: "sk-openai-verif",
  };

  const [resA, resB] = await Promise.all([
    runWithWorkspaceModel(
      serverProfile,
      async () => {
        await new Promise((r) => setTimeout(r, 10));
        return {
          screening: resolveWorkspaceStageEndpoint("screening"),
          deep: resolveWorkspaceStageEndpoint("deep_review"),
          verif: resolveWorkspaceStageEndpoint("verification"),
        };
      },
      env,
    ),
    runWithWorkspaceModel(
      {
        provider: "gemini",
        model: "gemini-2.5-flash",
        apiKey: "sk-gem-user",
        source: "browser",
        independentVerification: false,
      },
      async () => {
        await new Promise((r) => setTimeout(r, 5));
        return resolveWorkspaceStageEndpoint("screening");
      },
    ),
  ]);

  assert.equal(resA.screening.provider, "ollama");
  assert.equal(resA.screening.model, "qwen2.5:7b");
  assert.equal(resA.deep.provider, "deepseek");
  assert.equal(resA.verif.provider, "openai");
  assert.equal(resA.verif.model, "gpt-4.1-mini");

  assert.equal(resB.provider, "gemini");
  assert.equal(resB.model, "gemini-2.5-flash");
});
