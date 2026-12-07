import { revalidatePath } from "next/cache";
import { publicMasseurPath } from "@/lib/i18n/routing";

/**
 * Drop cached HTML for both language URLs of a public masseur card (#272).
 * Call from every mutation that changes visibility or public card content.
 */
export function revalidatePublicMasseurPaths(slug: string | null | undefined) {
  const trimmed = slug?.trim();
  if (!trimmed) return;
  revalidatePath(publicMasseurPath(trimmed, "uk"));
  revalidatePath(publicMasseurPath(trimmed, "en"));
  // Internal App Router paths after middleware rewrite.
  revalidatePath(`/uk/masseur/${trimmed}`);
  revalidatePath(`/en/masseur/${trimmed}`);
}
