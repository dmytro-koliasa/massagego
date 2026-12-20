'use client';

import { useCallback, useEffect, useState, type KeyboardEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import { useLanguage } from '@/components/language-provider';
import {
	DASHBOARD_TABS,
	dashboardTabFor,
	dashboardTabHref,
	type DashboardTab,
} from '@/lib/masseur-dashboard-tabs';

/** Keeps the shown tab in step with the address, and brings a linked element into view. */
export function useDashboardTab(initialTab: DashboardTab) {
	const [tab, setTab] = useState(initialTab);
	const [target, setTarget] = useState<{ id: string } | null>(null);

	const syncFromAddress = useCallback(() => {
		const { search, hash } = window.location;
		setTab(dashboardTabFor(search, hash));
		setTarget(hash ? { id: hash.slice(1) } : null);
	}, []);

	useEffect(() => {
		window.addEventListener('hashchange', syncFromAddress);
		window.addEventListener('popstate', syncFromAddress);
		return () => {
			window.removeEventListener('hashchange', syncFromAddress);
			window.removeEventListener('popstate', syncFromAddress);
		};
	}, [syncFromAddress]);

	// The calendar measures itself, which it cannot do while hidden.
	useEffect(() => {
		if (tab === 'schedule') window.dispatchEvent(new Event('resize'));
	}, [tab]);

	// Runs after the tab is shown: the browser cannot scroll to a hidden element.
	useEffect(() => {
		if (!target) return;
		function reveal() {
			const element = document.getElementById(target!.id);
			if (!element) return false;
			if (!element.hasAttribute('tabindex')) element.setAttribute('tabindex', '-1');
			element.focus({ preventScroll: true });
			element.scrollIntoView({ block: 'start' });
			return true;
		}
		if (reveal()) return;
		// Some targets, such as reviews, appear only after their data has loaded.
		const observer = new MutationObserver(() => {
			if (reveal()) observer.disconnect();
		});
		observer.observe(document.body, { childList: true, subtree: true });
		const timer = window.setTimeout(() => observer.disconnect(), 10_000);
		return () => {
			window.clearTimeout(timer);
			observer.disconnect();
		};
	}, [target]);

	const selectTab = useCallback((next: DashboardTab) => {
		const { pathname, search, hash } = window.location;
		if (dashboardTabFor(search, hash) !== next) {
			window.history.pushState(null, '', dashboardTabHref(pathname, next));
		}
		setTab(next);
		setTarget(null);
	}, []);

	return { tab, selectTab, syncFromAddress };
}

/** Client navigation changes the query without any event; this reports it. */
export function DashboardAddressSync({ onChange }: { onChange: () => void }) {
	const query = useSearchParams().toString();
	useEffect(() => {
		onChange();
	}, [query, onChange]);
	return null;
}

export function DashboardTabList({ tab, onSelect, unsaved }: {
	tab: DashboardTab;
	onSelect: (tab: DashboardTab) => void;
	unsaved: Record<DashboardTab, boolean>;
}) {
	const { t } = useLanguage();
	const labels = { today: t.dashboardTabToday, schedule: t.dashboardTabSchedule, profile: t.dashboardTabProfile };

	function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
		const index = DASHBOARD_TABS.indexOf(tab);
		const last = DASHBOARD_TABS.length - 1;
		const next = {
			ArrowLeft: index === 0 ? last : index - 1,
			ArrowRight: index === last ? 0 : index + 1,
			Home: 0,
			End: last,
		}[event.key];
		if (next === undefined) return;
		event.preventDefault();
		onSelect(DASHBOARD_TABS[next]);
		document.getElementById(`dashboard-tab-${DASHBOARD_TABS[next]}`)?.focus();
	}

	return (
		<div
			role='tablist'
			aria-label={t.masseurPageTitle}
			onKeyDown={onKeyDown}
			className='mt-6 grid grid-cols-3 gap-1 rounded-xl border border-surface-border p-1'
		>
			{DASHBOARD_TABS.map(item => (
				<button
					key={item}
					type='button'
					role='tab'
					id={`dashboard-tab-${item}`}
					aria-selected={tab === item}
					aria-controls={`dashboard-panel-${item}`}
					tabIndex={tab === item ? 0 : -1}
					onClick={() => onSelect(item)}
					className={`flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-lg px-1 text-sm font-semibold ${
						tab === item ? 'bg-accent text-accent-foreground' : 'text-foreground hover:bg-surface-border/40'
					}`}
				>
					{labels[item]}
					{unsaved[item] ? (
						<>
							<span aria-hidden className='h-2 w-2 shrink-0 rounded-full bg-current' />
							<span className='sr-only'>, {t.dashboardTabUnsaved}</span>
						</>
					) : null}
				</button>
			))}
		</div>
	);
}
