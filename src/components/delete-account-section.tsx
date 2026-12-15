'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { signOut } from 'next-auth/react';
import { useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Button } from '@/components/form/button';
import { useLanguage } from '@/components/language-provider';
import { SectionCard } from '@/components/section-card';
import { SectionTitle } from '@/components/section-title';
import {
	portalRequestHeaders,
	type Portal,
	type PublicPortal,
} from '@/lib/portals';

type Props = {
	portal: Extract<Portal, PublicPortal>;
};

export function DeleteAccountSection({ portal }: Props) {
	const { t } = useLanguage();
	const router = useRouter();
	const [open, setOpen] = useState(false);
	const [pending, setPending] = useState(false);
	const [blockedCount, setBlockedCount] = useState<number | null>(null);

	async function confirmDelete() {
		setPending(true);
		setBlockedCount(null);
		try {
			const response = await fetch('/api/account/delete', {
				method: 'POST',
				headers: portalRequestHeaders(portal),
			});
			const data = (await response.json().catch(() => null)) as {
				error?: string;
				futureBookingCount?: number;
				fileCleanupPending?: boolean;
			} | null;

			if (!response.ok) {
				if (data?.error === 'masseur_has_future_bookings') {
					setBlockedCount(data.futureBookingCount ?? 0);
					setOpen(false);
					return;
				}
				if (data?.error === 'upload_unresolved' || data?.error === 'notification_unresolved') {
					toast.error(t.deleteAccountIoPending);
					return;
				}
				toast.error(t.deleteAccountError);
				return;
			}

			setOpen(false);
			await signOut({
				redirect: false,
				callbackUrl: '/account-deleted',
			});
			router.replace(data?.fileCleanupPending ? '/account-deleted/pending' : '/account-deleted');
			router.refresh();
		} catch {
			toast.error(t.deleteAccountError);
		} finally {
			setPending(false);
		}
	}

	return (
		<SectionCard tone='danger' className='mt-8'>
			<SectionTitle>{t.deleteAccountTitle}</SectionTitle>
			<p className='mt-1 text-sm text-muted'>{t.deleteAccountSupport}</p>
			{blockedCount !== null ? (
				<p className='mt-3 text-sm text-foreground'>
					{t.deleteAccountMasseurBlocked.replace('{n}', String(blockedCount))}{' '}
					<Link
						href='/masseur/dashboard#bulk-cancel'
						className='text-accent underline-offset-2 hover:underline'
					>
						{t.deleteAccountBulkCancelCta}
					</Link>
				</p>
			) : null}
			<Button
				variant='danger'
				className='mt-4'
				disabled={pending}
				onClick={() => setOpen(true)}
			>
				{t.deleteAccountButton}
			</Button>
			<ConfirmDialog
				open={open}
				title={t.deleteAccountConfirmTitle}
				message={t.deleteAccountConfirmMessage}
				confirmLabel={t.deleteAccountConfirmAction}
				cancelLabel={t.deleteAccountCancel}
				pending={pending}
				danger
				onCancel={() => setOpen(false)}
				onConfirm={() => void confirmDelete()}
			/>
		</SectionCard>
	);
}
