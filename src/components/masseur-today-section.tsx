'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/form/button';
import { useLanguage } from '@/components/language-provider';
import { Preloader } from '@/components/preloader';
import { SectionCard } from '@/components/section-card';
import { SectionTitle } from '@/components/section-title';
import { servicePlaceLabel } from '@/components/service-place-labels';
import { SLOT_MS } from '@/lib/booking-constants';
import { formatHourRange } from '@/lib/calendar-time';
import { displayBookingClientName } from '@/lib/deleted-user';
import { getMassageTypeLabel } from '@/lib/massage-types';
import { timeZoneLabel } from '@/lib/masseur-time';
import type { MasseurToday, TodaySession } from '@/lib/masseur-today';
import { isServicePlaceId } from '@/lib/service-places';

export const SCHEDULE_CHANGED_EVENT = 'massagego:schedule-changed';

const linkClass =
	'rounded-sm text-sm font-medium text-accent underline underline-offset-2 hover:decoration-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]';

export function MasseurTodaySection() {
	const { t, locale } = useLanguage();
	const [data, setData] = useState<MasseurToday | null>(null);
	const [failed, setFailed] = useState(false);
	const [pending, setPending] = useState(false);

	const load = useCallback(async () => {
		setPending(true);
		try {
			const response = await fetch('/api/masseur/today', { cache: 'no-store' });
			if (!response.ok) throw new Error('load_failed');
			setData((await response.json()) as MasseurToday);
			setFailed(false);
		} catch {
			setFailed(true);
		} finally {
			setPending(false);
		}
	}, []);

	useEffect(() => {
		const timer = window.setTimeout(() => void load(), 0);
		const reload = () => void load();
		const onVisible = () => {
			if (document.visibilityState === 'visible') void load();
		};
		window.addEventListener(SCHEDULE_CHANGED_EVENT, reload);
		document.addEventListener('visibilitychange', onVisible);
		return () => {
			window.clearTimeout(timer);
			window.removeEventListener(SCHEDULE_CHANGED_EVENT, reload);
			document.removeEventListener('visibilitychange', onVisible);
		};
	}, [load]);

	const tag = locale === 'uk' ? 'uk-UA' : 'en-GB';
	const zone = data?.timeZone ?? 'UTC';
	const day = (iso: string) =>
		new Intl.DateTimeFormat(tag, {
			timeZone: zone,
			weekday: 'long',
			day: 'numeric',
			month: 'long',
		}).format(new Date(iso));
	const hours = (start: string, end: string) => {
		const range = formatHourRange(new Date(start), new Date(end), locale, zone);
		return `${range.start}–${range.end}`;
	};
	const calendarLink = (start: string) => (
		<Link
			href={`/masseur/dashboard?slot=${encodeURIComponent(start)}`}
			scroll={false}
			className={linkClass}
		>
			{t.todayInCalendar}
		</Link>
	);

	function sessionFacts(session: TodaySession) {
		return [
			displayBookingClientName(session.clientName, locale),
			session.massageType ? getMassageTypeLabel(session.massageType, locale) : null,
			isServicePlaceId(session.servicePlace) ? servicePlaceLabel(t, session.servicePlace) : null,
			session.manual ? t.todayManual : null,
		]
			.filter(Boolean)
			.join(' · ');
	}

	const sessionLinks = (session: TodaySession) => (
		<p className='mt-1 flex flex-wrap gap-x-4 gap-y-1'>
			<Link href={`/masseur/dashboard/sessions/${session.bookingId}`} className={linkClass}>
				{t.todayOpenSession}
			</Link>
			{calendarLink(session.start)}
		</p>
	);

	const hasSessions = data?.entries.some((entry) => entry.kind === 'session') ?? false;

	return (
		<SectionCard id='today' className='mt-6'>
			<div className='flex flex-wrap items-start justify-between gap-3 text-left'>
				<div>
					<SectionTitle>{t.todayTitle}</SectionTitle>
					{data ? (
						<p className='mt-1 text-sm text-muted'>
							{day(data.now)} · {timeZoneLabel(zone, new Date(data.now))}
						</p>
					) : null}
				</div>
				<Button variant='secondary' loading={pending} loadingLabel={t.authPleaseWait} onClick={() => void load()}>
					{t.todayRefresh}
				</Button>
			</div>

			{failed ? (
				<p role='alert' className='mt-4 text-left text-sm text-muted'>{t.todayError}</p>
			) : null}
			{!data ? (failed ? null : <Preloader />) : (
				<div className='text-left'>
					<div className='mt-4 rounded-xl border border-surface-border p-4'>
						<h3 className='text-sm font-semibold text-muted'>{t.todayNextVisit}</h3>
						{data.next ? (
							<>
								<p className='mt-1 font-medium text-foreground'>
									{day(data.next.start)}, {hours(data.next.start, data.next.end)}
								</p>
								<p className='text-sm text-muted'>{sessionFacts(data.next)}</p>
								{sessionLinks(data.next)}
							</>
						) : (
							<p className='mt-1 text-sm text-muted'>{t.todayNoNextVisit}</p>
						)}
					</div>

					{!hasSessions ? (
						<p className='mt-4 text-sm text-foreground'>
							{data.hasPublishedHours ? t.todayNoBookings : t.todayNoHours}{' '}
							<a href='#masseur-availability' className={linkClass}>{t.todayManageSchedule}</a>
						</p>
					) : null}

					{data.entries.length > 0 ? (
						<ul aria-label={t.todayScheduleLabel} className='mt-3 divide-y divide-surface-border'>
							{data.entries.map((entry) => (
								<li key={entry.start} className='py-3'>
									<p className={`font-medium ${entry.kind === 'session' && entry.past ? 'text-muted' : 'text-foreground'}`}>
										{hours(entry.start, entry.end)}
										{entry.kind === 'session' && entry.past ? (
											<span className='ml-2 text-sm font-normal'>{t.todayPast}</span>
										) : null}
									</p>
									{entry.kind === 'session' ? (
										<>
											<p className='text-sm text-muted'>{sessionFacts(entry)}</p>
											{sessionLinks(entry)}
										</>
									) : (
										<p className='flex flex-wrap gap-x-4 text-sm text-muted'>
											{t.todayFree}
											{calendarLink(entry.start)}
										</p>
									)}
								</li>
							))}
						</ul>
					) : null}

					<h3 className='mt-4 text-sm font-semibold text-muted'>{t.todayChangesTitle}</h3>
					{data.changes.length === 0 ? (
						<p className='mt-1 text-sm text-muted'>{t.todayNoChanges}</p>
					) : (
						<ul aria-label={t.todayChangesTitle} className='mt-1 space-y-2'>
							{data.changes.map((change) => (
								<li key={`${change.kind}-${change.bookingId}`} className='text-sm'>
									<p className='text-foreground'>
										{change.kind === 'booked' ? t.todayChangeBooked : t.todayChangeCancelled}
										{': '}
										{displayBookingClientName(change.clientName, locale)}
										{' · '}
										{day(change.start)},{' '}
										{hours(change.start, new Date(Date.parse(change.start) + SLOT_MS).toISOString()).split('–')[0]}
									</p>
									<p className='text-muted'>
										{new Intl.DateTimeFormat(tag, {
											timeZone: zone,
											day: 'numeric',
											month: 'short',
											hour: '2-digit',
											minute: '2-digit',
											hour12: false,
										}).format(new Date(change.at))}{' '}
										<Link href={`/masseur/dashboard/sessions/${change.bookingId}`} className={linkClass}>
											{t.todayOpenSession}
										</Link>
									</p>
								</li>
							))}
						</ul>
					)}
				</div>
			)}
		</SectionCard>
	);
}
