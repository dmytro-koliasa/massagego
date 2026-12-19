import type { Metadata } from "next";
import { SUPPORT_EMAIL } from "@/lib/support";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AboutHowItWorks } from "@/components/about-how-it-works";
import { BackNavLink } from "@/components/back-nav-link";
import { ABOUT_HERO_IMAGE } from "@/lib/about-media";
import { isLocale, localizeMarketingPath } from "@/lib/i18n/routing";
import { mainContentProps } from "@/lib/main-content";
import { publicPageMetadata } from "@/lib/seo/public-metadata";

type PageProps = {
	params: Promise<{ locale: string }>;
};

export async function generateMetadata({
	params,
}: PageProps): Promise<Metadata> {
	const { locale: raw } = await params;
	if (!isLocale(raw)) return {};
	return publicPageMetadata("/about", raw);
}


const copy = {
	en: {
		title: "About Us",
		mission: "Caring hands. Clearer booking. Deeper rest.",
		heroAlt:
			"Two therapists working together beside a treatment table in a calm studio",
		paragraphs: [
			"MassageGo is a cozy place where independent massage therapists and clients meet to schedule sessions — not a spa chain, and not an employer of therapists.",
			"Clients browse listed practitioners, book sixty-minute slots (including home visits), manage upcoming sessions, and leave public reviews. Masseurs run a practice page, set availability, take walk-ins (a session the masseur books the client onto themselves), and can publish a public card for discovery.",
			"We focus on scheduling, profiles, and notices — email, optional Telegram, and an in-app inbox (notifications inside MassageGo). Prices and payments stay between you and the therapist; the product does not take payment for sessions.",
			"Trust is built into the flow: separate client and masseur portals, cancellation cutoffs, complaints for admin review, and self-service account controls. Public reviews show what people wrote; professions on profiles are self-stated.",
			"The tone of the product matches the work — cozy, practical booking so the session itself can stay unhurried. If something breaks or you need help with your account, write to support; Privacy and Terms spell out the legal detail.",
		],
		howHeading: "How it works",
		howSteps: [
			{
				title: "Choose your path",
				body: "Open MassageGo as a client or as a masseur and create the matching account.",
			},
			{
				title: "Set up or explore",
				body: "Masseurs fill the practice page and calendar. Clients browse therapists and open a profile.",
			},
			{
				title: "Book and stay notified",
				body: "Reserve a sixty-minute slot, get reminders, and manage changes in the app.",
			},
		] as const,
		clientsHeading: "For clients",
		clients: [
			"Find therapists and book calm sixty-minute sessions",
			"Choose place types, including home visits when offered",
			"Cancel within the app’s rules and get booking notices",
			"Leave a public star rating and short review",
		],
		masseursHeading: "For masseurs",
		masseurs: [
			"Run a practice page with types, places, and gallery",
			"Publish availability and take walk-in bookings (a session the masseur books the client onto themselves)",
			"Optional public card for search and sharing",
			"Reply to reviews and keep a private note on clients",
		],
		contactsHeading: "Contacts",
		contactsIntro:
			"Support for accounts, bookings, and privacy questions:",
		contactsEmailLabel: "Email",
		contactsLegal:
			"For how we handle data and the rules of use, see our",
		privacyLink: "Privacy Policy",
		termsLink: "Terms of Service",
		and: "and",
		back: "Back to home",
	},
	uk: {
		title: "Про Нас",
		mission: "Дбайливі руки. Зрозумілий запис. Глибокий спокій.",
		heroAlt:
			"Два масажисти працюють разом біля кушетки в спокійній студії",
		paragraphs: [
			"MassageGo — затишне місце, де незалежні масажисти й клієнти зустрічаються, щоб планувати сеанси. Це не мережа салонів і не роботодавець для масажистів.",
			"Клієнти переглядають фахівців, бронюють слоти по шістдесят хвилин (зокрема з виїздом додому), керують майбутніми сеансами й залишають публічні відгуки. Масажисти ведуть сторінку практики, доступність, walk-in (сеанс, на який масажист записує клієнта сам) і можуть увімкнути публічну картку для пошуку.",
			"Ми зосереджені на розкладі, профілях і сповіщеннях — email, за бажанням Telegram і in-app inbox (сповіщення всередині MassageGo). Ціни й оплата лишаються між вами та масажистом; сервіс не приймає оплату за сеанси.",
			"Довіра закладена в процес: окремі портали клієнта й масажиста, правила скасування, скарги для розгляду адміном і самостійне керування акаунтом. Публічні відгуки показують написане людьми; професії в профілі — самозаявлені.",
			"Тон продукту відповідає роботі — затишний, практичний запис, щоб сам сеанс міг лишатися неквапливим. Якщо щось зламалось або потрібна допомога з акаунтом, напишіть у підтримку; деталі — у Політиці конфіденційності та Умовах використання.",
		],
		howHeading: "Як це працює",
		howSteps: [
			{
				title: "Оберіть шлях",
				body: "Зайдіть у MassageGo як клієнт або як масажист і створіть відповідний акаунт.",
			},
			{
				title: "Налаштуйте або шукайте",
				body: "Масажисти заповнюють сторінку практики й календар. Клієнти переглядають фахівців і відкривають профіль.",
			},
			{
				title: "Бронюйте й отримуйте сповіщення",
				body: "Забронюйте слот на шістдесят хвилин, отримуйте нагадування й керуйте змінами в застосунку.",
			},
		] as const,
		clientsHeading: "Для клієнтів",
		clients: [
			"Знаходьте масажистів і бронюйте спокійні сеанси на 60 хвилин",
			"Обирайте місце проведення, зокрема виїзд додому, якщо він є",
			"Скасовуйте в межах правил застосунку й отримуйте сповіщення",
			"Залишайте публічну оцінку зірками та короткий відгук",
		],
		masseursHeading: "Для масажистів",
		masseurs: [
			"Ведіть сторінку практики з типами, місцями й галереєю",
			"Публікуйте доступність і приймайте walk-in (сеанс, на який масажист записує клієнта сам)",
			"За бажанням — публічна картка для пошуку й поширення",
			"Відповідайте на відгуки й зберігайте приватні нотатки про клієнтів",
		],
		contactsHeading: "Контакти",
		contactsIntro:
			"Підтримка щодо акаунтів, бронювань і питань конфіденційності:",
		contactsEmailLabel: "Email",
		contactsLegal: "Як ми обробляємо дані та правила користування — у",
		privacyLink: "Політиці конфіденційності",
		termsLink: "Умовах використання",
		and: "та",
		back: "На головну",
	},
} as const;

/** Inline links are underlined always, not only on hover or by colour (#402). */
const inlineLinkClass =
	"rounded-sm text-accent underline underline-offset-2 hover:decoration-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]";

export default async function AboutPage({ params }: PageProps) {
	const { locale: raw } = await params;
	if (!isLocale(raw)) notFound();
	const locale = raw;
	const c = copy[locale];

	return (
		<main
			{...mainContentProps}
			className="mx-auto w-full max-w-page flex-1 px-[15px] py-10"
		>
			<h1 className="text-center font-display text-[37px] tracking-[-0.03em] text-foreground">
				{c.title}
			</h1>
			<p className="mt-3 text-center font-display text-[21px] tracking-[-0.02em] text-muted">
				{c.mission}
			</p>

			<figure className="mt-8 overflow-hidden rounded-2xl border border-surface-border">
				<Image
					src={ABOUT_HERO_IMAGE}
					alt={c.heroAlt}
					width={1600}
					height={900}
					className="h-auto w-full object-cover"
					priority
					sizes="(max-width: 768px) 100vw, 768px"
				/>
			</figure>

			<div className="mx-auto mt-8 w-full max-w-page-narrow space-y-5">
				{c.paragraphs.map((paragraph) => (
					<p
						key={paragraph.slice(0, 48)}
						className="text-lg leading-relaxed text-foreground"
					>
						{paragraph}
					</p>
				))}
			</div>

			<AboutHowItWorks heading={c.howHeading} steps={c.howSteps} />

			<div className="mx-auto mt-12 grid w-full max-w-page-narrow gap-8 sm:grid-cols-2">
				<section aria-labelledby="about-clients-heading">
					<h2
						id="about-clients-heading"
						className="text-[22px] font-semibold text-foreground"
					>
						{c.clientsHeading}
					</h2>
					<ul className="mt-3 list-disc space-y-2 pl-5 text-lg leading-relaxed text-muted">
						{c.clients.map((item) => (
							<li key={item}>{item}</li>
						))}
					</ul>
				</section>
				<section aria-labelledby="about-masseurs-heading">
					<h2
						id="about-masseurs-heading"
						className="text-[22px] font-semibold text-foreground"
					>
						{c.masseursHeading}
					</h2>
					<ul className="mt-3 list-disc space-y-2 pl-5 text-lg leading-relaxed text-muted">
						{c.masseurs.map((item) => (
							<li key={item}>{item}</li>
						))}
					</ul>
				</section>
			</div>

			<section
				className="mx-auto mt-12 w-full max-w-page-narrow"
				aria-labelledby="about-contacts-heading"
			>
				<h2
					id="about-contacts-heading"
					className="text-[22px] font-semibold text-foreground"
				>
					{c.contactsHeading}
				</h2>
				<p className="mt-3 text-lg leading-relaxed text-muted">
					{c.contactsIntro}
				</p>
				<p className="mt-2 text-lg text-foreground">
					<span className="text-muted">{c.contactsEmailLabel}: </span>
					<a
						href={`mailto:${SUPPORT_EMAIL}`}
						className={`font-semibold ${inlineLinkClass}`}
					>
						{SUPPORT_EMAIL}
					</a>
				</p>
				<p className="mt-4 text-lg leading-relaxed text-muted">
					{c.contactsLegal}{" "}
					<Link
						href={localizeMarketingPath("/privacy", locale)}
						className={inlineLinkClass}
					>
						{c.privacyLink}
					</Link>{" "}
					{c.and}{" "}
					<Link
						href={localizeMarketingPath("/terms", locale)}
						className={inlineLinkClass}
					>
						{c.termsLink}
					</Link>
					.
				</p>
			</section>

			<div className="mx-auto w-full max-w-page-narrow">
				<BackNavLink
					href={localizeMarketingPath("/", locale)}
					className="mt-10 !text-[18px] font-normal"
				>
					{c.back}
				</BackNavLink>
			</div>
		</main>
	);
}
