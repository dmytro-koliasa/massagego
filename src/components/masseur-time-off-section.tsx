'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/form/button';
import { Input } from '@/components/form/input';
import { useLanguage } from '@/components/language-provider';
import { SCHEDULE_CHANGED_EVENT } from '@/components/masseur-today-section';
import { SectionCard } from '@/components/section-card';
import { SectionTitle } from '@/components/section-title';
import { DAY_END_HOUR, DAY_START_HOUR } from '@/lib/booking-constants';
import { displayBookingClientName } from '@/lib/deleted-user';
import { timeZoneLabel } from '@/lib/masseur-time';
import type { TimeOffInput } from '@/lib/time-off-period';

type Period = { id: string; start: string; end: string };
type Conflict = { bookingId: string; start: string; clientName: string };
type Preview = { hiddenHours: number; conflicts: Conflict[] };
type Form = { mode: 'days' | 'hours'; fromDate: string; toDate: string; fromHour: number; toHour: number };

const EMPTY: Form = { mode: 'days', fromDate: '', toDate: '', fromHour: 13, toHour: 14 };
const HOURS = Array.from({ length: DAY_END_HOUR - DAY_START_HOUR + 1 }, (_, i) => DAY_START_HOUR + i);
const selectClass = 'h-11 w-full rounded-lg border border-surface-border bg-background px-3 text-foreground';

/** Wall-clock parts of an instant in `zone`, for filling the form again. */
function parts(iso: string, zone: string) {
	const values = Object.fromEntries(
		new Intl.DateTimeFormat('en-CA', {
			timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23',
		}).formatToParts(new Date(iso)).map(part => [part.type, part.value]),
	);
	return { date: `${values.year}-${values.month}-${values.day}`, hour: Number(values.hour) };
}

function isWholeDays(period: Period, zone: string) {
	return parts(period.start, zone).hour === 0 && parts(period.end, zone).hour === 0;
}

export function MasseurTimeOffSection({ onChanged }: { onChanged: () => void }) {
	const { t, locale } = useLanguage();
	const [periods, setPeriods] = useState<Period[] | null>(null);
	const [zone, setZone] = useState('UTC');
	const [form, setForm] = useState<Form>(EMPTY);
	const [editing, setEditing] = useState<string | null>(null);
	const [preview, setPreview] = useState<Preview | null>(null);
	const [pending, setPending] = useState(false);

	const load = useCallback(async () => {
		try {
			const response = await fetch('/api/masseur/time-off', { cache: 'no-store' });
			if (!response.ok) throw new Error('load_failed');
			const data = (await response.json()) as { timeZone: string; periods: Period[] };
			setZone(data.timeZone);
			setPeriods(data.periods);
		} catch {
			toast.error(t.timeOffError);
		}
	}, [t.timeOffError]);

	useEffect(() => {
		const timer = window.setTimeout(() => void load(), 0);
		return () => window.clearTimeout(timer);
	}, [load]);

	function change(next: Partial<Form>) {
		setForm(current => ({ ...current, ...next }));
		setPreview(null);
	}

	function reset() {
		setForm(EMPTY);
		setEditing(null);
		setPreview(null);
	}

	function input(): TimeOffInput {
		return form.mode === 'days'
			? { mode: 'days', fromDate: form.fromDate, toDate: form.toDate }
			: { mode: 'hours', fromDate: form.fromDate, fromHour: form.fromHour, toHour: form.toHour };
	}

	function errorText(code: string | undefined) {
		if (code === 'invalid_period') return t.timeOffInvalid;
		if (code === 'period_overlap') return t.timeOffOverlap;
		return t.timeOffError;
	}

	async function send(isPreview: boolean) {
		setPending(true);
		try {
			const response = await fetch('/api/masseur/time-off', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ ...input(), preview: isPreview, id: editing ?? undefined }),
			});
			const data = (await response.json().catch(() => null)) as
				| (Partial<Preview> & { error?: string }) | null;
			if (data?.error === 'has_bookings') {
				setPreview({ hiddenHours: preview?.hiddenHours ?? 0, conflicts: data.conflicts ?? [] });
				return;
			}
			if (!response.ok || !data) {
				toast.error(errorText(data?.error));
				return;
			}
			if (isPreview) {
				setPreview({ hiddenHours: data.hiddenHours ?? 0, conflicts: data.conflicts ?? [] });
				return;
			}
			toast.success(t.timeOffSaved);
			reset();
			await load();
			changed();
		} catch {
			toast.error(t.timeOffError);
		} finally {
			setPending(false);
		}
	}

	function changed() {
		onChanged();
		window.dispatchEvent(new Event(SCHEDULE_CHANGED_EVENT));
	}

	async function remove(id: string) {
		setPending(true);
		try {
			const response = await fetch(`/api/masseur/time-off?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
			if (!response.ok) {
				toast.error(t.timeOffError);
				return;
			}
			if (editing === id) reset();
			await load();
			changed();
		} catch {
			toast.error(t.timeOffError);
		} finally {
			setPending(false);
		}
	}

	function edit(period: Period) {
		const from = parts(period.start, zone);
		const to = parts(period.end, zone);
		const days = isWholeDays(period, zone);
		// The end of a whole-day period is the midnight after its last day.
		const last = parts(new Date(Date.parse(period.end) - 1).toISOString(), zone);
		setForm({
			mode: days ? 'days' : 'hours',
			fromDate: from.date,
			toDate: days ? last.date : from.date,
			fromHour: days ? EMPTY.fromHour : from.hour,
			toHour: days ? EMPTY.toHour : to.hour || 24,
		});
		setEditing(period.id);
		setPreview(null);
	}

	const tag = locale === 'uk' ? 'uk-UA' : 'en-GB';
	const format = (iso: string, withTime: boolean) =>
		new Intl.DateTimeFormat(tag, {
			timeZone: zone, day: 'numeric', month: 'long', year: 'numeric',
			...(withTime ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } : {}),
		}).format(new Date(iso));
	const describe = (period: Period) => {
		if (!isWholeDays(period, zone)) return `${format(period.start, true)} – ${format(period.end, true)}`;
		const first = format(period.start, false);
		const last = format(new Date(Date.parse(period.end) - 1).toISOString(), false);
		return first === last ? first : `${first} – ${last}`;
	};
	const ready = form.fromDate && (form.mode === 'hours' || form.toDate);

	function submit(event: FormEvent) {
		event.preventDefault();
		if (ready) void send(true);
	}

	return (
		<SectionCard id='time-off' className='mt-8 scroll-mt-24' aria-labelledby='time-off-title'>
			<div className='mb-4 text-left'>
				<SectionTitle id='time-off-title'>{t.timeOffTitle}</SectionTitle>
				<p className='mt-1 text-sm text-muted'>{t.timeOffSupport}</p>
				{periods ? <p className='mt-1 text-sm text-muted'>{timeZoneLabel(zone, new Date())}</p> : null}
			</div>

			<form onSubmit={submit} className='space-y-4 text-left'>
				<fieldset className='flex flex-wrap gap-x-6 gap-y-2 text-sm text-foreground'>
					<legend className='sr-only'>{t.timeOffTitle}</legend>
					{(['days', 'hours'] as const).map(mode => (
						<label key={mode} className='flex items-center gap-2'>
							<input type='radio' name='time-off-mode' checked={form.mode === mode}
								onChange={() => change({ mode })} className='h-4 w-4 accent-[var(--accent)]' />
							{mode === 'days' ? t.timeOffModeDays : t.timeOffModeHours}
						</label>
					))}
				</fieldset>

				<div className='grid gap-4 sm:grid-cols-3'>
					<label className='block text-sm text-foreground'>
						{form.mode === 'days' ? t.timeOffFromDate : t.timeOffDate}
						<Input type='date' required value={form.fromDate} fullWidth
							onChange={event => change({ fromDate: event.target.value })} />
					</label>
					{form.mode === 'days' ? (
						<label className='block text-sm text-foreground'>
							{t.timeOffToDate}
							<Input type='date' required min={form.fromDate || undefined} value={form.toDate} fullWidth
								onChange={event => change({ toDate: event.target.value })} />
						</label>
					) : (
						<>
							<label className='block text-sm text-foreground'>
								{t.timeOffFromHour}
								<select className={selectClass} value={form.fromHour}
									onChange={event => change({ fromHour: Number(event.target.value) })}>
									{HOURS.slice(0, -1).map(hour => <option key={hour} value={hour}>{`${String(hour).padStart(2, '0')}:00`}</option>)}
								</select>
							</label>
							<label className='block text-sm text-foreground'>
								{t.timeOffToHour}
								<select className={selectClass} value={form.toHour}
									onChange={event => change({ toHour: Number(event.target.value) })}>
									{HOURS.slice(1).map(hour => <option key={hour} value={hour}>{`${String(hour).padStart(2, '0')}:00`}</option>)}
								</select>
							</label>
						</>
					)}
				</div>

				{preview ? (
					<div role='status' className='rounded-xl border border-surface-border p-4 text-sm text-foreground'>
						<p>{t.timeOffHidden.replace('{n}', String(preview.hiddenHours))}</p>
						{preview.conflicts.length > 0 ? (
							<>
								<p className='mt-2 font-medium'>{t.timeOffConflicts}</p>
								<ul className='mt-1 space-y-1'>
									{preview.conflicts.map(conflict => (
										<li key={conflict.bookingId}>
											<Link href={`/masseur/dashboard/sessions/${conflict.bookingId}`}
												className='text-accent underline underline-offset-2'>
												{format(conflict.start, true)} · {displayBookingClientName(conflict.clientName, locale)}
											</Link>
										</li>
									))}
								</ul>
							</>
						) : null}
					</div>
				) : null}

				<div className='flex flex-wrap gap-3'>
					<Button type='submit' variant='secondary' disabled={!ready || pending}>{t.timeOffCheck}</Button>
					{preview && preview.conflicts.length === 0 ? (
						<Button type='button' loading={pending} loadingLabel={t.authPleaseWait}
							onClick={() => void send(false)}>{t.timeOffApply}</Button>
					) : null}
					{editing ? <Button type='button' variant='ghost' onClick={reset}>{t.timeOffCancelEdit}</Button> : null}
				</div>
			</form>

			{periods && periods.length > 0 ? (
				<ul aria-label={t.timeOffList} className='mt-5 divide-y divide-surface-border text-left'>
					{periods.map(period => (
						<li key={period.id} className='flex flex-wrap items-center justify-between gap-3 py-3'>
							<span className='text-sm font-medium text-foreground'>{describe(period)}</span>
							<span className='flex gap-2'>
								<Button type='button' variant='secondary' disabled={pending} onClick={() => edit(period)}>{t.timeOffEdit}</Button>
								<Button type='button' variant='ghost' disabled={pending} onClick={() => void remove(period.id)}>{t.timeOffRemove}</Button>
							</span>
						</li>
					))}
				</ul>
			) : periods ? (
				<p className='mt-5 text-left text-sm text-muted'>{t.timeOffEmpty}</p>
			) : null}
		</SectionCard>
	);
}
