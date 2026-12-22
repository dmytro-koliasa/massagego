'use client';

import { initialsFromName } from '@/lib/initials';
import { ServicePlaceLabels } from '@/components/service-place-labels';
import { ProfessionLabels } from '@/components/profession-labels';
import { ReviewSummary } from '@/components/reviews/star-rating';
import type { ReviewSummaryDto } from '@/lib/reviews/types';
import type { ProfessionLabelId } from '@/lib/profession-labels';
import { yearsOfExperienceLabel } from '@/lib/years-of-experience';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
	useEffect,
	useMemo,
	useRef,
	useState,
	useTransition,
} from 'react';
import { BackNavLink } from '@/components/back-nav-link';
import { CatalogFiltersPanel } from '@/components/catalog-filters-panel';
import { ClientProfileCard } from '@/components/client-profile-card';
import { servicePlaceLabel } from '@/components/service-place-labels';
import { ClientUpcomingSessions } from '@/components/client-upcoming-sessions';
import { ClientBookingHistory } from '@/components/client-booking-history';
import { AccountAccessSection } from '@/components/account-access-section';
import { MyComplaintsSection } from '@/components/my-complaints-section';
import { DeleteAccountSection } from '@/components/delete-account-section';
import { Button } from '@/components/form/button';
import { Select } from '@/components/form/select';
import { useLanguage } from '@/components/language-provider';
import { CLIENT_PROFILE_ID, CLIENT_SESSIONS_ID, type SessionsView } from '@/lib/client-sections';
import { ClientSessionsPanel } from '@/components/client-sessions-panel';
import { NotificationNavLink } from '@/components/notification-nav-link';
import { SectionCard } from '@/components/section-card';
import { FreeTimeSubscriptionsList } from '@/components/free-time-subscriptions-list';
import { SectionTitle } from '@/components/section-title';
import { FavoriteButton, useFavorites } from '@/components/favorite-button';
import { SegmentedControl } from '@/components/segmented-control';
import {
	buildCatalogProfileHref,
	buildClientCatalogHref,
	CATALOG_CARD_PARAM,
	CLIENT_MASSEURS_FOCUS_ID,
} from '@/lib/catalog-url';
import type { ClientProfile } from '@/lib/client-profile';
import {
	catalogConditions,
	EMPTY_CATALOG_FILTERS,
	removeCatalogCondition,
	type CatalogCondition,
	type CatalogFilters,
	type CatalogView,
} from '@/lib/catalog-filters';
import { getCommunicationLanguageLabel } from '@/lib/communication-languages';
import { massageTypeLabels, type MassageTypeId } from '@/lib/massage-types';
import type { ServicePlaceId } from '@/lib/service-places';
import { shouldSkipImageOptimization } from '@/lib/upload-url';
import { mainContentProps } from '@/lib/main-content';

export type MasseurCard = {
	id: string;
	slug: string | null;
	name: string | null;
	image: string | null;
	descriptionEn: string | null;
	descriptionUk: string | null;
	city: string | null;
	createdAt: string;
	nearestFreeAt: string | null;
	hasFreeTime: boolean;
	availabilityLabels: { en: string; uk: string };
	yearsOfExperience: number | null;
	acceptsChildren: boolean;
	servicePlaces: ServicePlaceId[];
	professionLabels: ProfessionLabelId[];
	rating: ReviewSummaryDto | null;
	favorite: boolean;
};

type ViewMode = 'grid' | 'table';

type LocalizedMasseur = {
	id: string;
	slug: string | null;
	name: string;
	description: string;
	image: string | null;
	hasFreeTime: boolean;
	availabilityLabel: string;
	experienceLabel: string | null;
	acceptsChildrenLabel: string | null;
	servicePlaces: ServicePlaceId[];
	professionLabels: ProfessionLabelId[];
	rating: ReviewSummaryDto | null;
	favorite: boolean;
};

type CityOption = {
	value: string;
	label: string;
	labels: { en: string; uk: string };
};

export type ClientCatalogSeed = {
	masseurs: MasseurCard[];
	page: number;
	pageSize: number;
	total: number;
	totalAll: number;
	totalPages: number;
	cities: CityOption[];
	cityFilter: string;
	defaultCityFilter: string;
	clientCityKey: string | null;
	clientCityLabel: string | null;
	filters: CatalogFilters;
};

type Props = {
	initialCatalog: ClientCatalogSeed;
	initialProfile: ClientProfile;
	initialView?: CatalogView;
	initialSessionsView?: SessionsView;
};

export function ClientMasseursView({ initialCatalog, initialProfile, initialView = 'grid', initialSessionsView = 'calendar' }: Props) {
	const { t, locale } = useLanguage();
	const router = useRouter();
	const [isPending, startTransition] = useTransition();
	const [viewMode, setViewMode] = useState<ViewMode>(initialView);
	const navGeneration = useRef(0);

	const {
		masseurs,
		cities,
		total,
		totalAll,
		totalPages,
		cityFilter,
		page,
		filters,
	} = initialCatalog;
	// A city that left the list is kept in the URL and explained (#391).
	const cityMissing =
		cityFilter !== 'all' && !cities.some(city => city.value === cityFilter);
	const conditions = catalogConditions(filters);
	const [panelOpen, setPanelOpen] = useState(conditions.length > 0);
	// Removing a favorite in the Favorites mode takes the card out of the list (#381).
	const favoriteActions = useFavorites((_id, saved) => {
		if (filters.fav && !saved) startTransition(() => router.refresh());
	});

	useEffect(() => {
		const params = new URLSearchParams(window.location.search);
		if (params.get('focus') !== CLIENT_MASSEURS_FOCUS_ID) return;
		const cardId = params.get(CATALOG_CARD_PARAM);
		const url = new URL(window.location.href);
		url.searchParams.delete('focus');
		url.searchParams.delete(CATALOG_CARD_PARAM);
		window.history.replaceState(
			{},
			'',
			`${url.pathname}${url.search}${url.hash}`,
		);
		// The card the client came from; when it is no longer listed, the section.
		const card = cardId
			? document.querySelector<HTMLElement>(
					`[data-catalog-card="${CSS.escape(cardId)}"]`,
				)
			: null;
		(card ?? document.getElementById(CLIENT_MASSEURS_FOCUS_ID))?.scrollIntoView({
			block: card ? 'center' : 'start',
		});
	}, []);

	function navigateCatalog(
		nextCity: string,
		nextPage: number,
		nextFilters: CatalogFilters = filters,
	) {
		const generation = ++navGeneration.current;
		const href = buildClientCatalogHref({
			city: nextCity,
			page: nextPage,
			filters: nextFilters,
			view: viewMode,
		});
		startTransition(() => {
			if (generation !== navGeneration.current) return;
			router.push(href);
		});
	}

	/** Card link: the profile carries the catalog state as it is now (#391). */
	function profileHref(masseur: { id: string; slug?: string | null }) {
		return buildCatalogProfileHref(masseur.slug || masseur.id, {
			city: cityFilter,
			page,
			filters,
			view: viewMode,
		});
	}

	/** A change of conditions starts again from the first page. */
	function changeFilters(next: CatalogFilters) {
		navigateCatalog(cityFilter, 1, next);
	}

	function changeView(next: ViewMode) {
		setViewMode(next);
		const url = new URL(window.location.href);
		if (next === 'table') url.searchParams.set('view', 'table');
		else url.searchParams.delete('view');
		window.history.replaceState(window.history.state, '', url);
	}

	function conditionLabel(condition: CatalogCondition): string {
		switch (condition.key) {
			case 'date': {
				const range =
					filters.from || filters.to
						? ` ${filters.from ?? ''}–${filters.to ?? ''}`
						: '';
				return `${filters.date}${range}`;
			}
			case 'types':
				return massageTypeLabels[condition.value as MassageTypeId][locale];
			case 'places':
				return servicePlaceLabel(t, condition.value as ServicePlaceId);
			case 'langs':
				return getCommunicationLanguageLabel(condition.value, locale);
			case 'kids':
				return t.catalogFilterKids;
			case 'q':
				return `“${filters.q}”`;
			case 'soon':
				return t.catalogFilterSoon;
		}
	}

	const localizedMasseurs: LocalizedMasseur[] = useMemo(
		() =>
			masseurs.map(masseur => {
				const name = masseur.name?.trim() || t.masseurFallbackName;
				const description =
					(locale === 'uk' ? masseur.descriptionUk : masseur.descriptionEn)?.trim() || '';

				return {
					id: masseur.id,
					slug: masseur.slug,
					name,
					description,
					image: masseur.image,
					hasFreeTime: masseur.hasFreeTime,
					availabilityLabel: masseur.availabilityLabels[locale],
					experienceLabel: yearsOfExperienceLabel(masseur.yearsOfExperience, locale),
					acceptsChildrenLabel: masseur.acceptsChildren ? t.profileAcceptsChildren : null,
					servicePlaces: masseur.servicePlaces,
					professionLabels: masseur.professionLabels,
					rating: masseur.rating,
					favorite: masseur.favorite,
				};
			}),
		[masseurs, locale, t.masseurFallbackName, t.profileAcceptsChildren],
	);

	const cityOptions = useMemo(
		() =>
			cities
				.map(city => ({ value: city.value, label: city.labels[locale] || city.label }))
				.sort((a, b) => a.label.localeCompare(b.label, locale, { sensitivity: 'base' })),
		[cities, locale],
	);

	const pageNumbers = useMemo(
		() => Array.from({ length: totalPages }, (_, index) => index + 1),
		[totalPages],
	);

	const showToolbar = totalAll > 0;
	const showPagination = showToolbar && totalPages > 1 && total > 0;
	const loading = isPending;

	return (
		<main {...mainContentProps} className='flex flex-1 flex-col bg-background py-10'>
			<div className='mx-auto w-full max-w-page flex-1 px-[15px]'>
				<div className='flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-4'>
					<h1 className='font-display text-4xl tracking-[-0.03em] text-foreground sm:text-5xl'>
						{t.clientPageTitle}
					</h1>
					<NotificationNavLink href='/client/notifications' portal='client' />
				</div>

				<nav aria-label={t.clientSectionsNavLabel} className='mt-6 flex gap-2 overflow-x-auto pb-1'>
					{[
						{ href: `#${CLIENT_SESSIONS_ID}`, label: t.clientSectionSessions },
						{ href: `#${CLIENT_MASSEURS_FOCUS_ID}`, label: t.clientSectionFind },
						{ href: `#${CLIENT_PROFILE_ID}`, label: t.clientSectionProfile },
					].map(item => (
						<a
							key={item.href}
							href={item.href}
							className='inline-flex min-h-11 shrink-0 items-center rounded-[var(--radius-control)] border border-surface-border bg-background px-4 text-sm font-medium text-foreground hover:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]'
						>
							{item.label}
						</a>
					))}
				</nav>

				<ClientUpcomingSessions />

				<SectionCard id={CLIENT_SESSIONS_ID} className='mt-8 scroll-mt-24'>
					<div className='mb-4 text-left'>
						<SectionTitle>{t.clientSessionsTitle}</SectionTitle>
						<p className='mt-1 text-sm text-muted'>{t.clientSessionsSupport}</p>
						<p className='mt-1 text-xs text-muted'>
							{t.sessionsHistoryHint}
						</p>
					</div>
					<ClientSessionsPanel initialView={initialSessionsView} />
					<ClientBookingHistory />
					<FreeTimeSubscriptionsList />
				</SectionCard>

				<SectionCard
					id={CLIENT_MASSEURS_FOCUS_ID}
					className='mt-10 scroll-mt-24'
					aria-label={t.masseursGridLabel}
				>
					<div className='mb-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between'>
						<div className='text-left'>
							<SectionTitle>{t.masseursGridLabel}</SectionTitle>
							<p className='mt-1 text-sm text-muted'>{t.clientPageSupport}</p>
						</div>

						{showToolbar ? (
							<div className='flex flex-wrap items-center gap-3 self-start sm:self-auto'>
								<Select
									value={cityFilter}
									disabled={loading}
									onChange={event => {
										navigateCatalog(event.target.value, 1);
									}}
									aria-label={t.masseursCityFilterLabel}
									className='min-w-[12rem]'
								>
									<option value='all'>{t.masseursCityFilterAll}</option>
									{cityMissing ? (
										<option value={cityFilter} disabled>
											{t.catalogCityMissingOption}
										</option>
									) : null}
									{cityOptions.map(city => (
										<option key={city.value} value={city.value}>
											{city.label}
										</option>
									))}
								</Select>

								<SegmentedControl
									ariaLabel={t.catalogModeLabel}
									value={filters.fav ? 'fav' : 'all'}
									onChange={mode => changeFilters({ ...filters, fav: mode === 'fav' })}
									options={[
										{ value: 'all', label: t.catalogModeAll },
										{ value: 'fav', label: t.catalogModeFavorites },
									]}
								/>

								<SegmentedControl
									ariaLabel={t.masseursViewLabel}
									value={viewMode}
									onChange={changeView}
									options={[
										{ value: 'grid', label: t.masseursViewGrid },
										{ value: 'table', label: t.masseursViewTable },
									]}
								/>
							</div>
						) : null}
					</div>

					{showToolbar ? (
						<>
							<details
								className='mb-4 rounded-lg border border-surface-border p-3'
								open={panelOpen}
								onToggle={event => setPanelOpen(event.currentTarget.open)}
							>
								<summary className='cursor-pointer text-sm font-medium text-foreground'>
									{t.catalogFiltersTitle}
									{conditions.length > 0 ? ` (${conditions.length})` : ''}
								</summary>
								<div className='mt-3'>
									<CatalogFiltersPanel
										filters={filters}
										disabled={loading}
										onChange={changeFilters}
									/>
								</div>
							</details>
							{conditions.length > 0 ? (
								<div
									role='group'
									aria-label={t.catalogFiltersActive}
									className='mb-4 flex flex-wrap items-center gap-2'
								>
									{conditions.map(condition => {
										const label = conditionLabel(condition);
										return (
											<Button
												key={`${condition.key}:${'value' in condition ? condition.value : ''}`}
												variant='secondary'
												size='sm'
												disabled={loading}
												aria-label={`${t.catalogFilterRemove}: ${label}`}
												onClick={() =>
													changeFilters(removeCatalogCondition(filters, condition))
												}
											>
												{label} ×
											</Button>
										);
									})}
									<Button
										variant='ghost'
										size='sm'
										disabled={loading}
										onClick={() => changeFilters({ ...EMPTY_CATALOG_FILTERS, fav: filters.fav })}
									>
										{t.catalogFiltersReset}
									</Button>
								</div>
							) : null}
							<p aria-live='polite' className='mb-3 text-sm text-muted'>
								{loading ? '' : `${t.catalogResultCount}: ${total}`}
							</p>
						</>
					) : null}

					{loading ? (
						<p className='text-sm text-muted'>{t.masseursLoading}</p>
					) : totalAll === 0 ? (
						<p className='rounded-lg border border-dashed border-surface-border px-6 py-12 text-center text-muted'>
							{t.masseursEmpty}
						</p>
					) : total === 0 ? (
						<div className='rounded-lg border border-dashed border-surface-border px-6 py-12 text-center'>
							<p className='text-muted'>
								{filters.fav
									? conditions.length > 0
										? t.catalogFavoritesNoMatch
										: t.catalogFavoritesEmpty
									: cityMissing
									? t.catalogCityMissing
									: conditions.length > 0
										? t.catalogNoResults
										: cityFilter !== 'all'
											? t.masseursEmptyInCity
											: t.masseursFilterEmpty}
							</p>
							<div className='mt-4 flex flex-wrap justify-center gap-2'>
								{filters.fav ? (
									<Button
										variant='secondary'
										onClick={() => changeFilters({ ...filters, fav: false })}
									>
										{t.catalogShowAllMasseurs}
									</Button>
								) : null}
								{cityFilter !== 'all' && totalAll > 0 ? (
									<Button
										variant='secondary'
										onClick={() => navigateCatalog('all', 1)}
									>
										{t.masseursShowAllCities}
									</Button>
								) : null}
								{conditions.length > 0 ? (
									<Button
										variant='secondary'
										onClick={() => changeFilters({ ...EMPTY_CATALOG_FILTERS, fav: filters.fav })}
									>
										{t.catalogResetFilters}
									</Button>
								) : null}
							</div>
						</div>
					) : viewMode === 'grid' ? (
						<ul className='grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3'>
							{localizedMasseurs.map(masseur => (
								<li key={masseur.id} data-catalog-card={masseur.id} className='relative'>
									<FavoriteButton
										className='absolute right-3 top-3 z-10'
										masseurName={masseur.name}
										favorite={favoriteActions.isFavorite(masseur.id, masseur.favorite)}
										pending={favoriteActions.pending[masseur.id]}
										onToggle={() =>
											favoriteActions.toggle(
												masseur.id,
												favoriteActions.isFavorite(masseur.id, masseur.favorite),
											)
										}
									/>
									<Link
										href={profileHref(masseur)}
										className='group flex h-full flex-col overflow-hidden rounded-xl border border-surface-border bg-background/50 transition duration-300 hover:-translate-y-0.5 hover:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]'
									>
										<CardPhoto
											name={masseur.name}
											image={masseur.image}
											badges={[
												masseur.experienceLabel,
												masseur.acceptsChildrenLabel,
											].filter((label): label is string => Boolean(label))}
										/>
										<div className='flex min-w-0 flex-1 flex-col px-5 pb-5 pt-[15px]'>
											<h3 className='truncate font-display text-xl tracking-[-0.02em] text-foreground'>
												{masseur.name}
											</h3>
											<ReviewSummary
												summary={masseur.rating}
												starSizeClass='size-[calc(1.8rem-3px)]'
											/>
											<div className='mt-[5px]'>
												<ProfessionLabels labels={masseur.professionLabels} />
											</div>
											<div className='mt-[10px]'>
												<ServicePlaceLabels places={masseur.servicePlaces} />
											</div>
											<p
												className={`mt-[9px] text-left text-sm font-medium ${
													masseur.hasFreeTime
														? 'text-[color:var(--accent)]'
														: 'text-red-700 dark:text-red-400'
												}`}
											>
												<AvailabilityLabelLines
													label={masseur.availabilityLabel}
													hasFreeTime={masseur.hasFreeTime}
												/>
											</p>
											{/* Span (not nested <a>): whole card is already the link */}
											<span className='mt-auto inline-flex items-center gap-2 pt-3 text-sm font-medium text-accent underline-offset-4 transition group-hover:underline'>
												{t.masseursCardMore}
												<ForwardIcon />
											</span>
										</div>
									</Link>
								</li>
							))}
						</ul>
					) : (
						<div className='overflow-x-auto overscroll-x-contain rounded-lg border border-surface-border [-webkit-overflow-scrolling:touch]'>
							{/* h-px stretch + min-w so ≤767 can swipe instead of crushing columns */}
							<table className='h-px w-full min-w-[45rem] table-fixed border-collapse text-left'>
								<colgroup>
									<col className='w-[145px]' />
									<col />
									<col className='w-[12rem]' />
									<col />
								</colgroup>
								<thead className='bg-accent-soft/60'>
									<tr>
										<th className='px-4 py-3 text-xs font-medium uppercase tracking-[0.08em] text-muted'>
											{t.masseursTablePhoto}
										</th>
										<th className='px-4 py-3 text-xs font-medium uppercase tracking-[0.08em] text-muted'>
											{t.profileName}
										</th>
										<th className='px-4 py-3 text-xs font-medium uppercase tracking-[0.08em] text-muted'>
											{t.masseursAvailabilityColumn}
										</th>
										<th className='px-4 py-3 text-xs font-medium uppercase tracking-[0.08em] text-muted'>
											{t.profileDescription}
										</th>
									</tr>
								</thead>
								<tbody>
									{localizedMasseurs.map(masseur => (
										<tr
											key={masseur.id}
											data-catalog-card={masseur.id}
											className='border-t border-surface-border transition hover:bg-accent-soft/30'
										>
											{/* Height follows the row (other cells); 145px floor = square, never landscape. */}
											<td className='relative h-full w-[145px] min-w-[145px] p-0'>
												<FavoriteButton
													className='absolute left-1 top-1 z-10'
													masseurName={masseur.name}
													favorite={favoriteActions.isFavorite(masseur.id, masseur.favorite)}
													pending={favoriteActions.pending[masseur.id]}
													onToggle={() =>
														favoriteActions.toggle(
															masseur.id,
															favoriteActions.isFavorite(masseur.id, masseur.favorite),
														)
													}
												/>
												<Link
													href={profileHref(masseur)}
													className='group relative block h-full min-h-[145px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]'
												>
													<CardPhoto
														name={masseur.name}
														image={masseur.image}
														variant='table'
														badges={[
															masseur.experienceLabel,
															masseur.acceptsChildrenLabel,
														].filter((label): label is string =>
															Boolean(label),
														)}
													/>
												</Link>
											</td>
											<td className='px-4 py-3 align-top font-display text-lg tracking-[-0.02em] text-foreground'>
												<Link
													href={profileHref(masseur)}
													className='hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]'
												>
													{masseur.name}
												</Link>
												<ReviewSummary
													summary={masseur.rating}
													starSizeClass='size-[calc(1.8rem-3px)]'
												/>
												<div className='mt-[5px]'>
													<ProfessionLabels labels={masseur.professionLabels} />
												</div>
												<div className='mt-[10px]'>
													<ServicePlaceLabels places={masseur.servicePlaces} />
												</div>
											</td>
											<td
												className={`px-4 py-3 align-top text-sm font-medium ${
													masseur.hasFreeTime
														? 'text-[color:var(--accent)]'
														: 'text-red-700 dark:text-red-400'
												}`}
											>
												<AvailabilityLabelLines
													label={masseur.availabilityLabel}
													hasFreeTime={masseur.hasFreeTime}
												/>
											</td>
											<td className='max-w-xl px-4 py-3 align-top text-sm leading-relaxed text-muted'>
												<Link
													href={profileHref(masseur)}
													className='group block hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]'
												>
													<span className='block'>
														{masseur.description || '—'}
													</span>
													<span className='mt-2 flex items-center gap-2 text-sm font-medium text-accent underline-offset-4 transition group-hover:underline'>
														{t.masseursCardMore}
														<ForwardIcon />
													</span>
												</Link>
											</td>
										</tr>
									))}
								</tbody>
							</table>
						</div>
					)}

					{showPagination ? (
						<nav
							className='mt-6 flex items-center justify-center gap-1.5'
							aria-label={t.masseursPaginationLabel}
						>
							<Button
								variant='secondary'
								disabled={loading || page <= 1}
								onClick={() => navigateCatalog(cityFilter, 1)}
								aria-label={t.masseursPaginationFirst}
								className='w-11 px-0 text-base!'
							>
								«
							</Button>
							<Button
								variant='secondary'
								disabled={loading || page <= 1}
								onClick={() =>
									navigateCatalog(cityFilter, Math.max(1, page - 1))
								}
								aria-label={t.masseursPaginationPrev}
								className='w-11 px-0 text-base!'
							>
								‹
							</Button>

							{pageNumbers.map(pageNumber => {
								const active = pageNumber === page;
								return (
									<Button
										key={pageNumber}
										variant={active ? 'primary' : 'secondary'}
										disabled={loading}
										aria-current={active ? 'page' : undefined}
										onClick={() => navigateCatalog(cityFilter, pageNumber)}
										className='min-w-11 px-3 tracking-[0.04em]'
									>
										{pageNumber}
									</Button>
								);
							})}

							<Button
								variant='secondary'
								disabled={loading || page >= totalPages}
								onClick={() =>
									navigateCatalog(cityFilter, Math.min(totalPages, page + 1))
								}
								aria-label={t.masseursPaginationNext}
								className='w-11 px-0 text-base!'
							>
								›
							</Button>
							<Button
								variant='secondary'
								disabled={loading || page >= totalPages}
								onClick={() => navigateCatalog(cityFilter, totalPages)}
								aria-label={t.masseursPaginationLast}
								className='w-11 px-0 text-base!'
							>
								»
							</Button>
						</nav>
					) : null}
				</SectionCard>

				<ClientProfileCard initialProfile={initialProfile} />

				<MyComplaintsSection portal='client' />

				<AccountAccessSection portal='client' />

				<DeleteAccountSection portal='client' />

				<BackNavLink href='/' className='mt-10'>
					{t.backHome}
				</BackNavLink>
			</div>
		</main>
	);
}

/**
 * Catalog availability lines (grid + table):
 * 1) "Nearest:" / "Найближче:"
 * 2) date/time
 * 3) "(Kyiv, UTC+02:00)" when present
 */
function AvailabilityLabelLines({
	label,
	hasFreeTime,
}: {
	label: string;
	hasFreeTime: boolean;
}) {
	if (!hasFreeTime) return label;
	const colon = label.indexOf(':');
	if (colon === -1) return label;
	const head = label.slice(0, colon + 1);
	const afterColon = label.slice(colon + 1).trimStart();
	const paren = afterColon.lastIndexOf('(');
	const when =
		paren === -1 ? afterColon : afterColon.slice(0, paren).trimEnd();
	const tz = paren === -1 ? '' : afterColon.slice(paren).trim();
	return (
		<>
			<span className='whitespace-nowrap'>{head}</span>
			{when ? (
				<>
					<br />
					{when}
				</>
			) : null}
			{tz ? (
				<>
					<br />
					{tz}
				</>
			) : null}
		</>
	);
}

/** Same stroke language as BackNavLink, mirrored for “forward”. */
function ForwardIcon() {
	return (
		<svg
			width='16'
			height='16'
			viewBox='0 0 24 24'
			fill='none'
			stroke='currentColor'
			strokeWidth='1.9'
			strokeLinecap='round'
			strokeLinejoin='round'
			aria-hidden
		>
			<path d='M9 6l6 6-6 6' />
			<path d='M4 12h11' />
		</svg>
	);
}

function CardPhoto({
	name,
	image,
	badges = [],
	variant = 'grid',
}: {
	name: string | null;
	image: string | null;
	badges?: string[];
	/**
	 * `table`: absolute fill of the (relative) cell link — avoids h-full=0 when
	 * the row is only as tall as min-height (percentage height does not resolve).
	 */
	variant?: 'grid' | 'table';
}) {
	const initials = initialsFromName(name);
	const isTable = variant === 'table';

	return (
		<div
			className={
				isTable
					? 'absolute inset-0 overflow-hidden bg-accent-soft'
					: 'relative aspect-square w-full shrink-0 overflow-hidden bg-accent-soft'
			}
		>
			{image ? (
				<Image
					src={image}
					alt={name || 'Masseur'}
					fill
					sizes={
						isTable
							? '145px'
							: '(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw'
					}
					className='object-cover transition duration-300 group-hover:scale-[1.02]'
					unoptimized={shouldSkipImageOptimization(image)}
				/>
			) : (
				<div
					className={`flex h-full w-full items-center justify-center font-display font-medium text-accent ${
						isTable ? 'text-2xl' : 'text-4xl'
					}`}
				>
					{initials}
				</div>
			)}
			{badges.length > 0 ? (
				isTable ? (
					<div className='absolute inset-x-0 bottom-[9px] z-[1] flex w-full flex-col'>
						{badges.map((badge, index) => (
							<span
								key={badge}
								className={`w-full border-t border-surface-border bg-background/90 px-2 py-1 text-center text-xs font-medium text-foreground backdrop-blur-sm ${
									index === badges.length - 1
										? 'border-b border-surface-border'
										: ''
								}`}
							>
								{badge}
							</span>
						))}
					</div>
				) : (
					<div className='absolute top-2.5 left-2.5 z-[1] flex max-w-[calc(100%-1.25rem)] flex-col items-start gap-1.5'>
						{badges.map(badge => (
							<span
								key={badge}
								className='rounded-md bg-background/90 px-2 py-1 text-xs font-medium text-foreground shadow-sm backdrop-blur-sm'
							>
								{badge}
							</span>
						))}
					</div>
				)
			) : null}
		</div>
	);
}
