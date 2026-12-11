import type { InputHTMLAttributes, Ref } from 'react';

export type InputSize = 'xs' | 'md' | 'lg';

type InputProps = {
	size?: InputSize;
	/** Stretch to parent width (most form rows). */
	fullWidth?: boolean;
	className?: string;
	ref?: Ref<HTMLInputElement>;
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'className' | 'size'>;

const SIZE_CLASS: Record<InputSize, string> = {
	/** 28px — compact filters */
	xs: 'h-[var(--control-height-xs)] px-2 text-xs font-medium',
	/** 44px — default product chrome (matches Button / Select `md`) */
	md: 'h-[var(--control-height)] px-4 text-sm font-medium',
	/** 48px — tall auth / city row alignment (matches Button / Select `lg`) */
	lg: 'h-[var(--control-height-lg)] px-4 text-sm font-medium',
};

/**
 * Shared text-like input (#314). Plain `<input>` only — not `Textarea` / PhoneInput.
 * Default size is 44px (`md`), same height tokens as `Button` and `Select`.
 * For square auth rows that must match phone fields, pass `className="rounded-none"`.
 */
export function Input({
	size = 'md',
	fullWidth = false,
	type = 'text',
	disabled,
	className = '',
	ref,
	...rest
}: InputProps) {
	return (
		<input
			ref={ref}
			type={type}
			disabled={disabled}
			className={[
				'box-border rounded-[var(--radius-control)] border border-surface-border bg-background text-foreground outline-none transition focus:border-accent focus:ring-2 focus:ring-[var(--ring)] disabled:cursor-not-allowed disabled:opacity-60',
				SIZE_CLASS[size],
				fullWidth ? 'w-full' : '',
				className,
			]
				.filter(Boolean)
				.join(' ')}
			{...rest}
		/>
	);
}
