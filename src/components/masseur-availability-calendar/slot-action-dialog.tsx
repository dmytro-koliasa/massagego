'use client';

import type { Country } from 'react-phone-number-input/max';
import type { Dispatch, FormEvent, SetStateAction } from 'react';
import PhoneInput from 'react-phone-number-input/max';
import flags from 'react-phone-number-input/flags';
import 'react-phone-number-input/style.css';
import { CommunicationLanguageList } from '@/components/communication-language-list';
import { Button } from '@/components/form/button';
import { FieldLabel } from '@/components/form/field-label';
import { Input } from '@/components/form/input';
import { Textarea } from '@/components/form/textarea';
import { BookingNote } from './booking-note';
import { Select } from '@/components/form/select';
import { ModalDialog } from '@/components/modal-dialog';
import { PHONE_COUNTRIES_ALLOWED } from '@/lib/phone-countries';
import {
	clampInternationalPhone,
	nationalPhoneInsert,
} from '@/lib/phone';
import { getMassageTypeLabel, type MassageTypeValue } from '@/lib/massage-types';
import type { HomeVisitMinHours } from '@/lib/home-visit-rules';
import { ADDRESS_MAX, NAME_MAX, NOTE_MAX } from '@/lib/validation';
import { SLOT_MS } from '@/lib/booking-constants';
import { formatHourRange } from '@/lib/calendar-time';
import { displayBookingClientName } from '@/lib/deleted-user';
import { isWithinClientBookingWindow } from '@/lib/masseur-time';
import type { Dictionary, Locale } from '@/lib/i18n';
import { servicePlaceLabel } from '@/components/service-place-labels';
import {
	isServicePlaceId,
	type ServicePlaceId,
} from '@/lib/service-places';
import { ClientTags } from './client-tags';
import { isSlotExpired } from './helpers';
import { SocialLinksRow } from '@/components/social-links-row';
import type { SlotActionState } from './types';

export type SlotActionDialogProps = {
	slotAction: SlotActionState;
	bookPending: boolean;
	resolvePending: boolean;
	bookName: string;
	setBookName: Dispatch<SetStateAction<string>>;
	bookPhone: string | undefined;
	setBookPhone: Dispatch<SetStateAction<string | undefined>>;
	bookPhoneCountry: Country;
	setBookPhoneCountry: Dispatch<SetStateAction<Country>>;
	bookMassageType: string;
	setBookMassageType: Dispatch<SetStateAction<string>>;
	bookServicePlace: string;
	setBookServicePlace: Dispatch<SetStateAction<string>>;
	bookClientAddress: string;
	bookNote: string;
	setBookNote: (value: string) => void;
	setBookClientAddress: Dispatch<SetStateAction<string>>;
	massageTypes: MassageTypeValue[];
	servicePlaces: ServicePlaceId[];
	homeVisitMinHours: HomeVisitMinHours;
	homeVisitTravelNote: string;
	locale: Locale;
	t: Dictionary;
	timeZone: string;
	closeSlotAction: () => void;
	makeSlotUnavailable: () => void;
	resolveBookedSlot: (
		availability: 'available' | 'unavailable',
	) => void | Promise<void>;
	submitClientBooking: (event: FormEvent<HTMLFormElement>) => void | Promise<void>;
	setSlotAction: Dispatch<SetStateAction<SlotActionState | null>>;
	setReportBookingId: Dispatch<SetStateAction<string | null>>;
};

export function SlotActionDialog({
	slotAction,
	bookPending,
	resolvePending,
	bookName,
	setBookName,
	bookPhone,
	setBookPhone,
	bookPhoneCountry,
	setBookPhoneCountry,
	bookMassageType,
	setBookMassageType,
	bookServicePlace,
	setBookServicePlace,
	bookClientAddress,
	bookNote,
	setBookNote,
	setBookClientAddress,
	massageTypes,
	servicePlaces,
	homeVisitMinHours,
	homeVisitTravelNote,
	locale,
	t,
	timeZone,
	closeSlotAction,
	makeSlotUnavailable,
	resolveBookedSlot,
	submitClientBooking,
	setSlotAction,
	setReportBookingId,
}: SlotActionDialogProps) {
	const bookedPlace =
		slotAction.servicePlace && isServicePlaceId(slotAction.servicePlace)
			? slotAction.servicePlace
			: null;
	const homeVisitSelected = bookServicePlace === 'home_visit';
	return (
		<ModalDialog
			open
			onClose={closeSlotAction}
			closeDisabled={bookPending || resolvePending}
			labelledBy='availability-slot-action-title'
			overlayClassName='fixed inset-0 z-[90] flex items-center justify-center bg-black/35 p-4'
			panelClassName='max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-xl border border-surface-border bg-background p-5 shadow-[0_24px_60px_rgba(0,0,0,0.18)]'
		>
			{(() => {
				const start = new Date(slotAction.startIso);
				const end = new Date(start.getTime() + SLOT_MS);
				const hours = formatHourRange(start, end, locale, timeZone);
				const dayLabel = new Intl.DateTimeFormat(
					locale === 'uk' ? 'uk-UA' : 'en-GB',
					{
						timeZone,
						weekday: 'short',
						day: 'numeric',
						month: 'short',
					},
				).format(start);
				const slotExpiredNotice = isSlotExpired(slotAction.startIso);
				return (
					<>
						<p
							id='availability-slot-action-title'
							className='text-base font-medium text-foreground'
						>
							{slotAction.mode === 'book'
								? t.availabilityBookForClient
								: slotAction.mode === 'booked'
									? t.availabilityBookedSlotActionTitle
									: t.availabilitySlotActionTitle}
						</p>
						<p className='mt-1 text-sm text-muted'>
							{dayLabel}, {hours.start} - {hours.end}
						</p>
						{!slotExpiredNotice && !isWithinClientBookingWindow(start, timeZone) ? (
							<p className='mt-2 text-sm text-muted'>
								{t.availabilityNotYetVisibleToClients}
							</p>
						) : null}
						{slotExpiredNotice ? (
							<p className='mt-2 text-sm text-muted'>
								{t.availabilityBookSlotPast}
							</p>
						) : null}
						{slotAction.mode === 'booked' ? (
							<div className='mt-2 space-y-0.5 text-sm text-muted'>
								{slotAction.clientName?.trim() ? (
									<p>
										{t.availabilityBookClientName}:{' '}
										{displayBookingClientName(
											slotAction.clientName,
											locale === 'uk' ? 'uk' : 'en',
										)}
										{slotAction.clientPhoneConfirmed ? (
											<span className='ml-2 inline-flex items-center gap-1 text-xs font-medium text-foreground'>
												<span aria-hidden='true'>✓</span>
												{t.phoneConfirmedBadge}
											</span>
										) : null}
									</p>
								) : null}
								<CommunicationLanguageList compact languages={slotAction.clientLanguages} />
								{slotAction.massageType?.trim() ? (
									<p>
										{t.bookingMassageType}:{' '}
										{getMassageTypeLabel(slotAction.massageType, locale)}
									</p>
								) : null}
								{bookedPlace ? (
									<p>
										{t.bookingServicePlace}: {servicePlaceLabel(t, bookedPlace)}
									</p>
								) : null}
								{bookedPlace === 'home_visit' &&
								slotAction.clientAddress?.trim() ? (
									<p>
										{t.bookingClientAddress}: {slotAction.clientAddress.trim()}
									</p>
								) : null}
								{slotAction.clientPhone?.trim() ? (
									<p>
										{t.availabilityBookClientPhone}:{' '}
										{slotAction.clientPhone.trim()}
									</p>
								) : null}
								{(slotAction.clientSocialLinks?.length ?? 0) > 0 ? (
									<SocialLinksRow
										mode='linked'
										links={slotAction.clientSocialLinks ?? []}
									/>
								) : null}
							</div>
						) : null}
						{slotAction.mode === 'booked' && slotAction.note?.trim() ? (
							<BookingNote key={slotAction.bookingId} text={slotAction.note} t={t} />
						) : null}
						{slotAction.lastCancellation ? (
							<p className='mt-2 text-sm text-muted'>
								{t.availabilityLastCancellation}:{' '}
								{(() => {
									const key =
										`cancelReason_${slotAction.lastCancellation.reason}` as keyof typeof t;
									const label =
										typeof t[key] === 'string'
											? (t[key] as string)
											: slotAction.lastCancellation.reason;
									const other =
										slotAction.lastCancellation.reason === 'other' &&
										slotAction.lastCancellation.reasonText?.trim()
											? `: ${slotAction.lastCancellation.reasonText.trim()}`
											: '';
									return `${label}${other}`;
								})()}
							</p>
						) : null}
					</>
				);
			})()}

			{slotAction.mode === 'booked' ? (
				<div className='mt-5 flex flex-col gap-2'>
					{slotAction.clientUserId ? (
						<ClientTags clientId={slotAction.clientUserId} t={t} />
					) : null}
					<Button
						fullWidth
						disabled={isSlotExpired(slotAction.startIso)}
						loading={resolvePending}
						loadingLabel={t.authPleaseWait}
						onClick={() => void resolveBookedSlot('available')}
					>
						{t.availabilityMakeAvailable}
					</Button>
					<Button
						variant='secondary'
						fullWidth
						disabled={resolvePending || isSlotExpired(slotAction.startIso)}
						onClick={() => void resolveBookedSlot('unavailable')}
					>
						{t.availabilityMakeUnavailable}
					</Button>
					{slotAction.bookingId && slotAction.clientUserId ? (
						<Button
							variant='secondary'
							fullWidth
							disabled={resolvePending}
							onClick={() => {
								const bookingId = slotAction.bookingId;
								if (!bookingId) return;
								setSlotAction(null);
								setReportBookingId(bookingId);
							}}
						>
							{t.complaintReportAction}
						</Button>
					) : null}
					<Button
						variant='ghost'
						fullWidth
						className='mt-1'
						disabled={resolvePending}
						onClick={closeSlotAction}
					>
						{t.availabilityBookCancel}
					</Button>
				</div>
			) : slotAction.mode === 'choose' ? (
				<div className='mt-5 flex flex-col gap-2'>
					<Button
						variant='secondary'
						fullWidth
						disabled={isSlotExpired(slotAction.startIso)}
						onClick={makeSlotUnavailable}
					>
						{t.availabilityMakeUnavailable}
					</Button>
					{massageTypes.length > 0 ? (
						<Button
							fullWidth
							disabled={isSlotExpired(slotAction.startIso)}
							onClick={() =>
								setSlotAction(current =>
									current ? { ...current, mode: 'book' } : current,
								)
							}
						>
							{t.availabilityBookForClient}
						</Button>
					) : (
						<p className='text-sm text-muted'>{t.profileHiddenNoMassageTypes}</p>
					)}
					<Button
						variant='ghost'
						fullWidth
						className='mt-1'
						onClick={closeSlotAction}
					>
						{t.availabilityBookCancel}
					</Button>
				</div>
			) : (
				<form onSubmit={submitClientBooking} className='mt-5 space-y-3' noValidate>
					{massageTypes.length > 0 || homeVisitSelected ? (
						<label className='block text-left'>
							<FieldLabel>{t.bookingMassageType}</FieldLabel>
							<Select
								required
								fullWidth
								value={bookMassageType}
								onChange={event => setBookMassageType(event.target.value)}
							>
								<option value=''>{t.bookingMassageTypePlaceholder}</option>
								{massageTypes.map(id => (
									<option key={id} value={id}>
										{getMassageTypeLabel(id, locale)}
									</option>
								))}
							</Select>
						</label>
					) : null}

					{servicePlaces.length > 0 ? (
						<label className='block text-left'>
							<FieldLabel>{t.bookingServicePlace}</FieldLabel>
							<Select
								required
								fullWidth
								value={bookServicePlace}
								onChange={event => setBookServicePlace(event.target.value)}
							>
								<option value=''>{t.bookingServicePlacePlaceholder}</option>
								{servicePlaces.map(id => (
									<option key={id} value={id}>
										{servicePlaceLabel(t, id)}
									</option>
								))}
							</Select>
						</label>
					) : null}

					{homeVisitSelected ? (
						<div className='space-y-3 text-left'>
							<p
								role='status'
								className='rounded-lg border border-accent/40 bg-accent-soft/40 px-3 py-2 text-sm text-foreground'
							>
								{t.bookingHomeVisitCallNotice}
							</p>
							<p className='text-sm text-muted'>
								{t.bookingHomeVisitMinHoursLabel.replace(
									'{n}',
									String(homeVisitMinHours),
								)}
							</p>
							{homeVisitTravelNote ? (
								<div>
									<p className='mb-1 text-sm text-muted'>
										{t.bookingHomeVisitTravelNoteLabel}
									</p>
									<p className='text-sm text-foreground'>{homeVisitTravelNote}</p>
								</div>
							) : null}
							<label className='block'>
								<FieldLabel>{t.bookingClientAddress}</FieldLabel>
								<Input
									required
									type='text'
									value={bookClientAddress}
									maxLength={ADDRESS_MAX}
									onChange={event => setBookClientAddress(event.target.value)}
									placeholder={t.bookingClientAddressPlaceholder}
									fullWidth
								/>
							</label>
						</div>
					) : null}

					<label className='block text-left'>
						<FieldLabel>{t.availabilityBookClientName}</FieldLabel>
						<Input
							required
							type='text'
							value={bookName}
							maxLength={NAME_MAX}
							onChange={event => setBookName(event.target.value)}
							fullWidth
						/>
					</label>

					<label className='block text-left'>
						<FieldLabel>{t.availabilityBookClientPhone}</FieldLabel>
						<PhoneInput
							international
							countryCallingCodeEditable={false}
							defaultCountry='UA'
							countries={[...PHONE_COUNTRIES_ALLOWED]}
							addInternationalOption={false}
							flags={flags}
							limitMaxLength
							value={bookPhone}
							onChange={value =>
								setBookPhone(clampInternationalPhone(value, bookPhoneCountry))
							}
							onCountryChange={country => {
								if (!country) return;
								setBookPhoneCountry(country);
								setBookPhone(current =>
									clampInternationalPhone(current, country),
								);
							}}
							className='PhoneInputField'
							numberInputProps={{
								name: 'tel',
								autoComplete: 'tel',
								required: true,
								className:
									'PhoneInputInput h-11 w-full rounded-lg border-0 bg-transparent pr-3 pl-1.5 text-foreground outline-none',
								onBeforeInput: (event: FormEvent<HTMLInputElement>) => {
									const inserted =
										(event.nativeEvent as InputEvent).data ?? '';
									const input = event.currentTarget;
									const start = input.selectionStart ?? input.value.length;
									const end = input.selectionEnd ?? input.value.length;
									const next = nationalPhoneInsert(
										input.value,
										start,
										end,
										inserted,
										bookPhoneCountry,
									);
									if (!next.exceeds) return;
									event.preventDefault();
									setBookPhone(next.value);
								},
							}}
						/>
					</label>

					<label className='block text-left'>
						<FieldLabel>{t.bookingNote}</FieldLabel>
						<Textarea
							fullWidth
							rows={3}
							maxLength={NOTE_MAX}
							value={bookNote}
							onChange={event => setBookNote(event.target.value)}
						/>
					</label>

					<div className='flex flex-wrap justify-end gap-2 pt-2'>
						<Button
							variant='secondary'
							disabled={bookPending}
							onClick={() =>
								setSlotAction(current =>
									current ? { ...current, mode: 'choose' } : current,
								)
							}
						>
							{t.availabilityBookBack}
						</Button>
						<Button
							type='submit'
							loading={bookPending}
							loadingLabel={t.authPleaseWait}
						>
							{t.availabilityBookSubmit}
						</Button>
					</div>
				</form>
			)}
		</ModalDialog>
	);
}
