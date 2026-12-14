'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/form/button';
import { useLanguage } from '@/components/language-provider';

export type EmailDelivery = { sent: boolean; retryAfterSec?: number };
type Portal = 'client' | 'masseur';

function storageKey(portal: Portal) {
	return `registration-email-delivery:${portal}`;
}

export function rememberRegistrationDelivery(portal: Portal, result: EmailDelivery) {
	try {
		sessionStorage.setItem(storageKey(portal), JSON.stringify({
			sent: result.sent,
			until: Date.now() + (result.retryAfterSec ?? 0) * 1000,
		}));
	} catch {
		// The dashboard still offers resend if browser storage is unavailable.
	}
}

export function EmailVerificationBanner({ portal, changedEmail }: {
	portal: Portal;
	changedEmail?: { delivery: EmailDelivery; receivedAt: number };
}) {
	const { t } = useLanguage();
	const [registration, setRegistration] = useState<{ sent: boolean; until: number }>();
	const [latest, setLatest] = useState<{ sent: boolean; limited?: boolean; until: number }>();
	const [pending, setPending] = useState(false);
	const [now, setNow] = useState(0);
	const notice = useRef<HTMLDivElement>(null);

	useEffect(() => {
		const initialize = window.setTimeout(() => {
			setNow(Date.now());
			try {
				const key = storageKey(portal);
				const raw = sessionStorage.getItem(key);
				if (raw) {
					const result = JSON.parse(raw);
					setRegistration(result);
					sessionStorage.removeItem(key);
					if (result.sent === false) notice.current?.focus();
				}
			} catch {
				// No registration message to restore.
			}
		}, 0);
		const tick = window.setInterval(() => setNow(Date.now()), 1000);
		return () => {
			window.clearTimeout(initialize);
			window.clearInterval(tick);
		};
	}, [portal]);

	const changedUntil = changedEmail
		? changedEmail.receivedAt + (changedEmail.delivery.retryAfterSec ?? 0) * 1000
		: 0;
	const until = latest?.until ?? (changedEmail ? changedUntil : registration?.until ?? 0);
	const seconds = now ? Math.max(0, Math.ceil((until - now) / 1000)) : 0;
	const message = latest
		? latest.sent ? t.authVerifyEmailSent : latest.limited ? t.authVerifyEmailRetry : t.authVerifyEmailFailed
		: changedEmail
			? changedEmail.delivery.sent ? t.profileEmailSavedAndSent : t.profileEmailSavedSendFailed
			: registration?.sent === false ? t.authAccountCreatedSendFailed
				: portal === 'masseur' ? t.masseurEmailVerifyBannerSupport : t.profileEmailUnverified;

	async function resend() {
		setPending(true);
		try {
			const response = await fetch('/api/auth/verify-email/resend', {
				method: 'POST',
				headers: { 'x-portal': portal },
			});
			const data = await response.json();
			setLatest({
				sent: response.ok && data.ok === true,
				limited: response.status === 429,
				until: Date.now() + (data.retryAfterSec ?? 0) * 1000,
			});
		} catch {
			setLatest({ sent: false, until: 0 });
		} finally {
			setPending(false);
		}
	}

	return (
		<div id="email-verification" ref={notice} tabIndex={-1} className="my-6 scroll-mt-24 rounded-xl border border-surface-border bg-background/50 p-4 text-left">
			{portal === 'masseur' && <h2 className="font-semibold">{t.masseurEmailVerifyBannerTitle}</h2>}
			<p role="status" className="text-sm text-foreground">{message}</p>
			{seconds > 0 && <p className="mt-1 text-sm text-muted">{t.authVerifyEmailRetryTime.replace('{n}', String(seconds))}</p>}
			<Button className="mt-3" variant="secondary" disabled={seconds > 0} loading={pending}
				loadingLabel={t.authPleaseWait} onClick={() => void resend()}>
				{portal === 'masseur' ? t.masseurEmailVerifyResend : t.profileResendVerification}
			</Button>
		</div>
	);
}
