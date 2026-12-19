import { getRuntimeEnv } from "../db/repository";
import { resolveModelProfile, type ResolvedModelProfile } from "./model-credentials";
import { runWithWorkspaceModel, workspaceCredentialToken } from "./workspace-llm";

export function resolveRequestModelToken(request: Request): {
  profile: ResolvedModelProfile;
  apiKey: string;
} {
  const profile = resolveModelProfile(request);
  return { profile, apiKey: workspaceCredentialToken(profile) };
}

export function runWithRequestModel<T>(
  request: Request,
  fn: (context: { profile: ResolvedModelProfile; apiKey: string }) => Promise<T>,
): Promise<T> {
  const profile = resolveModelProfile(request);
  const apiKey = workspaceCredentialToken(profile);
  const env = getRuntimeEnv() as Record<string, string | undefined>;
  return runWithWorkspaceModel(profile, () => fn({ profile, apiKey }), profile.source==="server" ? env : undefined);
}
