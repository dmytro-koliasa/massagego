import "server-only";

import type { PrismaClient } from "@/generated/prisma/client";
import { lockNotificationPrivacy } from "@/lib/notifications/privacy-barrier";
import {
	COMPLAINT_BODY_MAX,
	COMPLAINT_CATEGORIES,
	assertComplaintBookingLink,
	isReviewReportCategory,
	type ComplaintCreateError,
	type ComplaintCreateInput,
} from "@/lib/complaints-shared";

export {
	COMPLAINT_ADMIN_NOTE_MAX,
	COMPLAINT_BODY_MAX,
	COMPLAINT_CATEGORIES,
	assertComplaintBookingLink,
	type ComplaintCategoryValue,
	type ComplaintCreateError,
	type ComplaintCreateInput,
} from "@/lib/complaints-shared";

export async function createComplaint(
	prisma: Pick<PrismaClient, "booking" | "complaint" | "user" | "$transaction">,
	input: ComplaintCreateInput,
): Promise<
	{ ok: true; id: string } | { ok: false; error: ComplaintCreateError }
> {
	const body = input.body.trim();
	if (!body || body.length > COMPLAINT_BODY_MAX) {
		return { ok: false, error: "invalid_body" };
	}
	if (
		!COMPLAINT_CATEGORIES.includes(
			input.category as (typeof COMPLAINT_CATEGORIES)[number],
		)
	) {
		return { ok: false, error: "invalid_category" };
	}

	const booking = await prisma.booking.findUnique({
		where: { id: input.bookingId },
		select: { id: true, masseurId: true, clientUserId: true },
	});
	if (!booking) {
		return { ok: false, error: "booking_not_found" };
	}

	const link = assertComplaintBookingLink({
		reporterId: input.reporterId,
		reporterPortal: input.reporterPortal,
		booking,
	});
	if (!link.ok) return link;

	const target = await prisma.user.findFirst({
		where: {
			id: link.targetId,
			portal: input.reporterPortal === "client" ? "masseur" : "client",
			deletedAt: null,
		},
		select: { id: true },
	});
	if (!target) {
		return { ok: false, error: "invalid_target" };
	}

	const created = await prisma.$transaction(async (tx) => {
		await lockNotificationPrivacy(tx);
		const active = await tx.user.count({ where: { id: { in: [input.reporterId, target.id] }, deletedAt: null, blockedAt: null } });
		if (active !== 2) return null;
		// Serialize against cleanup before checking the relationship again.
		const locked = await tx.$queryRaw<{ id: string }[]>`
			SELECT id FROM "Booking" WHERE id = ${booking.id} FOR UPDATE
		`;
		if (locked.length === 0) return null;
		const current = await tx.booking.findUnique({
			where: { id: booking.id },
			select: { id: true, masseurId: true, clientUserId: true },
		});
		if (!current) return null;
		const currentLink = assertComplaintBookingLink({
			reporterId: input.reporterId,
			reporterPortal: input.reporterPortal,
			booking: current,
		});
		if (!currentLink.ok || currentLink.targetId !== target.id) return null;
		const row = await tx.complaint.create({
			data: {
				reporterId: input.reporterId,
				targetId: target.id,
				bookingId: booking.id,
				category: input.category,
				body,
				status: "open",
			},
			select: { id: true },
		});
		return row;
	});

	return created ? { ok: true, id: created.id } : { ok: false, error: "booking_not_found" };
}

export type ReviewComplaintError =
	| "review_not_found"
	| "self"
	| "already_reported"
	| "invalid_body"
	| "invalid_category";

/** A complaint about a review. The target is the author. No booking is required. */
export async function createReviewComplaint(
	prisma: Pick<PrismaClient, "masseurReview" | "complaint" | "$transaction">,
	input: {
		reporterId: string;
		reviewId: string;
		category: string;
		body: string;
	},
): Promise<{ ok: true; id: string } | { ok: false; error: ReviewComplaintError }> {
	const body = input.body.trim();
	if (!body || body.length > COMPLAINT_BODY_MAX) {
		return { ok: false, error: "invalid_body" };
	}
	if (!isReviewReportCategory(input.category)) {
		return { ok: false, error: "invalid_category" };
	}
	const category = input.category;

	const review = await prisma.masseurReview.findFirst({
		where: { id: input.reviewId, hiddenAt: null },
		select: { id: true, authorId: true },
	});
	if (!review) return { ok: false, error: "review_not_found" };
	if (review.authorId === input.reporterId) {
		return { ok: false, error: "self" };
	}

	const created = await prisma.$transaction(async (tx) => {
		await lockNotificationPrivacy(tx);
		const active = await tx.user.count({ where: { id: { in: [input.reporterId, review.authorId] }, deletedAt: null, blockedAt: null } });
		if (active !== 2) return "not_found" as const;
		await tx.$queryRaw`SELECT id FROM "MasseurReview" WHERE id = ${review.id} FOR UPDATE`;
		const current = await tx.masseurReview.findFirst({ where: { id: review.id, hiddenAt: null }, select: { id: true } });
		if (!current) return "not_found" as const;
		const open = await tx.complaint.findFirst({
			where: {
				reporterId: input.reporterId,
				reviewId: review.id,
				status: "open",
			},
			select: { id: true },
		});
		if (open) return null;
			return tx.complaint.create({
				data: {
					reporterId: input.reporterId,
					targetId: review.authorId,
					reviewId: review.id,
					category,
					body,
				status: "open",
			},
			select: { id: true },
		});
	});
	if (created === "not_found") return { ok: false, error: "review_not_found" };
	if (!created) return { ok: false, error: "already_reported" };
	return { ok: true, id: created.id };
}
