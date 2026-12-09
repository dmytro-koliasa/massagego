/**
 * Local demo catalog: passport-style portraits + listed masseurs across cities
 * so `/client` city filter shows a varied grid. Updates E2E Olena photo too.
 *
 * Run: npx tsx scripts/seed-demo-catalog-masseurs.ts
 */
import "dotenv/config";
import { hash } from "bcryptjs";
import { createPrismaClient } from "../src/lib/create-prisma-client";

const prisma = createPrismaClient(process.env.DATABASE_URL!);

type CityFields = {
	cityPlaceId: string;
	cityCountryCode: string;
	cityNameEn: string;
	cityNameUk: string;
	city: string;
};

const KYIV: CityFields = {
	cityPlaceId: "e2e-place-kyiv",
	cityCountryCode: "UA",
	cityNameEn: "Kyiv",
	cityNameUk: "Київ",
	city: "Київ",
};

const ZHYTOMYR: CityFields = {
	cityPlaceId: "e2e-place-zhytomyr",
	cityCountryCode: "UA",
	cityNameEn: "Zhytomyr",
	cityNameUk: "Житомир",
	city: "Житомир",
};

const KOROSTYSHIV: CityFields = {
	cityPlaceId: "e2e-place-korostyshiv",
	cityCountryCode: "UA",
	cityNameEn: "Korostyshiv",
	cityNameUk: "Коростишів",
	city: "Коростишів",
};

const LVIV: CityFields = {
	cityPlaceId: "e2e-place-lviv",
	cityCountryCode: "UA",
	cityNameEn: "Lviv",
	cityNameUk: "Львів",
	city: "Львів",
};

const ZONE = "Europe/Kyiv";
const PASSWORD = "password123";

type DemoMasseur = {
	email: string;
	slug: string;
	nameEn: string;
	nameUk: string;
	phone: string;
	image: string;
	yearsOfExperience: number;
	acceptsChildren: boolean;
	professionLabels: string;
	servicePlaces: string;
	massageTypes: string;
	descriptionEn: string;
	descriptionUk: string;
	address: string;
	city: CityFields;
	homeVisitTravelNoteEn?: string;
	homeVisitTravelNoteUk?: string;
};

const DEMO: DemoMasseur[] = [
	{
		email: "demo.catalog.andriy@test.local",
		slug: "demo-andriy-kovalenko",
		nameEn: "Andriy Kovalenko",
		nameUk: "Андрій Коваленко",
		phone: "+380501110001",
		image: "/media/demo-masseurs/demo-masseur-andriy.jpg",
		yearsOfExperience: 12,
		acceptsChildren: false,
		professionLabels: '["masseur","manual_therapist"]',
		servicePlaces: '["private_office","clinic"]',
		massageTypes: '["classic","sports","deep_tissue"]',
		descriptionEn:
			"Sports and deep-tissue work for desk workers and runners. Steady pressure, clear boundaries.",
		descriptionUk:
			"Спортивний і глибокий масаж для офісної роботи та бігу. Рівномірний тиск, зрозумілі межі сеансу.",
		address: "вул. Саксаганського, 42, Київ",
		city: KYIV,
	},
	{
		email: "demo.catalog.maria@test.local",
		slug: "demo-maria-bondar",
		nameEn: "Maria Bondar",
		nameUk: "Марія Бондар",
		phone: "+380501110002",
		image: "/media/demo-masseurs/demo-masseur-maria.jpg",
		yearsOfExperience: 5,
		acceptsChildren: true,
		professionLabels: '["masseur","physiotherapist"]',
		servicePlaces: '["private_office","home_visit"]',
		massageTypes: '["relaxing","aromatherapy","prenatal"]',
		descriptionEn:
			"Calm relaxing and prenatal sessions. Happy to visit clients at home in Kyiv.",
		descriptionUk:
			"Спокійний релакс і сеанси для вагітних. Можу приїхати до клієнта додому в Києві.",
		address: "вул. Велика Васильківська, 18, Київ",
		city: KYIV,
		homeVisitTravelNoteEn: "Usually 30–40 minutes within central Kyiv.",
		homeVisitTravelNoteUk: "Зазвичай 30–40 хвилин у межах центру Києва.",
	},
	{
		email: "demo.catalog.taras@test.local",
		slug: "demo-taras-melnyk",
		nameEn: "Taras Melnyk",
		nameUk: "Тарас Мельник",
		phone: "+380501110003",
		image: "/media/demo-masseurs/demo-masseur-taras.jpg",
		yearsOfExperience: 15,
		acceptsChildren: false,
		professionLabels: '["osteopath","masseur"]',
		servicePlaces: '["private_office"]',
		massageTypes: '["therapeutic","classic","cupping"]',
		descriptionEn:
			"Therapeutic focus on back and neck. Quiet room, no rush between clients.",
		descriptionUk:
			"Терапевтичний фокус на спині та шиї. Тихе кабінетне місце, без поспіху між клієнтами.",
		address: "бул. Лесі Українки, 7, Київ",
		city: KYIV,
	},
	{
		email: "demo.catalog.iryna@test.local",
		slug: "demo-iryna-savchuk",
		nameEn: "Iryna Savchuk",
		nameUk: "Ірина Савчук",
		phone: "+380501110004",
		image: "/media/demo-masseurs/demo-masseur-iryna.jpg",
		yearsOfExperience: 9,
		acceptsChildren: true,
		professionLabels: '["masseur","rehabilitation_specialist"]',
		servicePlaces: '["clinic","private_office","home_visit"]',
		massageTypes: '["relaxing","classic","hot_stone"]',
		descriptionEn:
			"Recovery after training and long desk days. Soft pacing, clear home-visit notes.",
		descriptionUk:
			"Відновлення після тренувань і довгого сидіння. М’який темп, зрозумілі нотатки для виїзду.",
		address: "вул. Антоновича, 55, Київ",
		city: KYIV,
		homeVisitTravelNoteEn: "Ask about traffic; evenings may need extra buffer.",
		homeVisitTravelNoteUk:
			"Уточнюйте трафік; увечері може знадобитися додатковий запас часу.",
	},
	{
		email: "demo.catalog.serhii@test.local",
		slug: "demo-serhii-tkachenko",
		nameEn: "Serhii Tkachenko",
		nameUk: "Сергій Ткаченко",
		phone: "+380501110005",
		image: "/media/demo-masseurs/demo-masseur-serhii.jpg",
		yearsOfExperience: 3,
		acceptsChildren: false,
		professionLabels: '["rehabilitation_specialist","masseur","physiotherapist"]',
		servicePlaces: '["sports_center","clinic"]',
		massageTypes: '["sports","classic","relaxing"]',
		descriptionEn:
			"Young rehab-oriented practice near sports venues. Straightforward booking, clear slots.",
		descriptionUk:
			"Молода реабілітаційна практика біля спортмайданчиків. Просте бронювання, зрозумілі слоти.",
		address: "пр. Перемоги, 50, Київ",
		city: KYIV,
	},
	// Zhytomyr ×2
	{
		email: "demo.catalog.oksana@test.local",
		slug: "demo-oksana-petrenko",
		nameEn: "Oksana Petrenko",
		nameUk: "Оксана Петренко",
		phone: "+380501110006",
		image: "/media/demo-masseurs/demo-masseur-oksana.jpg",
		yearsOfExperience: 11,
		acceptsChildren: true,
		professionLabels: '["masseur","manual_therapist"]',
		servicePlaces: '["private_office","home_visit"]',
		massageTypes: '["classic","relaxing","therapeutic"]',
		descriptionEn:
			"Classic and therapeutic sessions in Zhytomyr. Calm room and optional home visits.",
		descriptionUk:
			"Класичний і терапевтичний масаж у Житомирі. Спокійний кабінет і виїзд додому за домовленістю.",
		address: "вул. Київська, 28, Житомир",
		city: ZHYTOMYR,
		homeVisitTravelNoteEn: "Usually within 20–30 minutes across Zhytomyr.",
		homeVisitTravelNoteUk: "Зазвичай 20–30 хвилин у межах Житомира.",
	},
	{
		email: "demo.catalog.oleh@test.local",
		slug: "demo-oleh-shevchenko",
		nameEn: "Oleh Shevchenko",
		nameUk: "Олег Шевченко",
		phone: "+380501110007",
		image: "/media/demo-masseurs/demo-masseur-oleh.jpg",
		yearsOfExperience: 7,
		acceptsChildren: false,
		professionLabels: '["masseur","physiotherapist"]',
		servicePlaces: '["clinic","private_office"]',
		massageTypes: '["sports","deep_tissue","classic"]',
		descriptionEn:
			"Sports-oriented practice in Zhytomyr. Clear pressure and recovery focus.",
		descriptionUk:
			"Спортивна практика в Житомирі. Зрозумілий тиск і фокус на відновленні.",
		address: "вул. Велика Бердичівська, 12, Житомир",
		city: ZHYTOMYR,
	},
	// Korostyshiv ×2
	{
		email: "demo.catalog.sofia@test.local",
		slug: "demo-sofia-kravchuk",
		nameEn: "Sofia Kravchuk",
		nameUk: "Софія Кравчук",
		phone: "+380501110008",
		image: "/media/demo-masseurs/demo-masseur-sofia.jpg",
		yearsOfExperience: 4,
		acceptsChildren: true,
		professionLabels: '["physiotherapist","masseur"]',
		servicePlaces: '["private_office","home_visit"]',
		massageTypes: '["relaxing","classic","prenatal"]',
		descriptionEn:
			"Gentle physio-minded sessions in Korostyshiv. Home visits on request.",
		descriptionUk:
			"М’які фізіо-орієнтовані сеанси в Коростишеві. Виїзд додому за запитом.",
		address: "вул. Героїв Майдану, 5, Коростишів",
		city: KOROSTYSHIV,
		homeVisitTravelNoteEn: "Korostyshiv and nearby villages by arrangement.",
		homeVisitTravelNoteUk: "Коростишів і близькі села за домовленістю.",
	},
	{
		email: "demo.catalog.natalia@test.local",
		slug: "demo-natalia-honchar",
		nameEn: "Natalia Honchar",
		nameUk: "Наталія Гончар",
		phone: "+380501110009",
		image: "/media/demo-masseurs/demo-masseur-natalia.jpg",
		yearsOfExperience: 8,
		acceptsChildren: false,
		professionLabels: '["masseur","rehabilitation_specialist"]',
		servicePlaces: '["private_office","clinic"]',
		massageTypes: '["therapeutic","classic","hot_stone"]',
		descriptionEn:
			"Therapeutic and recovery work in Korostyshiv. Quiet private office.",
		descriptionUk:
			"Терапевтична робота та відновлення в Коростишеві. Тихий приватний кабінет.",
		address: "вул. Леніна, 19, Коростишів",
		city: KOROSTYSHIV,
	},
	// Lviv ×2
	{
		email: "demo.catalog.yulia@test.local",
		slug: "demo-yulia-romaniv",
		nameEn: "Yulia Romaniv",
		nameUk: "Юлія Романів",
		phone: "+380501110010",
		image: "/media/demo-masseurs/demo-masseur-yulia.jpg",
		yearsOfExperience: 6,
		acceptsChildren: true,
		professionLabels: '["masseur","manual_therapist"]',
		servicePlaces: '["private_office","home_visit","clinic"]',
		massageTypes: '["relaxing","aromatherapy","classic"]',
		descriptionEn:
			"Relaxing and manual therapy in Lviv. Flexible home-visit windows.",
		descriptionUk:
			"Релакс і мануальна терапія у Львові. Гнучкі вікна для виїзду додому.",
		address: "вул. Франка, 33, Львів",
		city: LVIV,
		homeVisitTravelNoteEn: "Central Lviv usually 25–40 minutes.",
		homeVisitTravelNoteUk: "Центр Львова зазвичай 25–40 хвилин.",
	},
	{
		email: "demo.catalog.bohdan@test.local",
		slug: "demo-bohdan-lys",
		nameEn: "Bohdan Lys",
		nameUk: "Богдан Лис",
		phone: "+380501110011",
		image: "/media/demo-masseurs/demo-masseur-bohdan.jpg",
		yearsOfExperience: 14,
		acceptsChildren: false,
		professionLabels: '["osteopath","masseur","manual_therapist"]',
		servicePlaces: '["private_office"]',
		massageTypes: '["therapeutic","deep_tissue","classic"]',
		descriptionEn:
			"Deep therapeutic focus in Lviv. Longer sessions, unhurried pace.",
		descriptionUk:
			"Глибокий терапевтичний фокус у Львові. Довші сеанси, без поспіху.",
		address: "пр. Шевченка, 8, Львів",
		city: LVIV,
	},
];

async function ensureAvailability(masseurId: string) {
	const existing = await prisma.availabilitySlot.count({
		where: { masseurId },
	});
	if (existing > 0) return;

	const start = new Date();
	start.setUTCDate(start.getUTCDate() + 2);
	start.setUTCHours(10, 0, 0, 0);
	const end = new Date(start.getTime() + 60 * 60 * 1000);
	await prisma.availabilitySlot.create({
		data: { masseurId, start, end },
	});
}

async function upsertDemo(item: DemoMasseur, passwordHash: string) {
	const hasHomeVisit = item.servicePlaces.includes("home_visit");
	const cityFields = item.city;
	const masseur = await prisma.user.upsert({
		where: { email_portal: { email: item.email, portal: "masseur" } },
		create: {
			email: item.email,
			portal: "masseur",
			slug: item.slug,
			name: item.nameUk,
			nameEn: item.nameEn,
			nameUk: item.nameUk,
			phone: item.phone,
			passwordHash,
			emailVerified: new Date(),
			image: item.image,
			yearsOfExperience: item.yearsOfExperience,
			acceptsChildren: item.acceptsChildren,
			professionLabels: item.professionLabels,
			servicePlaces: item.servicePlaces,
			massageTypes: item.massageTypes,
			descriptionEn: item.descriptionEn,
			descriptionUk: item.descriptionUk,
			timezone: ZONE,
			bookingLeadHours: 2,
			cancelCutoffHours: 2,
			homeVisitMinHours: 2,
			homeVisitTravelNoteEn: hasHomeVisit
				? item.homeVisitTravelNoteEn ?? null
				: null,
			homeVisitTravelNoteUk: hasHomeVisit
				? item.homeVisitTravelNoteUk ?? null
				: null,
			...cityFields,
		},
		update: {
			slug: item.slug,
			name: item.nameUk,
			nameEn: item.nameEn,
			nameUk: item.nameUk,
			phone: item.phone,
			passwordHash,
			emailVerified: new Date(),
			image: item.image,
			yearsOfExperience: item.yearsOfExperience,
			acceptsChildren: item.acceptsChildren,
			professionLabels: item.professionLabels,
			servicePlaces: item.servicePlaces,
			massageTypes: item.massageTypes,
			descriptionEn: item.descriptionEn,
			descriptionUk: item.descriptionUk,
			timezone: ZONE,
			deletedAt: null,
			blockedAt: null,
			homeVisitMinHours: 2,
			homeVisitTravelNoteEn: hasHomeVisit
				? item.homeVisitTravelNoteEn ?? null
				: null,
			homeVisitTravelNoteUk: hasHomeVisit
				? item.homeVisitTravelNoteUk ?? null
				: null,
			...cityFields,
		},
		select: { id: true, slug: true, cityNameEn: true },
	});

	await prisma.masseurAddress.deleteMany({ where: { userId: masseur.id } });
	await prisma.masseurAddress.create({
		data: { userId: masseur.id, text: item.address, sortOrder: 0 },
	});
	await ensureAvailability(masseur.id);
	return masseur;
}

async function updateOlenaPortrait() {
	const image = "/media/demo-masseurs/demo-masseur-olena.jpg";
	const result = await prisma.user.updateMany({
		where: {
			OR: [
				{ slug: "e2e-public-profile-masseur" },
				{ email: "e2e-masseur-public-profile@test.local" },
			],
			portal: "masseur",
		},
		data: { image },
	});
	return { image, updated: result.count };
}

async function main() {
	const passwordHash = await hash(PASSWORD, 12);
	const olena = await updateOlenaPortrait();
	const created: { slug: string; email: string; city: string }[] = [];
	for (const item of DEMO) {
		const row = await upsertDemo(item, passwordHash);
		created.push({
			slug: row.slug!,
			email: item.email,
			city: row.cityNameEn ?? item.city.cityNameEn,
		});
	}
	console.log(
		JSON.stringify(
			{
				olenaPortrait: olena,
				demoMasseurs: created,
				password: PASSWORD,
			},
			null,
			2,
		),
	);
}

main()
	.catch((error) => {
		console.error(error);
		process.exit(1);
	})
	.finally(async () => {
		await prisma.$disconnect();
	});
