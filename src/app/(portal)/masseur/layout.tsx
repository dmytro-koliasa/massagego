import type { Metadata } from "next";
import { portalRobots } from "@/lib/seo/public-metadata";

/** Cabinet pages stay out of search. The public card /masseur/<slug> lives in the marketing shell (#235). */
export const metadata: Metadata = {
	title: "Masseur — MassageGo",
	robots: portalRobots,
};

export default function MasseurLayout({ children }: { children: React.ReactNode }) {
	return children;
}
