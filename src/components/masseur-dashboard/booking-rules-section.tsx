import { Button } from '@/components/form/button';
import { FieldLabel } from '@/components/form/field-label';
import { Select } from '@/components/form/select';
import { SectionCard } from '@/components/section-card';
import { SectionTitle } from '@/components/section-title';
import type { Dictionary, Locale } from '@/lib/i18n';
import {
	BOOKING_LEAD_HOURS_OPTIONS,
	CANCEL_CUTOFF_HOURS_OPTIONS,
	REMINDER_HOURS_OPTIONS,
	type BookingLeadHours,
	type CancelCutoffHours,
	type ReminderHours,
} from '@/lib/booking-constants';
import type { ResolvedReminderHours } from '@/lib/booking-reminder';

const hoursPluralRules: Record<Locale, Intl.PluralRules> = {
	en: new Intl.PluralRules('en'),
	uk: new Intl.PluralRules('uk'),
};

function bookingRulesHoursLabel(hours: number, locale: Locale, t: Dictionary) {
	const category = hoursPluralRules[locale].select(hours);
	const template =
		category === 'one'
			? t.bookingRulesHoursOne
			: category === 'few'
				? t.bookingRulesHoursFew
				: t.bookingRulesHoursMany;
	return template.replaceAll('{n}', String(hours));
}

export type BookingRulesSectionProps = {
	t: Dictionary;
	locale: Locale;
	bookingLeadHours: BookingLeadHours;
	onBookingLeadHoursChange: (value: BookingLeadHours) => void;
	cancelCutoffHours: CancelCutoffHours;
	onCancelCutoffHoursChange: (value: CancelCutoffHours) => void;
	reminderHours: ResolvedReminderHours;
	onReminderHoursChange: (value: ResolvedReminderHours) => void;
	bookingRulesPending: boolean;
	onSaveBookingRules: () => void;
};

export function BookingRulesSection({
	t,
	locale,
	bookingLeadHours,
	onBookingLeadHoursChange,
	cancelCutoffHours,
	onCancelCutoffHoursChange,
	reminderHours,
	onReminderHoursChange,
	bookingRulesPending,
	onSaveBookingRules,
}: BookingRulesSectionProps) {
	return (
		<SectionCard className='mt-10'>
			<div className='mb-6 text-left'>
				<SectionTitle>{t.bookingRulesTitle}</SectionTitle>
				<p className='mt-2 text-sm text-muted'>{t.bookingRulesSupport}</p>
			</div>

			{/*
			  Mobile: each field stacks as its own block.
			  sm+: display:contents lifts children into one 3-col grid so labels /
			  selects / hints share rows and selects stay aligned.
			*/}
			<div className='grid gap-5 sm:grid-cols-3 sm:gap-x-5 sm:gap-y-1.5'>
				<div className='min-w-0 text-left sm:contents'>
					<FieldLabel
						as='label'
						htmlFor='booking-lead-hours'
						size='md'
						className='sm:col-start-1 sm:row-start-1'
					>
						{t.bookingLeadHoursLabel}
					</FieldLabel>
					<Select
						id='booking-lead-hours'
						fullWidth
						value={bookingLeadHours}
						onChange={event => {
							const next = Number(event.target.value) as BookingLeadHours;
							onBookingLeadHoursChange(next);
							if (cancelCutoffHours < next) {
								onCancelCutoffHoursChange(next);
							}
						}}
						className='sm:col-start-1 sm:row-start-2'
					>
						{BOOKING_LEAD_HOURS_OPTIONS.map(hours => (
							<option key={hours} value={hours}>
								{bookingRulesHoursLabel(hours, locale, t)}
							</option>
						))}
					</Select>
					<span className='mt-1.5 block text-sm text-muted sm:col-start-1 sm:row-start-3'>
						{t.bookingLeadHoursSupport}
					</span>
				</div>

				<div className='min-w-0 text-left sm:contents'>
					<FieldLabel
						as='label'
						htmlFor='booking-cancel-cutoff-hours'
						size='md'
						className='sm:col-start-2 sm:row-start-1'
					>
						{t.cancelCutoffHoursLabel}
					</FieldLabel>
					<Select
						id='booking-cancel-cutoff-hours'
						fullWidth
						value={cancelCutoffHours}
						onChange={event =>
							onCancelCutoffHoursChange(Number(event.target.value) as CancelCutoffHours)
						}
						className='sm:col-start-2 sm:row-start-2'
					>
						{CANCEL_CUTOFF_HOURS_OPTIONS.filter(hours => hours >= bookingLeadHours).map(
							hours => (
								<option key={hours} value={hours}>
									{bookingRulesHoursLabel(hours, locale, t)}
								</option>
							),
						)}
					</Select>
					<span className='mt-1.5 block text-sm text-muted sm:col-start-2 sm:row-start-3'>
						{t.cancelCutoffHoursSupport}
					</span>
				</div>

				<div className='min-w-0 text-left sm:contents'>
					<FieldLabel
						as='label'
						htmlFor='booking-reminder-hours'
						size='md'
						className='sm:col-start-3 sm:row-start-1'
					>
						{t.reminderHoursLabel}
					</FieldLabel>
					<Select
						id='booking-reminder-hours'
						fullWidth
						value={reminderHours === null ? 'off' : String(reminderHours)}
						onChange={event => {
							const raw = event.target.value;
							if (raw === 'off') {
								onReminderHoursChange(null);
								return;
							}
							onReminderHoursChange(Number(raw) as ReminderHours);
						}}
						className='sm:col-start-3 sm:row-start-2'
					>
						<option value='off'>{t.reminderHoursOff}</option>
						{REMINDER_HOURS_OPTIONS.map(hours => (
							<option key={hours} value={hours}>
								{bookingRulesHoursLabel(hours, locale, t)}
							</option>
						))}
					</Select>
					<span className='mt-1.5 block text-sm text-muted sm:col-start-3 sm:row-start-3'>
						{t.reminderHoursSupport}
					</span>
				</div>
			</div>

			<div className='mt-5'>
				<Button disabled={bookingRulesPending} onClick={onSaveBookingRules}>
					{bookingRulesPending ? t.authPleaseWait : t.bookingRulesSave}
				</Button>
			</div>
		</SectionCard>
	);
}
