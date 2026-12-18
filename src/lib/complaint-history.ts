import "server-only";

import { complaintReference } from "@/lib/complaint-reference";
import { prisma } from "@/lib/prisma";

const PAGE_SIZE = 10;

/**
 * One page of the reporter's own complaints (#380). Only these fields leave the
 * server: no complaint text, admin note, resolver or target id.
 */
export async function listOwnComplaints(reporterId: string, cursor: string | null) {
	const rows = await prisma.complaint.findMany({
		where: { reporterId },
		orderBy: [{ createdAt: "desc" }, { id: "desc" }],
		take: PAGE_SIZE + 1,
		...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
		select: {
			id: true,
			status: true,
			category: true,
			createdAt: true,
			bookingId: true,
			reviewId: true,
			target: { select: { name: true, deletedAt: true } },
		},
	});
	const page = rows.slice(0, PAGE_SIZE);
	return {
		complaints: page.map((row) => ({
			reference: complaintReference(row.id),
			status: row.status,
			category: row.category,
			createdAt: row.createdAt.toISOString(),
			// Both links are cleared when their record is removed; then the type is unknown,
			// except that only a session complaint can be a no-show.
			type: row.reviewId
				? ("review" as const)
				: row.bookingId || row.category === "no_show"
					? ("user" as const)
					: null,
			targetName: row.target.deletedAt ? null : row.target.name,
			targetDeleted: row.target.deletedAt !== null,
		})),
		nextCursor: rows.length > PAGE_SIZE ? page[page.length - 1].id : null,
	};
}

export type OwnComplaintsPage = Awaited<ReturnType<typeof listOwnComplaints>>;
