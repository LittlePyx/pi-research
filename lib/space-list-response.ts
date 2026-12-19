import {resolveDeepSeekCredential, usesBailian} from "./model-credentials";
import type {SpaceRow} from "./guest-spaces";

export function toSpace(row: SpaceRow) {
  return {
    id: row.id,
    name: row.name,
    memberName: row.member_name,
    description: row.description,
    accent: row.accent,
    preferredLocale: row.preferred_locale,
    createdAt: row.created_at,
    ...(row.deleted_at?{deletedAt:row.deleted_at}:{}),
  };
}

// Use the same response for the standalone directory and an already
// authenticated browser returning after the application has loaded.
export function spaceListFor(request:Request, rows:SpaceRow[], deletionAvailable:boolean, displayName:string) {
  const credential = resolveDeepSeekCredential(request);
  const modelConfigured = Boolean(credential.apiKey);
  return {
    spaces: rows.filter(row=>!row.deleted_at).map(toSpace),
    deletedSpaces:rows.filter(row=>row.deleted_at).map(toSpace),deletionAvailable,
    user: {displayName},
    modelConfigured,
    modelConnectionState: modelConfigured ? "configured" : "unconfigured",
    provider: modelConfigured ? (usesBailian(credential.apiKey)?"bailian-cn":credential.provider) : null,
    model: modelConfigured ? credential.model : null,
    modelCredentialSource: credential.source,
  };
}
