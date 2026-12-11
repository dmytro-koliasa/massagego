'use client';

import { useCallback, useEffect, useState } from 'react';
import { ReviewSection } from '@/components/reviews/review-section';
import type { ReviewListDto } from '@/lib/reviews/types';
import { portalRequestHeaders } from '@/lib/portals';

/**
 * Masseur dashboard reviews block (#328).
 * Own section (not under public-profile visibility); `#reviews` deep-link target.
 */
export function ProfileReviewsSection() {
	const [reviews, setReviews] = useState<ReviewListDto | null>(null);

	const load = useCallback(async () => {
		try {
			const response = await fetch('/api/masseur/reviews', {
				headers: portalRequestHeaders('masseur'),
			});
			if (!response.ok) return;
			const data = (await response.json()) as { list: ReviewListDto };
			setReviews(data.list);
		} catch {
			// Leave empty until a later visit; inbox still deep-links here.
		}
	}, []);

	useEffect(() => {
		// Fetch on mount only — reviews are independent of profile saves.
		// eslint-disable-next-line react-hooks/set-state-in-effect
		void load();
	}, [load]);

	if (!reviews) return null;

	return (
		<div id='reviews'>
			<ReviewSection mode='masseur' masseurId='' initial={reviews} />
		</div>
	);
}
