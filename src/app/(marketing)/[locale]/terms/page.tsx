import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BackNavLink } from '@/components/back-nav-link';
import { isLocale, localizeMarketingPath } from '@/lib/i18n/routing';
import { publicPageMetadata } from '@/lib/seo/public-metadata';
import { mainContentProps } from '@/lib/main-content';

type PageProps = {
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { locale: raw } = await params;
  if (!isLocale(raw)) return {};
  return publicPageMetadata('/terms', raw);
}

const copy = {
  en: {
    title: 'Terms of Service',
    updated: 'Last updated: 5 December 2026',
    intro:
      'These Terms govern use of MassageGo by masseurs and clients. They describe the current product rules and may be updated after legal review before production use with real users.',
    sections: [
      {
        h: '1. Service',
        p: 'MassageGo provides tools to create profiles, publish availability, and book massage sessions between masseurs and clients. We are not a party to the massage service itself and do not employ masseurs or guarantee session quality.',
      },
      {
        h: '2. Accounts',
        p: 'Client and masseur portals are separate accounts. You must provide accurate information, keep credentials secure, and use only one identity per portal unless the product explicitly allows otherwise. You are responsible for activity under your account.',
      },
      {
        h: '3. Bookings and cancellations',
        p: 'Bookings follow the lead-time, window, and cancellation cutoff rules configured for each masseur and enforced by the application. Clients may need to give a cancellation reason. Walk-in bookings created by masseurs may not trigger client notifications.',
      },
      {
        h: '4. Notifications',
        p: 'Email is the primary notification channel. Telegram is optional after you connect the bot from the app. Critical events require at least one channel to remain enabled. Notices are informational and do not include phone numbers in message bodies.',
      },
      {
        h: '5. Phone confirmation',
        p: 'Optional phone confirmation via Telegram marks that the shared contact matches the phone on your account. It is not required to register or book. Masseurs may confirm a phone for their own account; the client “phone confirmed” mark is shown to masseurs on booking details.',
      },
      {
        h: '6. Acceptable use',
        p: 'You must not abuse the service, attempt unauthorized access, scrape personal data, spam, or post unlawful or harmful content. We may rate-limit sensitive actions. An administrator can block client and masseur accounts under the product rules.',
      },
      {
        h: '7. Content and profiles',
        p: 'You are responsible for profile text and images you upload. A masseur’s phone and address are visible to signed-in clients. If a masseur switches on a public page, anyone can see the name, photo, description, massage types, city and gallery on it, and search engines may index it; the phone and address are not shown there.',
      },
      {
        h: '8. Availability',
        p: 'We aim for reasonable uptime but do not warrant uninterrupted service. Features depending on third parties (email, Telegram, maps, hosting) may be unavailable when those providers are.',
      },
      {
        h: '9. Liability',
        p: 'To the extent permitted by law, MassageGo is provided “as is” for scheduling facilitation. We are not liable for disputes between masseurs and clients, missed sessions, or third-party service failures beyond what mandatory law requires.',
      },
      {
        h: '10. Changes',
        p: 'We may change these Terms as the product evolves. Continued use after an update constitutes acceptance of the revised Terms when they are published with a new “Last updated” date.',
      },
    ],
    back: 'Back to home',
  },
  uk: {
    title: 'Умови використання',
    updated: 'Оновлено: 5 грудня 2026',
    intro:
      'Ці Умови регулюють користування MassageGo масажистами та клієнтами. Вони описують поточні правила продукту й можуть бути оновлені після юридичного огляду перед роботою з реальними користувачами.',
    sections: [
      {
        h: '1. Сервіс',
        p: 'MassageGo надає інструменти для профілів, доступності та бронювання сеансів між масажистами й клієнтами. Ми не є стороною самого масажу, не наймаємо масажистів і не гарантуємо якість сеансу.',
      },
      {
        h: '2. Облікові записи',
        p: 'Портали клієнта й масажиста — окремі акаунти. Потрібно надавати точні дані, зберігати доступ і не використовувати чужі акаунти. Ви відповідаєте за дії у своєму обліковому записі.',
      },
      {
        h: '3. Бронювання та скасування',
        p: 'Бронювання підпорядковуються правилам lead-time, вікна й cutoff скасування кожного масажиста. Клієнту може знадобитися причина скасування. Walk-in від масажиста може не надсилати сповіщення клієнту.',
      },
      {
        h: '4. Сповіщення',
        p: 'Email — основний канал. Telegram опційний після підключення бота з застосунку. Для важливих подій має лишатися увімкненим хоча б один канал. Сповіщення інформаційні й не містять телефонів у тексті.',
      },
      {
        h: '5. Підтвердження телефону',
        p: 'Опційне підтвердження через Telegram позначає, що спільний контакт збігається з телефоном у акаунті. Воно не потрібне для реєстрації чи бронювання. Масажисти можуть підтвердити свій телефон; позначку клієнта бачить масажист у деталях бронювання.',
      },
      {
        h: '6. Прийнятне використання',
        p: 'Заборонено зловживати сервісом, намагатися отримати несанкціонований доступ, збирати чужі дані, спамити чи публікувати незаконний контент. Ми можемо обмежувати частоту чутливих дій. Адміністратор може блокувати облікові записи клієнта та масажиста згідно з правилами продукту.',
      },
      {
        h: '7. Контент і профілі',
        p: 'Ви відповідаєте за текст і зображення профілю. Телефон і адресу масажиста бачать клієнти, які увійшли. Якщо масажист увімкне публічну сторінку, будь-хто бачитиме на ній ім’я, фото, опис, види масажу, місто та галерею, а пошукові системи можуть її індексувати; телефону й адреси там немає.',
      },
      {
        h: '8. Доступність',
        p: 'Ми прагнемо стабільної роботи, але не гарантуємо безперервність. Функції, що залежать від третіх сторін (email, Telegram, карти, хостинг), можуть бути недоступні через них.',
      },
      {
        h: '9. Відповідальність',
        p: 'Наскільки дозволяє закон, MassageGo надається «як є» для організації розкладу. Ми не відповідаємо за суперечки між масажистом і клієнтом, пропущені сеанси чи збої третіх сторін понад вимоги обов’язкового права.',
      },
      {
        h: '10. Зміни',
        p: 'Ми можемо змінювати Умови разом із продуктом. Подальше користування після публікації оновлення з новою датою означає прийняття оновлених Умов.',
      },
    ],
    back: 'На головну',
  },
} as const;

export default async function TermsPage({ params }: PageProps) {
  const { locale: raw } = await params;
  if (!isLocale(raw)) notFound();
  const locale = raw;
  const c = copy[locale];

  return (
    <main {...mainContentProps} className="mx-auto w-full max-w-page-narrow flex-1 break-words px-[15px] py-10">
      <h1 className="text-center font-display text-[clamp(24px,8vw,37px)] tracking-[-0.03em] text-foreground">
        {c.title}
      </h1>
      <p className="mt-2 text-center font-display text-[15px] tracking-[-0.02em] text-muted">
        {c.updated}
      </p>
      <p className="mt-6 text-lg leading-relaxed text-foreground">{c.intro}</p>
      <div className="mt-8 space-y-6">
        {c.sections.map((section) => (
          <section key={section.h}>
            <h2 className="text-[22px] font-semibold text-foreground">{section.h}</h2>
            <p className="mt-2 text-lg leading-relaxed text-foreground">{section.p}</p>
          </section>
        ))}
      </div>
      <BackNavLink
        href={localizeMarketingPath('/', locale)}
        className="mt-10 !text-[18px] font-normal"
      >
        {c.back}
      </BackNavLink>
    </main>
  );
}
