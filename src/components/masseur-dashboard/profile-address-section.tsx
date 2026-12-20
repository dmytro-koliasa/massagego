'use client';

import type { Locale, Dictionary } from '@/lib/i18n';
import type { CanonicalCity } from '@/lib/city';
import { CityAutocomplete } from '@/components/city-autocomplete';
import { Button } from '@/components/form/button';
import { Checkbox } from '@/components/form/checkbox';
import { FieldLabel } from '@/components/form/field-label';
import { Input } from '@/components/form/input';
import { Select } from '@/components/form/select';
import { Textarea } from '@/components/form/textarea';
import { ADDRESS_MAX } from '@/lib/validation';
import {
	HOME_VISIT_MIN_HOURS_OPTIONS,
	type HomeVisitMinHours,
} from '@/lib/home-visit-rules';
import { SectionCard } from '@/components/section-card';
import { SectionTitle } from '@/components/section-title';
import {
	MAX_ADDRESSES,
	SERVICE_PLACE_IDS,
	type ServicePlaceId,
} from '@/lib/service-places';

function placeLabel(t: Dictionary, place: ServicePlaceId) {
	switch (place) {
		case 'home_visit':
			return t.servicePlaceHomeVisit;
		case 'private_office':
			return t.servicePlacePrivateOffice;
		case 'clinic':
			return t.servicePlaceClinic;
		case 'sports_center':
			return t.servicePlaceSportsCenter;
	}
}

export type ProfileAddressSectionProps = {
	t: Dictionary;
	locale: Locale;
	city: string;
	onCityChange: (value: string) => void;
	onSelectCity: (city: CanonicalCity | null) => void;
	servicePlaces: ServicePlaceId[];
	hasMassageTypes: boolean;
	onToggleServicePlace: (id: ServicePlaceId) => void;
	homeVisitMinHours: HomeVisitMinHours;
	onHomeVisitMinHoursChange: (value: HomeVisitMinHours) => void;
	homeVisitTravelNoteEn: string;
	onHomeVisitTravelNoteEnChange: (value: string) => void;
	homeVisitTravelNoteUk: string;
	onHomeVisitTravelNoteUkChange: (value: string) => void;
	addresses: string[];
	onAddressChange: (index: number, value: string) => void;
	onAddAddress: () => void;
	onRemoveAddress: (index: number) => void;
	addressRequired: boolean;
};

export function ProfileAddressSection({
	t,
	locale,
	city,
	onCityChange,
	onSelectCity,
	servicePlaces,
	hasMassageTypes,
	onToggleServicePlace,
	homeVisitMinHours,
	onHomeVisitMinHoursChange,
	homeVisitTravelNoteEn,
	onHomeVisitTravelNoteEnChange,
	homeVisitTravelNoteUk,
	onHomeVisitTravelNoteUkChange,
	addresses,
	onAddressChange,
	onAddAddress,
	onRemoveAddress,
	addressRequired,
}: ProfileAddressSectionProps) {
	const homeVisitSelected = servicePlaces.includes('home_visit');
	return (
		<SectionCard id='profile-address' className='mt-10 scroll-mt-24'>
			<div className='mb-6 text-left'>
				<SectionTitle>{t.profileAddressTitle}</SectionTitle>
			</div>

			<div className='mb-6 space-y-5'>
				<CityAutocomplete
					value={city}
					onChange={onCityChange}
					onSelectCity={onSelectCity}
					label={t.profileCity}
					placeholder={t.profileCityPlaceholder}
					lang={locale === 'en' ? 'en' : 'uk'}
					portal='masseur'
					labelSize='md'
					required
				/>

				<div className='space-y-3'>
					{(addresses.length > 0 ? addresses : ['']).map((line, index) => (
						<div key={index} className='text-left'>
							<FieldLabel size='md' required={addressRequired && index === 0}>
								{t.profileAddress}
							</FieldLabel>
							<div className='flex items-center'>
								<Input
									type='text'
									value={line}
									onChange={event => onAddressChange(index, event.target.value)}
									placeholder={t.profileAddressPlaceholder}
									maxLength={ADDRESS_MAX}
									aria-label={
										addresses.length > 1
											? `${t.profileAddress} ${index + 1}`
											: t.profileAddress
									}
									fullWidth
									className={
										addresses.length > 1
											? 'min-w-0 flex-1 rounded-l-[var(--radius-control)] rounded-r-none border-r-0'
											: undefined
									}
								/>
								{addresses.length > 1 ? (
									<Button
										className='rounded-l-none'
										onClick={() => onRemoveAddress(index)}
									>
										{t.profileAddressRemove}
									</Button>
								) : null}
							</div>
						</div>
					))}
					{addresses.length < MAX_ADDRESSES ? (
						<button
							type='button'
							onClick={onAddAddress}
							className='text-sm font-medium text-accent transition hover:opacity-80'
						>
							{t.profileAddressAdd}
						</button>
					) : null}
				</div>
			</div>

			<fieldset className='mb-6 text-left'>
				<FieldLabel size='md' as='legend'>{t.profileServicePlaces}</FieldLabel>
				<p className='mb-3 text-sm text-muted'>{t.profileServicePlacesHint}</p>
				<div className='space-y-2'>
					{SERVICE_PLACE_IDS.map(id => (
						<label key={id} className='flex items-center gap-2 text-sm text-foreground'>
							<Checkbox
								checked={servicePlaces.includes(id)}
								onChange={() => onToggleServicePlace(id)}
							/>
							{placeLabel(t, id)}
						</label>
					))}
				</div>
				{homeVisitSelected && !hasMassageTypes ? (
					<p role='status' className='mt-3 text-sm text-foreground'>
						{t.profileHomeVisitTypeNeeded}{' '}
						<a href='#massage-types' className='font-medium text-accent underline underline-offset-2'>
							{t.profileChooseMassageTypes}
						</a>
					</p>
				) : null}
			</fieldset>

			{homeVisitSelected ? (
				<div className='space-y-5 text-left'>
					<label className='block'>
						<FieldLabel size='md'>{t.profileHomeVisitMinHours}</FieldLabel>
						<Select
							fullWidth
							value={homeVisitMinHours}
							onChange={event =>
								onHomeVisitMinHoursChange(
									Number(event.target.value) === 3 ? 3 : 2,
								)
							}
						>
							{HOME_VISIT_MIN_HOURS_OPTIONS.map(hours => (
								<option key={hours} value={hours}>
									{hours}
								</option>
							))}
						</Select>
					</label>
					<label className='block'>
						<FieldLabel size='md' required>{t.profileHomeVisitTravelNoteEn}</FieldLabel>
						<Textarea
							value={homeVisitTravelNoteEn}
							onChange={event => onHomeVisitTravelNoteEnChange(event.target.value)}
							rows={3}
							maxLength={200}
							placeholder={t.profileHomeVisitTravelNotePlaceholder}
							fullWidth
						/>
					</label>
					<label className='block'>
						<FieldLabel size='md' required>{t.profileHomeVisitTravelNoteUk}</FieldLabel>
						<Textarea
							value={homeVisitTravelNoteUk}
							onChange={event => onHomeVisitTravelNoteUkChange(event.target.value)}
							rows={3}
							maxLength={200}
							placeholder={t.profileHomeVisitTravelNotePlaceholder}
							fullWidth
						/>
					</label>
				</div>
			) : null}
		</SectionCard>
	);
}
