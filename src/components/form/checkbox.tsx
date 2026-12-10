import type { InputHTMLAttributes, Ref } from 'react';

type CheckboxProps = {
	className?: string;
	ref?: Ref<HTMLInputElement>;
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'className' | 'type' | 'size'>;

/**
 * Shared checkbox control (#314 family). Plain `<input type="checkbox">` with accent.
 */
export function Checkbox({
	className = '',
	disabled,
	ref,
	...rest
}: CheckboxProps) {
	return (
		<input
			ref={ref}
			type='checkbox'
			disabled={disabled}
			className={[
				'h-4 w-4 shrink-0 accent-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-60',
				className,
			]
				.filter(Boolean)
				.join(' ')}
			{...rest}
		/>
	);
}
