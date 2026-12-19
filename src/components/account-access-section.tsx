'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/form/button';
import { useLanguage } from '@/components/language-provider';
import { SectionCard } from '@/components/section-card';
import { SectionTitle } from '@/components/section-title';
import { SupportLink } from '@/components/support-link';
import { portalRequestHeaders, type PublicPortal } from '@/lib/portals';

type Account = {
	hasPassword: boolean;
	hasGoogle: boolean;
	email: string | null;
	emailVerified: boolean;
	phone: string | null;
	phoneConfirmed: boolean;
};

export function AccountAccessSection({ portal }: { portal: PublicPortal }) {
	const { t } = useLanguage();
	const [account, setAccount] = useState<Account | null>(null);
	const [failed, setFailed] = useState(false);
	const [pending, setPending] = useState(false);
	const [result, setResult] = useState<string | null>(null);

	const load = useCallback(async () => {
		try {
			const response = await fetch('/api/account/password-link', {
				headers: portalRequestHeaders(portal),
				cache: 'no-store',
			});
			if (!response.ok) throw new Error('load_failed');
			setAccount((await response.json()) as Account);
			setFailed(false);
		} catch {
			setFailed(true);
		}
	}, [portal]);

	useEffect(() => {
		// Contacts can change elsewhere on the page or in another tab.
		const refresh = () => void load();
		queueMicrotask(refresh);
		window.addEventListener('focus', refresh);
		return () => window.removeEventListener('focus', refresh);
	}, [load]);

	async function sendLink() {
		setPending(true);
		setResult(null);
		try {
			const response = await fetch('/api/account/password-link', {
				method: 'POST',
				headers: portalRequestHeaders(portal),
			});
			const data = (await response.json().catch(() => null)) as { message?: string } | null;
			if (response.ok) setResult(t.accountLinkSent);
			else setResult(response.status === 429 && data?.message ? data.message : t.accountLinkFailed);
		} catch {
			toast.error(t.accountLinkFailed);
		} finally {
			setPending(false);
		}
	}

	const methods = account
		? [
				account.hasPassword &&
					(portal === 'client' ? t.accountMethodPhonePassword : t.accountMethodEmailPassword),
				account.hasGoogle && t.accountMethodGoogle,
			].filter(Boolean).join(', ')
		: '';

	return (
		<SectionCard className='mt-8 space-y-3 text-left'>
			<SectionTitle>{t.accountTitle}</SectionTitle>
			{failed ? (
				<>
					<p role='alert' className='text-sm text-foreground'>{t.accountLoadError}</p>
					<Button variant='secondary' onClick={() => void load()}>{t.accountRetry}</Button>
				</>
			) : !account ? (
				<p role='status' className='text-sm text-muted'>{t.authPleaseWait}</p>
			) : (
				<>
					<dl className='space-y-2 text-sm'>
						<div>
							<dt className='font-semibold'>{t.accountSignInMethod}</dt>
							<dd>{methods || t.accountNotSet}</dd>
						</div>
						<div>
							<dt className='font-semibold'>{t.accountEmail}</dt>
							<dd className='break-all'>
								{account.email
									? `${account.email} — ${account.emailVerified ? t.accountVerified : t.accountUnverified}`
									: t.accountNotSet}
							</dd>
							{account.email && !account.emailVerified ? (
								<dd>
									<a href='#email-verification' className='text-accent underline underline-offset-2'>
										{t.accountVerifyAction}
									</a>
								</dd>
							) : null}
						</div>
						<div>
							<dt className='font-semibold'>{t.accountPhone}</dt>
							<dd>
								{account.phone
									? `${account.phone} — ${account.phoneConfirmed ? t.accountPhoneConfirmed : t.accountPhoneUnconfirmed}`
									: t.accountNotSet}
							</dd>
						</div>
					</dl>
					{account.hasPassword && account.email ? (
						<Button variant='secondary' loading={pending} loadingLabel={t.authPleaseWait} onClick={() => void sendLink()}>
							{t.accountSendLink}
						</Button>
					) : null}
					{account.hasGoogle && !account.hasPassword ? (
						<p className='text-sm text-muted'>{t.accountGoogleNote}</p>
					) : null}
					{result ? <p role='status' className='text-sm text-foreground'>{result}</p> : null}
				</>
			)}
			<SupportLink />
		</SectionCard>
	);
}
