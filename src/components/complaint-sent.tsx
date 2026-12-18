'use client';

import Link from 'next/link';
import { Button } from '@/components/form/button';
import { useLanguage } from '@/components/language-provider';
import { complaintReference } from '@/lib/complaint-reference';
import type { PublicPortal } from '@/lib/portals';

/** Tells open history blocks to reload. */
export const COMPLAINT_CREATED_EVENT = 'massagego:complaint-created';

type Props = {
	complaintId: string;
	portal: PublicPortal;
	titleId: string;
	onClose: () => void;
};

export function ComplaintSent({ complaintId, portal, titleId, onClose }: Props) {
	const { t } = useLanguage();
	return (
		<div className='space-y-3'>
			<h2 id={titleId} className='text-base font-medium text-foreground'>
				{t.complaintSubmitSuccess}
			</h2>
			<p role='status' className='text-sm text-foreground'>
				{t.complaintNumber.replace('{n}', complaintReference(complaintId))}
			</p>
			<Link
				href={`/${portal}/dashboard#complaints`}
				className='block text-sm text-accent underline underline-offset-2'
				onClick={onClose}
			>
				{t.complaintHistoryLink}
			</Link>
			<Button variant='secondary' fullWidth onClick={onClose}>
				{t.sessionActionsClose}
			</Button>
		</div>
	);
}
