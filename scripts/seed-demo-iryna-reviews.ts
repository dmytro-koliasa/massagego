/**
 * Seed 10 public reviews + masseur replies for demo-iryna-savchuk.
 *
 * Run: npx tsx scripts/seed-demo-iryna-reviews.ts
 */
import "dotenv/config";
import { hash } from "bcryptjs";
import { createPrismaClient } from "../src/lib/create-prisma-client";

const SLUG = "demo-iryna-savchuk";
const PASSWORD = "password123";

const REVIEWS: {
	name: string;
	stars: number;
	body: string;
	reply: string;
}[] = [
	{
		name: "Olena Koval",
		stars: 5,
		body: "Very attentive session after long desk days. Clear guidance and a calm pace.",
		reply: "Thank you, Olena — glad the pace worked for you. Welcome back anytime.",
	},
	{
		name: "Andriy Melnyk",
		stars: 5,
		body: "Helped with shoulder tightness before a race. Professional and on time.",
		reply: "Appreciate the kind words, Andriy. Happy to support your training again.",
	},
	{
		name: "Sofia Bondar",
		stars: 4,
		body: "Warm atmosphere and careful work on the neck. Would book again.",
		reply: "Thanks, Sofia! Next time we can focus even more on the neck if you like.",
	},
	{
		name: "Dmytro Shevchenko",
		stars: 5,
		body: "Home visit was punctual. Explained every step and checked in during the session.",
		reply: "Grateful for the feedback, Dmytro. Safe travels to your next visit.",
	},
	{
		name: "Mariya Tkachenko",
		stars: 5,
		body: "Soft but effective. Left feeling lighter and slept better that night.",
		reply: "So glad you rested well, Mariya. See you for the next recovery session.",
	},
	{
		name: "Ihor Petrenko",
		stars: 4,
		body: "Good classic massage. Room was clean; booking through the app was simple.",
		reply: "Thank you, Ihor — classic is my favorite lane. Happy to book you again.",
	},
	{
		name: "Natalia Hrytsenko",
		stars: 5,
		body: "Patient with my lower-back history. Felt heard, not rushed.",
		reply: "Thank you for trusting me with that, Natalia. We will keep it gentle and steady.",
	},
	{
		name: "Yaroslav Kravchuk",
		stars: 4,
		body: "Solid sports massage after training. A bit firm — exactly what I needed.",
		reply: "Glad the pressure landed right, Yaroslav. Message me before the next load week.",
	},
	{
		name: "Kateryna Lysenko",
		stars: 5,
		body: "Brought my child once — she was calm and respectful. Highly recommend.",
		reply: "Thank you, Kateryna. Always happy to welcome little guests carefully.",
	},
	{
		name: "Pavlo Sydorenko",
		stars: 5,
		body: "Hot stone add-on was excellent. Left the studio much more relaxed.",
		reply: "Thanks, Pavlo! Stones pair well with desk recovery — book whenever you need a reset.",
	},
];

async function main() {
	const prisma = createPrismaClient(process.env.DATABASE_URL!);
	const passwordHash = await hash(PASSWORD, 12);

	try {
		const masseur = await prisma.user.findFirst({
			where: { portal: "masseur", slug: SLUG, deletedAt: null },
			select: { id: true, name: true },
		});
		if (!masseur) {
			throw new Error(`Masseur slug ${SLUG} not found. Run demo catalog seed first.`);
		}

		const replyName = masseur.name?.trim() || "Ірина Савчук";
		let created = 0;

		for (let i = 0; i < REVIEWS.length; i += 1) {
			const item = REVIEWS[i]!;
			const n = String(i + 1).padStart(2, "0");
			const email = `demo.review.iryna.${n}@test.local`;
			const phone = `+38050119${String(1000 + i).slice(-4)}`;

			const client = await prisma.user.upsert({
				where: { email_portal: { email, portal: "client" } },
				create: {
					email,
					portal: "client",
					name: item.name,
					phone,
					passwordHash,
					emailVerified: new Date(),
					cityPlaceId: "e2e-place-kyiv",
					cityCountryCode: "UA",
					cityNameEn: "Kyiv",
					cityNameUk: "Київ",
					city: "Київ",
					preferredLocale: "en",
				},
				update: {
					name: item.name,
					phone,
					passwordHash,
					emailVerified: new Date(),
					deletedAt: null,
					blockedAt: null,
					preferredLocale: "en",
				},
				select: { id: true },
			});

			await prisma.masseurReview.deleteMany({
				where: { authorId: client.id, masseurId: masseur.id },
			});

			const listedAt = new Date(Date.now() - (REVIEWS.length - i) * 86_400_000);
			const review = await prisma.masseurReview.create({
				data: {
					masseurId: masseur.id,
					authorId: client.id,
					authorName: item.name,
					stars: item.stars,
					body: item.body,
					createdAt: listedAt,
					listedAt,
				},
			});

			await prisma.masseurReviewReply.create({
				data: {
					reviewId: review.id,
					authorName: replyName,
					body: item.reply,
					createdAt: new Date(listedAt.getTime() + 3_600_000),
				},
			});

			created += 1;
		}

		console.log(
			JSON.stringify(
				{
					masseur: SLUG,
					masseurId: masseur.id,
					reviewsWithReplies: created,
				},
				null,
				2,
			),
		);
	} finally {
		await prisma.$disconnect();
	}
}

main().catch((error) => {
	console.error(error);
	process.exit(1);
});
