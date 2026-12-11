import { Button } from '@/components/form/button';
import { FieldLabel } from '@/components/form/field-label';
import { Select } from '@/components/form/select';
import { SectionCard } from '@/components/section-card';
import { SectionTitle } from '@/components/section-title';
import type { Dictionary } from '@/lib/i18n';
import {
	BOOKING_LEAD_HOURS_OPTIONS,
	CANCEL_CUTOFF_HOURS_OPTIONS,
	REMINDER_HOURS_OPTIONS,
	type BookingLeadHours,
	type CancelCutoffHours,
	type ReminderHours,
} from '@/lib/booking-constants';
import type { ResolvedReminderHours } from '@/lib/booking-reminder';

export type BookingRulesSectionProps = {
	t: Dictionary;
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

			<div className='grid gap-5 sm:grid-cols-2'>
				<label className='block text-left'>
					<FieldLabel size='md'>{t.bookingLeadHoursLabel}</FieldLabel>
					<Select
						fullWidth
						value={bookingLeadHours}
						onChange={event => {
							const next = Number(event.target.value) as BookingLeadHours;
							onBookingLeadHoursChange(next);
							if (cancelCutoffHours < next) {
								onCancelCutoffHoursChange(next);
							}
						}}
					>
						{BOOKING_LEAD_HOURS_OPTIONS.map(hours => (
							<option key={hours} value={hours}>
								{t.bookingRulesHours.replaceAll('{n}', String(hours))}
							</option>
						))}
					</Select>
					<span className='mt-1.5 block text-xs text-muted'>{t.bookingLeadHoursSupport}</span>
				</label>

				<label className='block text-left'>
					<FieldLabel size='md'>{t.cancelCutoffHoursLabel}</FieldLabel>
					<Select
						fullWidth
						value={cancelCutoffHours}
						onChange={event =>
							onCancelCutoffHoursChange(Number(event.target.value) as CancelCutoffHours)
						}
					>
						{CANCEL_CUTOFF_HOURS_OPTIONS.filter(hours => hours >= bookingLeadHours).map(
							hours => (
								<option key={hours} value={hours}>
									{t.bookingRulesHours.replaceAll('{n}', String(hours))}
								</option>
							),
						)}
					</Select>
					<span className='mt-1.5 block text-xs text-muted'>{t.cancelCutoffHoursSupport}</span>
				</label>

				<label className='block text-left sm:col-span-2'>
					<FieldLabel size='md'>{t.reminderHoursLabel}</FieldLabel>
					<Select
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
						className='sm:max-w-md'
					>
						<option value='off'>{t.reminderHoursOff}</option>
						{REMINDER_HOURS_OPTIONS.map(hours => (
							<option key={hours} value={hours}>
								{t.bookingRulesHours.replaceAll('{n}', String(hours))}
							</option>
						))}
					</Select>
					<span className='mt-1.5 block text-xs text-muted'>{t.reminderHoursSupport}</span>
				</label>
			</div>

			<div className='mt-5'>
				<Button disabled={bookingRulesPending} onClick={onSaveBookingRules}>
					{bookingRulesPending ? t.authPleaseWait : t.bookingRulesSave}
				</Button>
			</div>
		</SectionCard>
	);
}