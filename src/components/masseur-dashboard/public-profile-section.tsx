'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ReviewSection } from '@/components/reviews/review-section';
import type { Dictionary } from '@/lib/i18n';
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
		<section
			aria-labelledby='public-profile-title'
			className='mt-10 rounded-2xl border border-surface-border bg-surface p-6 sm:p-8'
		>
			<div className='mb-6 text-left'>
				<h2
					id='public-profile-title'
					className='text-xl font-bold tracking-[-0.02em] text-foreground'
				>
					{t.publicProfileTitle}
				</h2>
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
							: 'border-surface-border bg-background/70'
					}`}
				>
					<span
						aria-hidden='true'
						className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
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
							<div className='flex flex-col gap-2 sm:flex-row sm:items-center'>
								<input
									type='text'
									readOnly
									value={url}
									aria-label={t.publicProfileLinkLabel}
									onFocus={event => event.currentTarget.select()}
									className='h-11 min-w-0 flex-1 rounded-lg border border-surface-border bg-background px-3 text-sm text-foreground outline-none focus:border-accent focus:ring-2 focus:ring-[var(--ring)]'
								/>
								<button
									type='button'
									onClick={() => {
										void navigator.clipboard.writeText(url).then(
											() => toast.success(t.publicProfileCopied),
											() => toast.error(t.profileSaveError),
										);
									}}
									className='h-11 shrink-0 rounded-lg border border-surface-border px-4 text-sm font-medium text-foreground transition hover:border-accent hover:text-accent'
								>
									{t.publicProfileCopy}
								</button>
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
		</section>
	);
}
