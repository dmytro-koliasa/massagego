import type { Metadata } from "next";
import { portalMetadata } from "@/lib/seo/portal-metadata.server";

export function generateMetadata(): Promise<Metadata> {
	return portalMetadata("titleClient");
}

export default function ClientLayout({ children }: { children: React.ReactNode }) {
	return children;
}
