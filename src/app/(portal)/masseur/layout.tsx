import type { Metadata } from "next";
import { portalMetadata } from "@/lib/seo/portal-metadata.server";

/** Cabinet pages stay out of search. The public card /masseur/<slug> lives in the marketing shell (#235). */
export function generateMetadata(): Promise<Metadata> {
	return portalMetadata("titleMasseur");
}

export default function MasseurLayout({ children }: { children: React.ReactNode }) {
	return children;
}
