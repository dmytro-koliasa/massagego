'use client';

import {
	useEffect,
	useId,
	useRef,
	useState,
	useSyncExternalStore,
} from 'react';
import { Button } from '@/components/form/button';
import { FieldLabel } from '@/components/form/field-label';
import { Input } from '@/components/form/input';
import { useLanguage } from '@/components/language-provider';
import {
	filterEuropeTimeZones,
	type EuropeTimeZone,
} from '@/lib/europe-timezones';
import {
	portalRequestHeaders,
	type PublicPortal,
} from '@/lib/portals';
import { formatTimeZoneOffsetLabel } from '@/lib/timezone';
import { CITY_QUERY_MIN } from '@/lib/validation';

type CityTimezoneHit = {
	key: string;
	kind: 'city';
	label: string;
	detail: string;
	timeZone: string;
};

type CatalogTimezoneHit = {
	key: string;
	kind: 'catalog';
	label: string;
	detail: string;
	timeZone: string;
};

type TimezoneHit = CityTimezoneHit | CatalogTimezoneHit;

type CityApiSuggestion = {
	id: string;
	label: string;
	detail: string;
	timeZone?: string | null;
};

type TimezoneCitySearchProps = {
	value: string;
	onChange: (value: string) => void;
	label: string;
	lang: 'en' | 'uk';
	portal?: PublicPortal;
	labelSize?: 'sm' | 'md';
	id?: string;
};

/**
 * Explicit city → timezone search (same glued Search control as city field),
 * plus local European-continent IANA catalog matches.
 */
export function TimezoneCitySearch({
	value,
	onChange,
	label,
	lang,
	portal = 'masseur',
	labelSize = 'md',
	id = 'profile-timezone',
}: TimezoneCitySearchProps) {
	const { t } = useLanguage();
	const listId = useId();
	const wrapRef = useRef<HTMLDivElement>(null);
	const inputRef = useRef<HTMLInputElement>(null);
	const hydrated = useSyncExternalStore(
		() => () => {},
		() => true,
		() => false,
	);
	const [hits, setHits] = useState<TimezoneHit[]>([]);
	const [open, setOpen] = useState(false);
	const [loading, setLoading] = useState(false);
	const [searched, setSearched] = useState(false);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		function onPointerDown(event: MouseEvent) {
			if (!wrapRef.current?.contains(event.target as Node)) {
				setOpen(false);
			}
		}
		document.addEventListener('mousedown', onPointerDown);
		return () => document.removeEventListener('mousedown', onPointerDown);
	}, []);

	function catalogHits(query: string): CatalogTimezoneHit[] {
		return filterEuropeTimeZones(query, lang).map((zone: EuropeTimeZone) => ({
			key: `catalog:${zone.id}`,
			kind: 'catalog' as const,
			label: zone.id,
			detail: formatTimeZoneOffsetLabel(zone.id),
			timeZone: zone.id,
		}));
	}

	async function runSearch() {
		const liveQuery = value.trim() || inputRef.current?.value.trim() || '';
		if (liveQuery.length < CITY_QUERY_MIN || loading) {
			return;
		}

		setLoading(true);
		setSearched(false);
		setError(null);
		setOpen(true);

		const localHits = catalogHits(liveQuery);
		const knownZones = new Set(localHits.map(hit => hit.timeZone));

		try {
			const headers = portalRequestHeaders(portal);
			const response = await fetch(
				`/api/geocode/city?q=${encodeURIComponent(liveQuery)}&lang=${lang}`,
				{ headers },
			);
			if (response.status === 429) {
				const data = (await response.json().catch(() => null)) as {
					message?: string;
				} | null;
				setHits(localHits);
				setError(data?.message ?? t.citySearchRateLimited);
				setSearched(true);
				return;
			}
			if (!response.ok) {
				setHits(localHits);
				setError(localHits.length > 0 ? null : t.citySearchError);
				setSearched(true);
				return;
			}
			const data = (await response.json()) as {
				results?: CityApiSuggestion[];
			};
			const cityHits: CityTimezoneHit[] = [];
			for (const item of data.results ?? []) {
				const zone = item.timeZone?.trim();
				if (!zone || knownZones.has(zone)) continue;
				knownZones.add(zone);
				cityHits.push({
					key: `city:${item.id}`,
					kind: 'city',
					label: item.label,
					detail: `${zone} · ${formatTimeZoneOffsetLabel(zone)}`,
					timeZone: zone,
				});
			}
			setHits([...localHits, ...cityHits]);
			setSearched(true);
		} catch {
			setHits(localHits);
			setError(localHits.length > 0 ? null : t.citySearchError);
			setSearched(true);
		} finally {
			setLoading(false);
		}
	}

	function pickHit(hit: TimezoneHit) {
		onChange(hit.timeZone);
		if (inputRef.current) inputRef.current.value = hit.timeZone;
		setHits([]);
		setOpen(false);
		setSearched(false);
		setError(null);
	}

	return (
		<div
			ref={wrapRef}
			className='relative block text-left'
			data-testid='timezone-city-search'
			data-hydrated={hydrated ? 'true' : 'false'}
		>
			<FieldLabel size={labelSize} as='label' htmlFor={id}>
				{label}
			</FieldLabel>
			<div className='relative'>
				<div className='flex items-center'>
					<Input
						ref={inputRef}
						id={id}
						type='text'
						role='combobox'
						aria-expanded={open && hits.length > 0}
						aria-controls={listId}
						aria-autocomplete='list'
						autoComplete='off'
						data-testid='timezone-search-input'
						value={value}
						onChange={event => {
							onChange(event.target.value);
							setHits([]);
							setSearched(false);
							setError(null);
							setOpen(false);
						}}
						onKeyDown={event => {
							if (event.key === 'Enter') {
								event.preventDefault();
								void runSearch();
							}
						}}
						onFocus={() => {
							if (hits.length > 0 || searched || error) setOpen(true);
						}}
						placeholder='Europe/Kyiv'
						fullWidth
						className='min-w-0 flex-1 rounded-l-[var(--radius-control)] rounded-r-none border-r-0'
					/>
					<Button
						data-testid='timezone-search-button'
						loading={loading}
						loadingLabel={t.authPleaseWait}
						className='rounded-l-none'
						onClick={() => {
							void runSearch();
						}}
					>
						{t.citySearchAction}
					</Button>
				</div>

				{open && (hits.length > 0 || loading || searched || error) ? (
					<ul
						id={listId}
						role='listbox'
						className='absolute left-0 right-0 top-full z-20 mt-1 max-h-56 overflow-auto rounded-lg border border-surface-border bg-surface py-1 shadow-lg'
					>
						{error ? (
							<li className='px-3 py-2 text-sm text-muted'>{error}</li>
						) : null}
						{loading && hits.length === 0 && !error ? (
							<li className='px-3 py-2 text-sm text-muted'>…</li>
						) : null}
						{!loading && searched && hits.length === 0 && !error ? (
							<li className='px-3 py-2 text-sm text-muted'>
								{t.profileTimezoneSearchEmpty}
							</li>
						) : null}
						{hits.map(hit => (
							<li
								key={hit.key}
								role='option'
								aria-selected={hit.timeZone === value}
							>
								<button
									type='button'
									className='flex w-full flex-col gap-0.5 px-3 py-2 text-left transition hover:bg-accent-soft'
									onMouseDown={event => event.preventDefault()}
									onClick={() => pickHit(hit)}
								>
									<span className='text-sm text-foreground'>{hit.label}</span>
									<span className='text-xs text-muted'>{hit.detail}</span>
								</button>
							</li>
						))}
					</ul>
				) : null}
			</div>
			<p className='mt-1.5 text-sm text-muted'>{t.profileTimezoneSearchHint}</p>
		</div>
	);
}
