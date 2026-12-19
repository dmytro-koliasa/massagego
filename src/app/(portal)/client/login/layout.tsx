import type { Metadata } from "next";
import { portalMetadata } from "@/lib/seo/portal-metadata.server";

export async function generateMetadata(): Promise<Metadata> {
	return {
		...(await portalMetadata("titleClientLogin")),
		description: "Sign in to the MassageGo client portal.",
	};
}

export default function ClientLoginLayout({
	children,
}: { children: React.ReactNode }) {
	return children;
}
