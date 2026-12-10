'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useLanguage } from '@/components/language-provider';
import {
	IN_APP_NOTIFICATION_BADGE_CAP,
	IN_APP_NOTIFICATION_POLL_MS,
} from '@/lib/booking-constants';
import { portalRequestHeaders, type PublicPortal } from '@/lib/portals';

type Props = {
	href: string;
	portal: PublicPortal;
};

function formatBadge(count: number): string {
	if (count <= 0) return '';
	if (count > IN_APP_NOTIFICATION_BADGE_CAP) {
		return `${IN_APP_NOTIFICATION_BADGE_CAP}+`;
	}
	return String(count);
}

function BellIcon() {
	return (
		<svg
			width='18'
			height='18'
			viewBox='0 0 24 24'
			fill='none'
			aria-hidden
			className='shrink-0'
		>
			<path
				d='M6 9.5a6 6 0 0 1 12 0c0 3.2.8 4.6 1.5 5.5H4.5C5.2 14.1 6 12.7 6 9.5Z'
				stroke='currentColor'
				strokeWidth='1.75'
				strokeLinejoin='round'
			/>
			<path
				d='M10 18.5a2 2 0 0 0 4 0'
				stroke='currentColor'
				strokeWidth='1.75'
				strokeLinecap='round'
			/>
		</svg>
	);
}

export function NotificationNavLink({ href, portal }: Props) {
	const { t } = useLanguage();
	const [count, setCount] = useState(0);

	useEffect(() => {
		let cancelled = false;

		async function load() {
			try {
				const response = await fetch(
					'/api/notifications/inbox/unread-count',
					{ headers: portalRequestHeaders(portal) },
				);
				if (!response.ok) return;
				const data = (await response.json()) as { count?: number };
				if (!cancelled && typeof data.count === 'number') {
					setCount(data.count);
				}
			} catch {
				/* ignore transient poll errors */
			}
		}

		void load();
		const timer = window.setInterval(() => {
			void load();
		}, IN_APP_NOTIFICATION_POLL_MS);

		return () => {
			cancelled = true;
			window.clearInterval(timer);
		};
	}, [portal]);

	const badge = formatBadge(count);

	return (
		<Link
			href={href}
			className='inline-flex h-[var(--control-height-sm)] shrink-0 items-center gap-2 self-start rounded-[var(--radius-control)] border border-surface-border bg-background px-3 text-sm font-medium text-foreground transition hover:border-accent hover:text-accent sm:self-auto'
		>
			<BellIcon />
			<span>{t.notifNavLink}</span>
			{badge ? (
				<span
					className='inline-flex min-w-5 items-center justify-center rounded-full bg-accent px-1.5 py-0.5 text-[11px] font-semibold leading-none text-accent-foreground'
					aria-label={t.notifUnreadBadgeLabel.replace('{count}', String(count))}
				>
					{badge}
				</span>
			) : null}
		</Link>
	);
}
