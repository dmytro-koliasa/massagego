import { redirect } from "next/navigation";
import { portalDefaultCallback } from "@/lib/portals";

/** Legacy `/masseur` → dashboard; guests are sent to login by proxy (#332). */
export default function MasseurIndexPage() {
  redirect(portalDefaultCallback("masseur"));
}
