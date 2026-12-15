import { ensureSchema, getApiUser, getDatabase } from "../../../db/repository";
import { readNotifications } from "../monitor/route";

async function ownedDatabase(request: Request, spaceId: string) {
  const user = getApiUser(request);
  if (!user) return { error: Response.json({ error: "Anonymous workspace is not initialized" }, { status: 401 }) };
  const database = getDatabase();
  await ensureSchema(database);
  const space = await database.prepare("SELECT id FROM research_spaces WHERE id = ? AND owner_user_id = ? LIMIT 1")
    .bind(spaceId, user.userId).first<{ id: string }>();
  if (!space) return { error: Response.json({ error: "Research space not found" }, { status: 404 }) };
  return { database };
}

export async function GET(request: Request) {
  const spaceId = new URL(request.url).searchParams.get("spaceId")?.trim() || "";
  if (!spaceId) return Response.json({ error: "spaceId is required" }, { status: 400 });
  const context = await ownedDatabase(request, spaceId);
  if ("error" in context) return context.error;
  const notifications = await readNotifications(context.database, spaceId);
  return Response.json({ notifications, unreadCount: notifications.filter((item) => !item.readAt).length });
}

export async function PATCH(request: Request) {
  const input = await request.json().catch(() => null) as { spaceId?: string; notificationId?: string; notificationIds?: string[]; readAll?: boolean } | null;
  const spaceId = typeof input?.spaceId==="string" ? input.spaceId.trim() : "";
  const id = typeof input?.notificationId==="string" ? input.notificationId.trim() : "";
  const ids=input?.notificationIds;
  if (!input || !spaceId || (ids!==undefined && (!input.readAll || !Array.isArray(ids) ||
      !ids.length || !ids.every(item=>typeof item==="string" && !!item.trim()))) || (input.readAll!==undefined && typeof input.readAll!=="boolean") ||
      (input.readAll ? input.notificationId!=null : !id)) {
    return Response.json({ error: "spaceId and a notification action are required" }, { status: 400 });
  }
  const context = await ownedDatabase(request, spaceId);
  if ("error" in context) return context.error;
  if (ids) {
    // Only acknowledge the cards visible when the user tapped "Mark all".
    // Another scan may have delivered a new paper while this request waited.
    await context.database.prepare(
      "UPDATE research_notifications SET read_at = COALESCE(read_at, CURRENT_TIMESTAMP), updated_at = CURRENT_TIMESTAMP WHERE space_id = ? AND id IN (SELECT value FROM json_each(?))",
    ).bind(spaceId,JSON.stringify(ids)).run();
  } else if (input.readAll) {
    // Older open tabs send the original unscoped action for their own space.
    await context.database.prepare(
      "UPDATE research_notifications SET read_at = COALESCE(read_at, CURRENT_TIMESTAMP), updated_at = CURRENT_TIMESTAMP WHERE space_id = ?",
    ).bind(spaceId).run();
  } else {
    await context.database.prepare(
      "UPDATE research_notifications SET read_at = COALESCE(read_at, CURRENT_TIMESTAMP), updated_at = CURRENT_TIMESTAMP WHERE id = ? AND space_id = ?",
    ).bind(id, spaceId).run();
  }
  const notifications = await readNotifications(context.database, spaceId);
  return Response.json({ notifications, unreadCount: notifications.filter((item) => !item.readAt).length });
}
