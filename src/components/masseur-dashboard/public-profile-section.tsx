'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { Button } from '@/components/form/button';
import { CheckboxSwitcher } from '@/components/form/checkbox-switcher';
import { Input } from '@/components/form/input';
import type { Dictionary } from '@/lib/i18n';
import { SectionCard } from '@/components/section-card';
import { SectionTitle } from '@/components/section-title';
import type { ListingGap } from '@/lib/masseur-listing';
import type { OwnPublicProfileState } from '@/lib/public-profile-state';
import { portalRequestHeaders } from '@/lib/portals';

export type PublicProfileSectionProps = {
	t: Dictionary;
	/** Change it after a profile or availability save to refresh the missing list. */
	reloadKey: number;
	/** The form differs from what is saved (#384). */
	hasUnsavedChanges: boolean;
};

function gapLabel(t: Dictionary, gap: ListingGap) {
	switch (gap) {
		case 'name':
			return [t.publicProfileGapName, '#profile-name'];
		case 'city':
			return [t.publicProfileGapCity, '#profile-address'];
		case 'service_place':
			return [t.publicProfileGapServicePlace, '#profile-address'];
		case 'profession':
			return [t.publicProfileGapProfession, '#profile-services'];
		case 'address':
			return [t.publicProfileGapAddress, '#profile-address'];
		case 'home_visit_travel_note':
			return [t.publicProfileGapHomeVisitTravelNote, '#profile-address'];
		case 'massage_type':
			return [t.publicProfileGapMassageType, '#massage-types'];
		case 'phone':
			return [t.publicProfileGapPhone, '#profile-phone'];
		case 'email':
			return [t.publicProfileGapEmail, '#email-verification'];
		case 'availability':
			return [t.publicProfileGapAvailability, '#masseur-availability'];
	}
}

export function PublicProfileSection({ t, reloadKey, hasUnsavedChanges }: PublicProfileSectionProps) {
	const [state, setState] = useState<OwnPublicProfileState | null>(null);
	const [pending, setPending] = useState(false);

	const load = useCallback(async () => {
		try {
			const response = await fetch('/api/masseur/public-profile', {
				headers: portalRequestHeaders('masseur'),
			});
			if (response.ok) {
				const data = (await response.json()) as { state: OwnPublicProfileState };
				setState(data.state);
			}
		} catch {
			// The switch stays disabled until the state loads.
		}
	}, []);

	useEffect(() => {
		// Fetching on mount and after each save is the point of this effect.
		// eslint-disable-next-line react-hooks/set-state-in-effect
		void load();
	}, [load, reloadKey]);

	async function setEnabled(enabled: boolean) {
		setPending(true);
		try {
			const response = await fetch('/api/masseur/public-profile', {
				method: 'PATCH',
				headers: {
					'Content-Type': 'application/json',
					...portalRequestHeaders('masseur'),
				},
				body: JSON.stringify({ enabled }),
			});
			if (!response.ok) {
				toast.error(t.profileSaveError);
				return;
			}
			const data = (await response.json()) as { state: OwnPublicProfileState };
			setState(data.state);
		} catch {
			toast.error(t.profileSaveError);
		} finally {
			setPending(false);
		}
	}

	const enabled = state?.enabled ?? false;
	const url =
		state?.slug && typeof window !== 'undefined'
			? `${window.location.origin}/masseur/${state.slug}`
			: '';

	return (
		<SectionCard className='mt-10' aria-labelledby='public-profile-title'>
			<div className='mb-6 text-left'>
				<SectionTitle id='public-profile-title'>
					{t.publicProfileTitle}
				</SectionTitle>
				<p className='mt-2 text-sm text-muted'>{t.publicProfileSupport}</p>
			</div>

			<div className='flex items-center gap-3'>
				<CheckboxSwitcher
					id='public-profile-switch'
					aria-labelledby='public-profile-switch-label'
					checked={enabled}
					disabled={!state || pending}
					onCheckedChange={next => void setEnabled(next)}
				/>
				<span
					id='public-profile-switch-label'
					className='text-sm font-medium text-foreground'
				>
					{t.publicProfileToggleLabel}
				</span>
			</div>

			{state ? (
				<div className='mt-5 space-y-4 text-left'>
					<ul className='space-y-1 text-sm text-foreground'>
						<li>{state.gaps.length === 0 ? t.publicProfileCatalogListed : t.publicProfileCatalogNotListed}</li>
						<li>
							{state.visible
								? t.publicProfilePageOpen
								: enabled
									? t.publicProfilePageWaiting
									: t.publicProfilePageOff}
						</li>
					</ul>

					{state.gaps.length > 0 ? (
						<div className='rounded-lg border border-surface-border bg-background/50 p-4 text-sm text-foreground'>
							<p>{t.publicProfileMissing}</p>
							<ul className='mt-2 list-disc pl-5'>
								{state.gaps.map(gap => {
									const [label, href] = gapLabel(t, gap);
									return (
										<li key={gap}>
											<a href={href} className='text-accent underline underline-offset-2'>
												{label}
											</a>
										</li>
									);
								})}
							</ul>
						</div>
					) : null}

					{enabled && !state.slug ? (
						<p className='text-sm text-muted'>{t.publicProfileNoSlug}</p>
					) : null}

					<div>
						<Link
							href='/masseur/preview'
							className='inline-flex h-11 items-center rounded-lg border border-surface-border bg-accent-soft px-5 text-sm font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]'
						>
							{t.publicProfilePreview}
						</Link>
						<p className='mt-2 text-sm text-muted'>
							{hasUnsavedChanges ? t.publicProfilePreviewUnsaved : t.publicProfilePreviewSaved}
						</p>
					</div>

					{state.visible ? (
						<div className='flex items-center'>
							<Input
								type='text'
								readOnly
								value={url}
								aria-label={t.publicProfileLinkLabel}
								onFocus={event => event.currentTarget.select()}
								fullWidth
								className='min-w-0 flex-1 rounded-l-[var(--radius-control)] rounded-r-none border-r-0'
							/>
							<Button
								className='rounded-l-none'
								onClick={() => {
									void navigator.clipboard.writeText(url).then(
										() => toast.success(t.publicProfileCopied),
										() => toast.error(t.profileSaveError),
									);
								}}
							>
								{t.publicProfileCopy}
							</Button>
						</div>
					) : null}
				</div>
			) : null}
		</SectionCard>
	);
}
