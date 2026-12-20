'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { servicePlaceLabel } from '@/components/service-place-labels';
import { Checkbox } from '@/components/form/checkbox';
import { Input } from '@/components/form/input';
import { Select } from '@/components/form/select';
import { useLanguage } from '@/components/language-provider';
import {
	CATALOG_NAME_MAX,
	CATALOG_NAME_MIN,
	type CatalogFilters,
} from '@/lib/catalog-filters';
import { CLIENT_BOOKING_WINDOW_DAYS, DAY_END_HOUR, DAY_START_HOUR } from '@/lib/booking-constants';
import {
	COMMUNICATION_LANGUAGE_CATALOG,
	getCommunicationLanguageLabel,
	type CommunicationLanguageId,
} from '@/lib/communication-languages';
import { MASSAGE_TYPE_IDS, massageTypeLabels, type MassageTypeId } from '@/lib/massage-types';
import { SERVICE_PLACE_IDS, type ServicePlaceId } from '@/lib/service-places';

const LANGUAGE_IDS = Object.keys(COMMUNICATION_LANGUAGE_CATALOG) as CommunicationLanguageId[];

const hours = (from: number, to: number) =>
	Array.from({ length: to - from + 1 }, (_, i) => `${String(from + i).padStart(2, '0')}:00`);
const FROM_HOURS = hours(DAY_START_HOUR, DAY_END_HOUR - 1);
const TO_HOURS = hours(DAY_START_HOUR + 1, DAY_END_HOUR);

function normalizeName(value: string) {
	const text = value.replace(/\s+/g, ' ').trim().slice(0, CATALOG_NAME_MAX);
	return text.length >= CATALOG_NAME_MIN ? text : '';
}

function toggle<T extends string>(list: T[], id: T, on: boolean): T[] {
	return on ? [...list, id] : list.filter(item => item !== id);
}

function localDate(offsetDays: number) {
	const day = new Date();
	day.setDate(day.getDate() + offsetDays);
	return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
}

function Group({
	title,
	count,
	children,
}: {
	title: string;
	count: number;
	children: ReactNode;
}) {
	return (
		<details className='rounded-lg border border-surface-border bg-background px-3 py-2' open={count > 0}>
			<summary className='cursor-pointer text-sm font-medium text-foreground'>
				{title}
				{count > 0 ? ` (${count})` : ''}
			</summary>
			<div className='mt-2 grid max-h-56 gap-1 overflow-y-auto pe-1'>{children}</div>
		</details>
	);
}

function Option({
	label,
	checked,
	onChange,
}: {
	label: string;
	checked: boolean;
	onChange: (checked: boolean) => void;
}) {
	return (
		<label className='flex min-h-9 items-center gap-2 text-sm text-foreground'>
			<Checkbox checked={checked} onChange={event => onChange(event.target.checked)} />
			{label}
		</label>
	);
}

type Props = {
	filters: CatalogFilters;
	disabled: boolean;
	onChange: (next: CatalogFilters) => void;
};

/** Seven catalog filters (#391). Every change goes to the URL through `onChange`. */
export function CatalogFiltersPanel({ filters, disabled, onChange }: Props) {
	const { t, locale } = useLanguage();
	const [name, setName] = useState(filters.q);
	const latest = useRef({ filters, onChange });
	useEffect(() => {
		latest.current = { filters, onChange };
	});

	// Keep the box in step when the name is removed elsewhere (chip, reset).
	const [shownQ, setShownQ] = useState(filters.q);
	if (shownQ !== filters.q) {
		setShownQ(filters.q);
		if (normalizeName(name) !== filters.q) setName(filters.q);
	}

	// Search while typing, after a short pause.
	useEffect(() => {
		if (normalizeName(name) === latest.current.filters.q) return;
		const timer = window.setTimeout(() => {
			const { filters: current, onChange: apply } = latest.current;
			apply({ ...current, q: normalizeName(name) });
		}, 500);
		return () => window.clearTimeout(timer);
	}, [name]);

	const set = (patch: Partial<CatalogFilters>) => onChange({ ...filters, ...patch });

	return (
		<div className='grid gap-3 sm:grid-cols-2 lg:grid-cols-4'>
			<div className='grid gap-1'>
				<label htmlFor='catalog-filter-date' className='text-sm font-medium text-foreground'>
					{t.catalogFilterDate}
				</label>
				<Input
					id='catalog-filter-date'
					type='date'
					fullWidth
					disabled={disabled}
					min={localDate(0)}
					max={localDate(CLIENT_BOOKING_WINDOW_DAYS)}
					value={filters.date ?? ''}
					onChange={event => {
						const date = event.target.value || null;
						set(date ? { date } : { date: null, from: null, to: null });
					}}
				/>
			</div>
			<div className='grid gap-1'>
				<label htmlFor='catalog-filter-from' className='text-sm font-medium text-foreground'>
					{t.catalogFilterFrom}
				</label>
				<Select
					id='catalog-filter-from'
					fullWidth
					disabled={disabled || !filters.date}
					value={filters.from ?? ''}
					onChange={event => set({ from: event.target.value || null })}
				>
					<option value=''>{t.catalogFilterAnyTime}</option>
					{FROM_HOURS.map(hour => (
						<option key={hour} value={hour}>
							{hour}
						</option>
					))}
				</Select>
			</div>
			<div className='grid gap-1'>
				<label htmlFor='catalog-filter-to' className='text-sm font-medium text-foreground'>
					{t.catalogFilterTo}
				</label>
				<Select
					id='catalog-filter-to'
					fullWidth
					disabled={disabled || !filters.date}
					value={filters.to ?? ''}
					onChange={event => set({ to: event.target.value || null })}
				>
					<option value=''>{t.catalogFilterAnyTime}</option>
					{TO_HOURS.filter(hour => !filters.from || hour > filters.from).map(hour => (
						<option key={hour} value={hour}>
							{hour}
						</option>
					))}
				</Select>
			</div>
			<p className='self-end text-xs text-muted'>{t.catalogFilterTimeHint}</p>

			<div className='grid gap-1'>
				<label htmlFor='catalog-filter-name' className='text-sm font-medium text-foreground'>
					{t.catalogFilterName}
				</label>
				<Input
					id='catalog-filter-name'
					type='search'
					fullWidth
					maxLength={CATALOG_NAME_MAX}
					value={name}
					aria-describedby='catalog-filter-name-hint'
					onChange={event => setName(event.target.value)}
					onKeyDown={event => {
						if (event.key === 'Enter') {
							event.preventDefault();
							set({ q: normalizeName(name) });
						}
					}}
				/>
				<span id='catalog-filter-name-hint' className='text-xs text-muted'>
					{t.catalogFilterNameHint}
				</span>
			</div>

			<Group title={t.catalogFilterType} count={filters.types.length}>
				{MASSAGE_TYPE_IDS.map((id: MassageTypeId) => (
					<Option
						key={id}
						label={massageTypeLabels[id][locale]}
						checked={filters.types.includes(id)}
						onChange={on => set({ types: toggle(filters.types, id, on) })}
					/>
				))}
			</Group>
			<Group title={t.catalogFilterPlace} count={filters.places.length}>
				{SERVICE_PLACE_IDS.map((id: ServicePlaceId) => (
					<Option
						key={id}
						label={servicePlaceLabel(t, id)}
						checked={filters.places.includes(id)}
						onChange={on => set({ places: toggle(filters.places, id, on) })}
					/>
				))}
			</Group>
			<Group title={t.catalogFilterLanguage} count={filters.langs.length}>
				{LANGUAGE_IDS.map(id => (
					<Option
						key={id}
						label={getCommunicationLanguageLabel(id, locale)}
						checked={filters.langs.includes(id)}
						onChange={on => set({ langs: toggle(filters.langs, id, on) })}
					/>
				))}
			</Group>

			<div className='grid content-start gap-1 sm:col-span-2 lg:col-span-4 lg:grid-cols-2'>
				<Option
					label={t.catalogFilterKids}
					checked={filters.kids}
					onChange={on => set({ kids: on })}
				/>
				<Option
					label={t.catalogFilterSoon}
					checked={filters.soon}
					onChange={on => set({ soon: on })}
				/>
			</div>
		</div>
	);
}
