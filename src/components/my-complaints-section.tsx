'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { COMPLAINT_CREATED_EVENT } from '@/components/complaint-sent';
import { Button } from '@/components/form/button';
import { useLanguage } from '@/components/language-provider';
import { SectionCard } from '@/components/section-card';
import { SectionTitle } from '@/components/section-title';
import type { OwnComplaintsPage } from '@/lib/complaint-history';
import { portalRequestHeaders, type PublicPortal } from '@/lib/portals';

type Complaint = OwnComplaintsPage['complaints'][number];

export function MyComplaintsSection({ portal }: { portal: PublicPortal }) {
	const { t, locale } = useLanguage();
	const [rows, setRows] = useState<Complaint[] | null>(null);
	const [nextCursor, setNextCursor] = useState<string | null>(null);
	const [failed, setFailed] = useState(false);
	const [pending, setPending] = useState(false);
	const scrolled = useRef(false);

	const load = useCallback(
		async (cursor: string | null) => {
			setPending(true);
			try {
				const response = await fetch(
					`/api/complaints${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`,
					{ headers: portalRequestHeaders(portal), cache: 'no-store' },
				);
				if (!response.ok) throw new Error('load_failed');
				const data = (await response.json()) as OwnComplaintsPage;
				setRows((current) => (cursor && current ? [...current, ...data.complaints] : data.complaints));
				setNextCursor(data.nextCursor);
				setFailed(false);
			} catch {
				setFailed(true);
			} finally {
				setPending(false);
			}
		},
		[portal],
	);

	useEffect(() => {
		const reload = () => void load(null);
		queueMicrotask(reload);
		window.addEventListener(COMPLAINT_CREATED_EVENT, reload);
		return () => window.removeEventListener(COMPLAINT_CREATED_EVENT, reload);
	}, [load]);

	// The dashboard renders after the browser has already handled the hash.
	useEffect(() => {
		if (scrolled.current || !rows || window.location.hash !== '#complaints') return;
		scrolled.current = true;
		document.getElementById('complaints')?.scrollIntoView();
	}, [rows]);

	const status = {
		open: [t.myComplaintsOpen, t.myComplaintsOpenText],
		resolved: [t.myComplaintsResolved, t.myComplaintsResolvedText],
		dismissed: [t.myComplaintsDismissed, t.myComplaintsDismissedText],
	};
	const category = {
		no_show: t.complaintCategoryNoShow,
		rude: t.complaintCategoryRude,
		spam: t.complaintCategorySpam,
		other: t.complaintCategoryOther,
	};

	return (
		<SectionCard id='complaints' className='mt-8 scroll-mt-24 space-y-3 text-left'>
			<SectionTitle>{t.myComplaintsTitle}</SectionTitle>
			{rows && rows.length === 0 ? <p className='text-sm text-muted'>{t.myComplaintsEmpty}</p> : null}
			{rows && rows.length > 0 ? (
				<ul className='divide-y divide-surface-border'>
					{rows.map((row) => (
						<li key={`${row.reference}-${row.createdAt}`} className='space-y-1 py-3 text-sm'>
							<p className='font-semibold text-foreground'>{status[row.status][0]}</p>
							<p className='text-muted'>{status[row.status][1]}</p>
							<p className='break-words text-foreground'>
								{[
									row.type === 'review' ? t.myComplaintsAboutReview : null,
									row.type === 'user' ? t.myComplaintsAboutUser : null,
									category[row.category],
									row.targetDeleted ? t.deletedUserLabel : row.targetName,
								]
									.filter(Boolean)
									.join(' · ')}
							</p>
							<p className='text-xs text-muted'>
								{t.complaintNumber.replace('{n}', row.reference)} ·{' '}
								{new Date(row.createdAt).toLocaleDateString(locale === 'uk' ? 'uk-UA' : 'en-GB')}
							</p>
						</li>
					))}
				</ul>
			) : null}
			{failed ? (
				<>
					<p role='alert' className='text-sm text-foreground'>{t.myComplaintsError}</p>
					<Button variant='secondary' onClick={() => void load(rows ? nextCursor : null)}>
						{t.accountRetry}
					</Button>
				</>
			) : !rows ? (
				<p role='status' className='text-sm text-muted'>{t.authPleaseWait}</p>
			) : nextCursor ? (
				<Button
					variant='secondary'
					loading={pending}
					loadingLabel={t.authPleaseWait}
					onClick={() => void load(nextCursor)}
				>
					{t.myComplaintsMore}
				</Button>
			) : null}
		</SectionCard>
	);
}
