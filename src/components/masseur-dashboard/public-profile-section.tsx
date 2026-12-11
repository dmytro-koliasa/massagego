'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/form/button';
import { Input } from '@/components/form/input';
import { ReviewSection } from '@/components/reviews/review-section';
import type { Dictionary } from '@/lib/i18n';
import { SectionCard } from '@/components/section-card';
import { SectionTitle } from '@/components/section-title';
import type { ReviewListDto } from '@/lib/reviews/types';
import type { ListingGap } from '@/lib/masseur-listing';
import type { OwnPublicProfileState } from '@/lib/public-profile-state';
import { portalRequestHeaders } from '@/lib/portals';

export type PublicProfileSectionProps = {
	t: Dictionary;
	/** Change it after a profile or availability save to refresh the missing list. */
	reloadKey: number;
};

function gapLabel(t: Dictionary, gap: ListingGap) {
	switch (gap) {
		case 'name':
			return t.publicProfileGapName;
		case 'city':
			return t.publicProfileGapCity;
		case 'service_place':
			return t.publicProfileGapServicePlace;
		case 'profession':
			return t.publicProfileGapProfession;
		case 'address':
			return t.publicProfileGapAddress;
		case 'home_visit_travel_note':
			return t.publicProfileGapHomeVisitTravelNote;
		case 'phone':
			return t.publicProfileGapPhone;
		case 'email':
			return t.publicProfileGapEmail;
		case 'availability':
			return t.publicProfileGapAvailability;
	}
}

export function PublicProfileSection({ t, reloadKey }: PublicProfileSectionProps) {
	const [state, setState] = useState<OwnPublicProfileState | null>(null);
	const [reviews, setReviews] = useState<ReviewListDto | null>(null);
	const [pending, setPending] = useState(false);

	const load = useCallback(async () => {
		try {
			const [response, reviewResponse] = await Promise.all([
				fetch('/api/masseur/public-profile', {
					headers: portalRequestHeaders('masseur'),
				}),
				fetch('/api/masseur/reviews', {
					headers: portalRequestHeaders('masseur'),
				}),
			]);
			if (response.ok) {
				const data = (await response.json()) as { state: OwnPublicProfileState };
				setState(data.state);
			}
			if (reviewResponse.ok) {
				const data = (await reviewResponse.json()) as { list: ReviewListDto };
				setReviews(data.list);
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
				<button
					type='button'
					role='switch'
					id='public-profile-switch'
					aria-checked={enabled}
					aria-labelledby='public-profile-switch-label'
					disabled={!state || pending}
					onClick={() => void setEnabled(!enabled)}
					className={`relative h-7 w-12 shrink-0 rounded-full border transition disabled:opacity-60 ${
						enabled
							? 'border-accent bg-accent'
							: 'border-accent/30 bg-accent-soft'
					}`}
				>
					<span
						aria-hidden='true'
						className={`absolute top-1/2 h-5 w-5 -translate-y-1/2 rounded-full bg-white shadow-[0_1px_3px_rgba(88,82,112,0.28)] transition-all ${
							enabled ? 'left-6' : 'left-0.5'
						}`}
					/>
				</button>
				<span
					id='public-profile-switch-label'
					className='text-sm font-medium text-foreground'
				>
					{t.publicProfileToggleLabel}
				</span>
			</div>

			{state && enabled ? (
				<div className='mt-5 space-y-4 text-left'>
					{state.gaps.length > 0 ? (
						<div className='rounded-lg border border-surface-border bg-background/50 p-4 text-sm text-foreground'>
							<p>{t.publicProfileGapsIntro}</p>
							<ul className='mt-2 list-disc pl-5 text-muted'>
								{state.gaps.map(gap => (
									<li key={gap}>{gapLabel(t, gap)}</li>
								))}
							</ul>
						</div>
					) : null}

					{!state.slug ? (
						<p className='text-sm text-muted'>{t.publicProfileNoSlug}</p>
					) : (
						<div>
							{state.visible ? (
								<p className='mb-2 text-sm text-muted'>{t.publicProfileVisible}</p>
							) : null}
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
						</div>
					)}
				</div>
			) : null}
			<div id='reviews'>
				{reviews ? (
					<ReviewSection mode='masseur' masseurId='' initial={reviews} />
				) : null}
			</div>
		</SectionCard>
	);
}
