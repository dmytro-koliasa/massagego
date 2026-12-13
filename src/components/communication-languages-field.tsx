import { useEffect, useId, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/form/button';
import { FieldLabel } from '@/components/form/field-label';
import { Input } from '@/components/form/input';
import { useLanguage } from '@/components/language-provider';
import {
	filterCommunicationLanguageSuggestions,
	getCommunicationLanguageLabel,
	MAX_COMMUNICATION_LANGUAGES,
	type CommunicationLanguageId,
	type CommunicationLanguageValue,
} from '@/lib/communication-languages';

export function CommunicationLanguagesField({
	communicationLanguages,
	setCommunicationLanguages,
	support,
}: {
	communicationLanguages: CommunicationLanguageValue[];
	setCommunicationLanguages: (languages: CommunicationLanguageValue[]) => void;
	support: string;
}) {
	const { t, locale } = useLanguage();
	const [customLanguage, setCustomLanguage] = useState('');
	const [languageSuggestionsOpen, setLanguageSuggestionsOpen] = useState(false);
	const languageSuggestRef = useRef<HTMLDivElement>(null);
	const languageListId = useId();

	const uiLocale = locale === 'uk' ? 'uk' : 'en';
	const languageSuggestions = filterCommunicationLanguageSuggestions(
		customLanguage,
		uiLocale,
		communicationLanguages,
	);

	function removeCommunicationLanguage(id: CommunicationLanguageValue) {
		if (communicationLanguages.length <= 1) {
			toast.error(t.profilePreferredLanguageKeepOne);
			return;
		}
		setCommunicationLanguages(communicationLanguages.filter(value => value !== id));
	}

	function addSuggestedCommunicationLanguage(id: CommunicationLanguageId) {
		if (communicationLanguages.includes(id)) {
			setCustomLanguage('');
			setLanguageSuggestionsOpen(false);
			return;
		}
		if (communicationLanguages.length >= MAX_COMMUNICATION_LANGUAGES) {
			toast.error(
				t.profilePreferredLanguageLimit.replace(
					'{max}',
					String(MAX_COMMUNICATION_LANGUAGES),
				),
			);
			return;
		}
		setCustomLanguage('');
		setLanguageSuggestionsOpen(false);
		setCommunicationLanguages([...communicationLanguages, id]);
	}

	useEffect(() => {
		function onPointerDown(event: MouseEvent) {
			if (!languageSuggestRef.current?.contains(event.target as Node)) {
				setLanguageSuggestionsOpen(false);
			}
		}
		document.addEventListener('pointerdown', onPointerDown);
		return () => document.removeEventListener('pointerdown', onPointerDown);
	}, []);

	return (
		<div className='text-left'>
			<FieldLabel as='p' size='md'>
				{t.profilePreferredLanguage}
			</FieldLabel>
			<p className='mb-3 text-sm text-muted'>
				{support}
			</p>
			<div className='flex flex-wrap gap-2'>
				{communicationLanguages.map(id => {
					const label = getCommunicationLanguageLabel(id, uiLocale);
					return (
						<Button
							key={id}
							size='xs'
							variant='primary'
							aria-label={t.profilePreferredLanguageRemove.replace(
								'{language}',
								label,
							)}
							onClick={() => removeCommunicationLanguage(id)}
							className='h-auto min-h-0 min-w-0 gap-1.5 px-3 py-1.5 text-xs'
						>
							<span>{label}</span>
							<span
								aria-hidden
								className='text-[20px] leading-none text-accent-foreground'
							>
								×
							</span>
						</Button>
					);
				})}
			</div>
			<div className='mt-3'>
				<div ref={languageSuggestRef} className='relative'>
					<Input
						type='text'
						aria-label={t.profilePreferredLanguage}
						value={customLanguage}
						placeholder={t.profilePreferredLanguageCustomPlaceholder}
						role='combobox'
						aria-autocomplete='list'
						aria-expanded={
							languageSuggestionsOpen && languageSuggestions.length > 0
						}
						aria-controls={languageListId}
						onChange={event => {
							setCustomLanguage(event.target.value);
							setLanguageSuggestionsOpen(true);
						}}
						onFocus={() => setLanguageSuggestionsOpen(true)}
						onKeyDown={event => {
							if (event.key === 'Escape') {
								setLanguageSuggestionsOpen(false);
								return;
							}
							if (event.key === 'Enter') {
								event.preventDefault();
								const first = languageSuggestions[0];
								if (first) {
									addSuggestedCommunicationLanguage(first.id);
								}
							}
						}}
						fullWidth
						className='!text-base'
					/>
					{languageSuggestionsOpen && languageSuggestions.length > 0 ? (
						<ul
							id={languageListId}
							role='listbox'
							className='absolute left-0 right-0 top-full z-20 mt-1 max-h-48 overflow-auto rounded-lg border border-surface-border bg-background py-1 shadow-md'
						>
							{languageSuggestions.map(suggestion => (
								<li key={suggestion.id} role='option' aria-selected={false}>
									<button
										type='button'
										className='w-full px-3 py-2 text-left text-sm text-foreground hover:bg-accent/15'
										onClick={() =>
											addSuggestedCommunicationLanguage(suggestion.id)
										}
									>
										{suggestion.label}
									</button>
								</li>
							))}
						</ul>
					) : null}
				</div>
			</div>
		</div>
	);
}
