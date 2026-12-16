import { sites } from "@openai/sites-vite-plugin";
import vinext from "vinext";
import { defineConfig, minify } from "vite";
import { firstVisitScript, firstVisitDraftScript } from "./lib/first-visit-script";
import { workspaceBootstrap } from "./lib/workspace-bootstrap";
import hostingConfig from "./.openai/hosting.json";

const SITE_CREATOR_PLACEHOLDER_DATABASE_ID =
  "00000000-0000-4000-8000-000000000000";

const { d1, r2 } = hostingConfig;

// macOS Seatbelt blocks FSEvents, so Codex previews need polling for HMR.
const isCodexSeatbeltSandbox = process.env.CODEX_SANDBOX === "seatbelt";

const localBindingConfig = {
  main: "./worker/index.ts",
  compatibility_flags: ["nodejs_compat"],
  images: { binding: "IMAGES" },
  triggers: { crons: ["*/10 * * * *"] },
  d1_databases: d1
    ? [
        {
          binding: d1,
          database_name: "site-creator-d1",
          database_id: SITE_CREATOR_PLACEHOLDER_DATABASE_ID,
        },
      ]
    : [],
  r2_buckets: r2
    ? [
        {
          binding: r2,
          bucket_name: "site-creator-r2",
        },
      ]
    : [],
};

// These scripts must run without hydration. Their source stays readable in
// lib/, but the browser also receives the HTML through the RSC stream.
// Do not optimize control flow or property names on the recovery path.
async function inlineStartup(name:string, source:string) {
  const {code, errors}=await minify(name,source,{module:false, compress:false, mangle:true});
  if (errors.length || !code || /<\/script|<!--/i.test(code))
    throw new Error("Unsafe or invalid inline script in " + name);
  return JSON.stringify(code);
}

export default defineConfig(async ({command}) => {
  // Keep Wrangler and Miniflare state project-local. These are non-secret tool
  // settings; application environment belongs in ignored `.env*` files.
  process.env.WRANGLER_WRITE_LOGS ??= "false";
  process.env.WRANGLER_LOG_PATH ??= ".wrangler/logs";
  process.env.MINIFLARE_REGISTRY_PATH ??= ".wrangler/registry";

  // Wrangler snapshots its log path while the Cloudflare plugin is imported.
  const { cloudflare } = await import("@cloudflare/vite-plugin");

  return {
    define: {
      __PI_FIRST_VISIT_SCRIPT__: await inlineStartup("first-visit.js",firstVisitScript),
      __PI_FIRST_VISIT_DRAFT__: await inlineStartup("first-visit-draft.js",firstVisitDraftScript),
      __PI_WORKSPACE_BOOTSTRAP__: await inlineStartup("workspace-bootstrap.js",workspaceBootstrap),
    },
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [{
              name: "math-rendering",
              test: /node_modules[\\/]katex[\\/]/,
              entriesAware: true,
            }],
          },
        },
      },
    },
    environments: {
      client: {
        // Read the RSC compatibility token of the document being opened.
        // Keep vinext's per-build server identity and its mismatch checks.
        // An absent token must never become a wildcard for another build.
        define: command === "build" ? {
          "process.env.__VINEXT_RSC_COMPATIBILITY_ID":
            '(document.documentElement.getAttribute("data-pi-rsc") || "missing-pi-document-version")',
        } : undefined,
        build: {
          rolldownOptions: {
            output: {
              codeSplitting: {
                // Keep the first navigation out of the request queue on high-latency
                // links. Recovery runs on every route, the welcome form only on /.
                // Keep the framework, retry runtime and research tools separate.
                groups: [
                  {
                    // Keep the generic dynamic-import helper stable. Putting it with
                    // the deployment ID changes its importers on every server release.
                    name: "route-primitives",
                    test: /(?:vite[\\/]preload-helper\.js|[\\/]vinext[\\/]dist[\\/](?:utils[\\/](?:record|hash|protocol-headers|query)|server[\\/](?:app-rsc-render-mode|app-elements)|shims[\\/](?:headers|navigation-context-state|navigation-errors))\.js)$/,
                  },
                  {
                    // Recovery already changes with the current entry point.
                    name: "recovery",
                    test: /[\\/](?:app[\\/](?:error|components[\\/]workspace-exit-boundary)\.tsx|lib[\\/](?:client-chunk-recovery|private-figure-store)\.ts|vinext[\\/]dist[\\/](?:utils[\\/]deployment-id|server[\\/]app-rsc-cache-busting|shims[\\/]layout-segment-context)\.js)$/,
                  },
                  {
                    // Assign the shared loading and failure UI to the shell
                    // before the on-demand panels that also use them.
                    name: "workspace-shell",
                    test: /[\\/](?:app[\\/]components[\\/](?:workspace-entry|workspace-welcome|workspace-access|space-management-list)\.tsx|app[\\/]components[\\/](?:use-paper-artwork|load-research-entry)\.ts|lib[\\/](?:workspace-request|workspace-lookup)\.ts)$/,
                  },
                  {
                    // These small helpers are needed together when opening a space.
                    // Leave the actual math engine and research UI on demand.
                    name: "workspace-text",
                    test: /[\\/](?:app[\\/]components[\\/](?:math-text|interface-icon|draft-recovery|brief-evidence-panel|bulletin-reading-tools)\.tsx|lib[\\/](?:publication-text|registry-doi|session-draft|comparison-input|verified-overview|paper-source-identity)\.ts|lib[\\/]task-brief-presentation\.mjs)$/,
                  },
                ],
              },
            },
          },
        },
      },
    },
    server: isCodexSeatbeltSandbox
      ? { watch: { useFsEvents: false, usePolling: true } }
      : undefined,
    plugins: [
      vinext(),
      sites(),
      cloudflare({
        viteEnvironment: { name: "rsc", childEnvironments: ["ssr"] },
        config: localBindingConfig,
      }),
    ],
  };
});
