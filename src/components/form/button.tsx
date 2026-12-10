import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';

export type ButtonSize = 'xs' | 'sm' | 'md' | 'lg';
export type ButtonVariant =
	| 'primary'
	| 'secondary'
	| 'ghost'
	| 'danger'
	| 'dangerSolid';

type ButtonProps = {
	children: ReactNode;
	size?: ButtonSize;
	variant?: ButtonVariant;
	/** Stretch to parent width (auth / form submit rows). */
	fullWidth?: boolean;
	className?: string;
	ref?: Ref<HTMLButtonElement>;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'children'>;

const SIZE_CLASS: Record<ButtonSize, string> = {
	/** 28px — compact icon / chip actions */
	xs: 'h-[var(--control-height-xs)] min-w-[var(--control-height-xs)] px-2 text-xs font-medium',
	/** 40px — removable labels / compact chrome (#326) */
	sm: 'h-[var(--control-height-sm)] min-h-[var(--control-height-sm)] px-3 text-sm font-medium',
	/** 44px — default product chrome */
	md: 'h-[var(--control-height)] px-4 text-sm font-medium',
	/** 48px — auth / legacy tall form submit */
	lg: 'h-[var(--control-height-lg)] px-4 text-sm font-semibold tracking-[0.02em]',
};

const VARIANT_CLASS: Record<ButtonVariant, string> = {
	primary: 'bg-accent text-accent-foreground hover:opacity-90',
	secondary:
		'border border-surface-border bg-background text-foreground hover:border-accent hover:text-accent',
	ghost: 'text-muted hover:text-foreground',
	danger:
		'border border-red-600/50 text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40',
	dangerSolid: 'bg-red-600 text-white hover:bg-red-700',
};

/**
 * Shared form / chrome button (#314).
 * Default size is 44px (`md`). Use `sm` (40px) for compact labels, `lg` (48px) for tall auth submits, `xs` (28px) for compact icon actions.
 */
export function Button({
	children,
	size = 'md',
	variant = 'primary',
	fullWidth = false,
	type = 'button',
	disabled,
	className = '',
	ref,
	...rest
}: ButtonProps) {
	return (
		<button
			ref={ref}
			type={type}
			disabled={disabled}
			className={[
				'box-border inline-flex shrink-0 items-center justify-center rounded-[var(--radius-control)] transition disabled:cursor-not-allowed disabled:opacity-60',
				SIZE_CLASS[size],
				VARIANT_CLASS[variant],
				fullWidth ? 'w-full' : '',
				className,
			]
				.filter(Boolean)
				.join(' ')}
			{...rest}
		>
			{children}
		</button>
	);
}
