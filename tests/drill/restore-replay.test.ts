import { existsSync, readFileSync, realpathSync } from "node:fs";
import { connect } from "node:net";
import { resolve, sep } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/auth/admin", () => ({ auth: async () => null }));

// Only the orchestration script creates these markers, synthetic paths and DB names.
const root = process.env.MASSAGEGO_DRILL_TARGET_ROOT ?? "";
const marker = process.env.MASSAGEGO_DRILL_MARKER ?? "";
const dbUrl = process.env.TEST_DATABASE_URL ?? "";
const db = new URL(dbUrl);
if (!/^[a-f0-9]{32}$/.test(marker) || db.hostname !== "127.0.0.1" || !/^\/drill_(source|restore)_[a-f0-9]{12}$/.test(db.pathname) || !root || !existsSync(root)) throw new Error("Unsafe restore-drill target");
const resolved = realpathSync(root);
const parent = realpathSync(resolve(root, ".."));
if (!resolved.startsWith(parent + sep) || readFileSync(resolve(root, ".synthetic-drill"), "utf8") !== marker) throw new Error("Invalid synthetic target marker");
process.chdir(resolved);

describe("synthetic deletion replay in the isolated restore drill", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let deleteOwnAccount: typeof import("@/lib/account-deletion").deleteOwnAccount;
  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    ({ deleteOwnAccount } = await import("@/lib/account-deletion"));
    const rows = await prisma.$queryRaw<{ marker: string }[]>`SELECT marker FROM "DrillMarker" LIMIT 1`;
    if (rows.length !== 1 || rows[0].marker !== marker) throw new Error("Synthetic database marker mismatch");
  });
  afterAll(async () => { await prisma?.$disconnect(); });
  it("replays the real account-deletion path while preserving protected complaint evidence", async () => {
    expect(() => connect({ host: "127.0.0.1", port: 1 })).toThrow();
    await expect(fetch("https://example.invalid")).rejects.toThrow();
    const result = await deleteOwnAccount({ userId: "drillclient", portal: "client" });
    expect(result).toEqual({ ok: true, fileCleanupPending: false });
    const user = await prisma.user.findUniqueOrThrow({ where: { id: "drillclient" } });
    expect(user.deletedAt).not.toBeNull();
    expect(user.name).toBeNull();
    expect(user.image).toBeNull();
    expect(user.email).toBe("deleted:drillclient@invalid.local");
    const held = await prisma.booking.findUniqueOrThrow({ where: { id: "drillheld" } });
    const unheld = await prisma.booking.findUniqueOrThrow({ where: { id: "drillunheld" } });
    expect(held.note).toBe("synthetic-held-evidence");
    expect(unheld.note).toBeNull();
    expect(held.clientPhone).toBe("");
    const complaint = await prisma.complaint.findUniqueOrThrow({ where: { id: "drillcomplaint" } });
    expect(complaint.status).toBe("open");
    expect(complaint.body).toBe("synthetic-held-complaint");
    const { getSessionDetails } = await import("@/lib/session-details.server");
    const masseurView = await getSessionDetails("drillheld", { userId: "drillmasseur", portal: "masseur" });
    expect(masseurView?.note).toBeNull();
    const { GET: adminComplaints } = await import("@/app/api/admin/complaints/route");
    expect((await adminComplaints(new Request("http://localhost/api/admin/complaints"))).status).toBe(401);
    expect(existsSync(resolve(root, "storage/uploads/clients/drillclient-0123456789abcdef.png"))).toBe(false);
    expect(await prisma.accountFileDeletionTask.count({ where: { ownerId: "drillclient" } })).toBe(0);
    expect(await prisma.notificationOutbox.count()).toBe(0);
  });
});
