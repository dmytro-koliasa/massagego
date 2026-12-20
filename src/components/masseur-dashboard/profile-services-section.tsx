'use client';

import type { Locale, Dictionary } from '@/lib/i18n';
import {
	getCustomMassageTypes,
	getMassageTypeLabel,
	MASSAGE_TYPE_IDS,
	CUSTOM_MASSAGE_TYPE_MAX_LENGTH,
	type MassageTypeValue,
} from '@/lib/massage-types';
import { Button } from '@/components/form/button';
import { Checkbox } from '@/components/form/checkbox';
import { FieldLabel } from '@/components/form/field-label';
import { Input } from '@/components/form/input';
import { PROFESSION_LABEL_IDS, type ProfessionLabelId } from '@/lib/profession-labels';
import { professionLabelText } from '@/components/profession-labels';
import { SectionCard } from '@/components/section-card';
import { SectionTitle } from '@/components/section-title';

export type ProfileServicesSectionProps = {
	t: Dictionary;
	locale: Locale;
	professionLabels: ProfessionLabelId[];
	onToggleProfession: (id: ProfessionLabelId) => void;
	massageTypes: MassageTypeValue[];
	onToggleMassageType: (id: MassageTypeValue) => void;
	customMassageType: string;
	onCustomMassageTypeChange: (value: string) => void;
	onAddCustomMassageType: () => void;
};

export function ProfileServicesSection({
	t,
	locale,
	professionLabels,
	onToggleProfession,
	massageTypes,
	onToggleMassageType,
	customMassageType,
	onCustomMassageTypeChange,
	onAddCustomMassageType,
}: ProfileServicesSectionProps) {
	return (
		<SectionCard id='profile-services' className='mt-10 scroll-mt-24'>
			<div className='mb-6 text-left'>
				<SectionTitle>{t.profileServicesTitle}</SectionTitle>
			</div>

			<div className='space-y-6'>
				<fieldset className='text-left'>
					<FieldLabel size='md' as='legend'>
						{t.profileProfessions}
					</FieldLabel>
					<p className='mb-3 text-sm text-muted'>{t.profileProfessionsHint}</p>
					<div className='space-y-2'>
						{PROFESSION_LABEL_IDS.map(id => (
							<label key={id} className='flex items-center gap-2 text-sm text-foreground'>
								<Checkbox
									checked={professionLabels.includes(id)}
									onChange={() => onToggleProfession(id)}
								/>
								{professionLabelText(t, id)}
							</label>
						))}
					</div>
				</fieldset>

				<div id='massage-types' tabIndex={-1} className='scroll-mt-24 text-left'>
					<FieldLabel size='md' required>{t.profileMassageTypes}</FieldLabel>
					<p className='mb-3 text-sm text-muted'>{t.profileMassageTypesSupport}</p>

					<div className='flex flex-wrap gap-2'>
						{MASSAGE_TYPE_IDS.map(id => {
							const selected = massageTypes.includes(id);
							return (
								<button
									key={id}
									type='button'
									aria-pressed={selected}
									onClick={() => onToggleMassageType(id)}
									className={`rounded-lg px-3 py-1.5 text-center text-xs font-medium transition ${
										selected
											? 'bg-accent text-accent-foreground'
											: 'border border-surface-border bg-background/70 text-foreground hover:border-accent hover:text-accent'
									}`}
								>
									{getMassageTypeLabel(id, locale)}
								</button>
							);
						})}
						{getCustomMassageTypes(massageTypes).map(id => (
							<button
								key={id}
								type='button'
								aria-pressed
								onClick={() => onToggleMassageType(id)}
								className='rounded-lg bg-accent px-3 py-1.5 text-center text-xs font-medium text-accent-foreground transition hover:opacity-90'
							>
								{getMassageTypeLabel(id, locale)}
							</button>
						))}
					</div>

					<div className='mt-3 flex items-center'>
						<Input
							type='text'
							value={customMassageType}
							maxLength={CUSTOM_MASSAGE_TYPE_MAX_LENGTH}
							placeholder={t.profileMassageTypeCustomPlaceholder}
							onChange={event => onCustomMassageTypeChange(event.target.value)}
							onKeyDown={event => {
								if (event.key === 'Enter') {
									event.preventDefault();
									onAddCustomMassageType();
								}
							}}
							fullWidth
							className='min-w-0 flex-1 rounded-l-[var(--radius-control)] rounded-r-none border-r-0'
						/>
						<Button className='rounded-l-none' onClick={onAddCustomMassageType}>
							{t.profileMassageTypeCustomAdd}
						</Button>
					</div>
				</div>
			</div>
		</SectionCard>
	);
}
