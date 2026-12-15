import pg from "pg";

// Run only after every delivery worker uses the privacy-safe version.
// Default is a count-only preview. Pass --apply to irreversibly sanitize data.
const args = process.argv.slice(2);
if (args.some((arg) => arg !== "--apply") || args.length > 1) throw new Error("Usage: node scripts/cleanup-notification-privacy.mjs [--apply]");
if (!process.env.DATABASE_URL?.trim()) throw new Error("Set DATABASE_URL explicitly");
const apply = args[0] === "--apply";
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
const allowed = ["locale", "slotStartIso", "timeZone", "timeZoneLabel", "massageType", "otherPartyName", "cancelReasonKey", "appPath"];
const marker = "?notificationPrivacy=2";
try {
  await db.connect();
  const counts = await db.query(`SELECT (SELECT count(*) FROM "NotificationOutbox") AS outbox, (SELECT count(*) FROM "InAppNotification" WHERE "eventType"::text <> 'review_received' AND right(href, length($1)) <> $1) AS inbox`, [marker]);
  console.log(`Candidates: outbox=${counts.rows[0].outbox}, legacy_inbox=${counts.rows[0].inbox}; mode=${apply ? "apply" : "preview"}`);
  if (apply) {
    await db.query("BEGIN");
    await db.query("SELECT pg_advisory_xact_lock(393, 1)");
    const outbox = await db.query('SELECT id, "payloadJson", status, "bookingId", "eventType"::text AS event FROM "NotificationOutbox" FOR UPDATE');
    for (const row of outbox.rows) {
      let clean;
      try {
        const data = JSON.parse(row.payloadJson);
        if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("invalid");
        clean = Object.fromEntries(allowed.filter((key) => Object.hasOwn(data, key) && (typeof data[key] === "string" || data[key] === null)).map((key) => [key, data[key]]));
        const masseur = ["booking_created", "booking_cancelled_by_client", "booking_cancelled_client_deleted"].includes(row.event);
        const base = masseur ? "/masseur/dashboard" : "/client";
        clean.appPath = row.bookingId ? `${base}/sessions/${encodeURIComponent(row.bookingId)}` : `${masseur ? "/masseur" : "/client"}/dashboard`;
        if (!["cant_make_it", "circumstances_changed", "changed_mind", "wrong_slot", "other", "client_account_deleted"].includes(clean.cancelReasonKey)) clean.cancelReasonKey = null;
      } catch { clean = null; }
      await db.query('UPDATE "NotificationOutbox" SET "payloadJson" = $2, status = CASE WHEN $3::boolean AND status IN (\'pending\', \'processing\', \'failed\') THEN \'dead\'::"NotificationOutboxStatus" ELSE status END, "nextAttemptAt" = CASE WHEN $3::boolean THEN NULL ELSE "nextAttemptAt" END WHERE id = $1', [row.id, JSON.stringify(clean ?? {}), clean === null]);
    }
    const inbox = await db.query(`SELECT n.id, n."bookingId", n."eventType"::text AS event, u.portal FROM "InAppNotification" n JOIN "User" u ON u.id=n."userId" WHERE n."eventType"::text <> 'review_received' AND right(n.href, length($1)) <> $1 FOR UPDATE OF n`, [marker]);
    for (const row of inbox.rows) {
      const base = row.portal === "masseur" ? "/masseur/dashboard" : "/client/dashboard";
      await db.query('UPDATE "InAppNotification" SET title=$2, body=$3, href=$4 WHERE id=$1', [row.id, "Session notification / \u041f\u043e\u0432\u0456\u0434\u043e\u043c\u043b\u0435\u043d\u043d\u044f \u043f\u0440\u043e \u0441\u0435\u0430\u043d\u0441", "Open your account for details. / \u0412\u0456\u0434\u043a\u0440\u0438\u0439\u0442\u0435 \u043a\u0430\u0431\u0456\u043d\u0435\u0442 \u0434\u043b\u044f \u043f\u0435\u0440\u0435\u0433\u043b\u044f\u0434\u0443 \u0434\u0435\u0442\u0430\u043b\u0435\u0439.", base + marker]);
    }
    await db.query("COMMIT");
    console.log(`Sanitized: outbox=${outbox.rowCount}, legacy_inbox=${inbox.rowCount}`);
  }
} catch {
  if (apply) await db.query("ROLLBACK").catch(() => {});
  console.error("Notification cleanup failed; no message contents were logged.");
  process.exitCode = 1;
} finally { await db.end(); }
