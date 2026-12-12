import { redirect } from "next/navigation";
import { portalHomePath } from "@/lib/portals";

/** `/client` → `/client/login` (same pattern as `/masseur` → login). */
export default function ClientIndexPage() {
  redirect(portalHomePath("client"));
}
