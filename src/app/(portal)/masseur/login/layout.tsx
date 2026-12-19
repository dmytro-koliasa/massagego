import type { Metadata } from "next";
import { portalMetadata } from "@/lib/seo/portal-metadata.server";

export async function generateMetadata(): Promise<Metadata> {
	return {
		...(await portalMetadata("titleMasseurLogin")),
		description: "Sign in to the MassageGo masseur portal.",
	};
}

export default function MasseurLoginLayout({
	children,
}: { children: React.ReactNode }) {
	return children;
}
