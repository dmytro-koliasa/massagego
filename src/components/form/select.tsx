import type { ReactNode, Ref, SelectHTMLAttributes } from 'react';

export type SelectSize = 'xs' | 'md' | 'lg';

type SelectProps = {
	children: ReactNode;
	size?: SelectSize;
	/** Stretch to parent width (most form rows). */
	fullWidth?: boolean;
	className?: string;
	ref?: Ref<HTMLSelectElement>;
} & Omit<SelectHTMLAttributes<HTMLSelectElement>, 'className' | 'children' | 'size'>;

const SIZE_CLASS: Record<SelectSize, string> = {
	/** 28px — compact filters */
	xs: 'h-[var(--control-height-xs)] px-2 pe-8 text-xs font-medium tracking-[0.04em]',
	/** 44px — default product chrome (matches Button `md`) */
	md: 'h-[var(--control-height)] text-sm font-medium tracking-[0.04em]',
	/** 48px — tall auth / field row alignment (matches Button `lg`) */
	lg: 'h-[var(--control-height-lg)] text-sm font-medium tracking-[0.04em]',
};

/**
 * Shared native select (#314).
 * Chrome (chevron, border, focus ring) comes from `globals.css` `select:not(.PhoneInputCountrySelect)`.
 * Default size is 44px (`md`), same height tokens as `Button`.
 */
export function Select({
	children,
	size = 'md',
	fullWidth = false,
	disabled,
	className = '',
	ref,
	...rest
}: SelectProps) {
	return (
		<select
			ref={ref}
			disabled={disabled}
			className={[
				'box-border text-foreground',
				SIZE_CLASS[size],
				fullWidth ? 'w-full' : '',
				className,
			]
				.filter(Boolean)
				.join(' ')}
			{...rest}
		>
			{children}
		</select>
	);
}
