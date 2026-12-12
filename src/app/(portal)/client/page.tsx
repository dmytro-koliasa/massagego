import { redirect } from "next/navigation";
import { portalDefaultCallback } from "@/lib/portals";

/** `/client` → dashboard; guests are sent to login by proxy (#332). */
export default function ClientIndexPage() {
  redirect(portalDefaultCallback("client"));
}
