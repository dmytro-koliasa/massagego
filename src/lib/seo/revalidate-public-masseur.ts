import { revalidatePath } from "next/cache";
import { publicMasseurPath } from "@/lib/i18n/routing";

/**
 * `revalidatePath` needs a Next.js request / static-generation store.
 * Integration tests call route handlers directly, so the call must not
 * turn a successful mutation into a 500.
 */
function safeRevalidatePath(path: string) {
  try {
    revalidatePath(path);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes("static generation store missing")) {
      return;
    }
    throw error;
  }
}

/**
 * Drop cached HTML for both language URLs of a public masseur card (#272).
 * Call from every mutation that changes visibility or public card content.
 */
export function revalidatePublicMasseurPaths(slug: string | null | undefined) {
  const trimmed = slug?.trim();
  if (!trimmed) return;

  const paths = new Set([
    publicMasseurPath(trimmed, "uk"),
    publicMasseurPath(trimmed, "en"),
    // Internal App Router paths after proxy rewrite.
    `/uk/masseur/${trimmed}`,
    `/en/masseur/${trimmed}`,
  ]);

  for (const path of paths) {
    safeRevalidatePath(path);
  }
}
