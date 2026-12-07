import type { APIRequestContext } from "@playwright/test";

/** Bust ISR cache after E2E changes public-card visibility in the DB. */
export async function revalidatePublicMasseurCard(
  request: APIRequestContext,
  slug: string,
) {
  const secret = process.env.E2E_REVALIDATE_SECRET?.trim();
  if (!secret) {
    throw new Error("E2E_REVALIDATE_SECRET is not set");
  }
  const response = await request.post("/api/e2e/revalidate-public-masseur", {
    headers: { "x-e2e-revalidate-secret": secret },
    data: { slug },
  });
  if (!response.ok()) {
    throw new Error(
      `revalidate-public-masseur failed: ${response.status()} ${await response.text()}`,
    );
  }
}
