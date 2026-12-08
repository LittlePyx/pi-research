import {accountCookie, platformUser} from './workspace-identity';

export async function workspaceLocked(request: Request, db: D1Database, id: string | null) {
  const account = platformUser(request)?.id;
  const hint = accountCookie(request);
  if (hint && hint !== account) return true;
  if (!id) return false;
  let binding;
  try {
    binding = await db.prepare('SELECT account_id FROM workspace_accounts WHERE owner_user_id=?')
      .bind('anonymous:' + id).first<{account_id: string}>();
  } catch (error) {
    // A legacy installation without the account migration has no account bindings.
    if (!hint && error instanceof Error && /no such table: (?:main\.)?workspace_accounts\b/i.test(error.message)) return false;
    throw error;
  }
  return binding ? binding.account_id !== account : Boolean(hint);
}
