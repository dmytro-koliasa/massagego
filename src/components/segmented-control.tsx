"use client";

export type SegmentedControlTone = "default" | "onDark";
export type SegmentedControlSize = "default" | "compact";

type Option<T extends string> = {
	value: T;
	label: string;
};

/**
 * Shared two-or-more option switch (header language, catalog grid/table, etc.).
 * Default size matches LanguageSwitcher chrome including border.
 */
export function SegmentedControl<T extends string>({
	value,
	options,
	onChange,
	ariaLabel,
	tone = "default",
	size = "default",
}: {
	value: T;
	options: ReadonlyArray<Option<T>>;
	onChange: (value: T) => void;
	ariaLabel: string;
	tone?: SegmentedControlTone;
	size?: SegmentedControlSize;
}) {
	const onDark = tone === "onDark";
	const compact = size === "compact";

	return (
		<div
			role='group'
			aria-label={ariaLabel}
			className={
				compact
					? onDark
						? "inline-flex items-center rounded border border-white/20 bg-white/10 p-0.5"
						: "inline-flex items-center rounded border border-surface-border bg-accent-soft p-0.5"
					: onDark
						? "inline-flex h-11 items-stretch rounded-lg border border-white/20 bg-white/10 p-0.5 text-white"
						: "inline-flex h-11 items-stretch rounded-lg border border-surface-border bg-accent-soft p-0.5 text-foreground"
			}
		>
			{options.map(option => {
				const active = value === option.value;
				return (
					<button
						key={option.value}
						type='button'
						aria-pressed={active}
						onClick={() => onChange(option.value)}
						className={
							compact
								? `rounded-sm px-2.5 py-1 text-[11px] font-medium tracking-[0.06em] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] ${
										active
											? onDark
												? "bg-white text-[#141413]"
												: "bg-background text-foreground shadow-sm"
											: onDark
												? "text-white/70 hover:text-white"
												: "text-muted hover:text-foreground"
									}`
								: `rounded-md px-2.5 text-sm font-medium tracking-[0.04em] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] sm:px-3.5 ${
										active
											? onDark
												? "bg-white text-[#141413]"
												: "bg-surface text-foreground shadow-sm"
											: onDark
												? "text-white/70 hover:text-white"
												: "text-foreground/75 hover:text-foreground"
									}`
						}
					>
						{option.label}
					</button>
				);
			})}
		</div>
	);
}
