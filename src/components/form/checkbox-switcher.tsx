import type { ButtonHTMLAttributes, Ref } from 'react';

type CheckboxSwitcherProps = {
	checked: boolean;
	onCheckedChange: (checked: boolean) => void;
	className?: string;
	ref?: Ref<HTMLButtonElement>;
} & Omit<
	ButtonHTMLAttributes<HTMLButtonElement>,
	'className' | 'children' | 'type' | 'role' | 'aria-checked' | 'onClick'
>;

/**
 * Shared on/off switch control (checkbox semantics via role="switch").
 */
export function CheckboxSwitcher({
	checked,
	onCheckedChange,
	className = '',
	disabled,
	ref,
	...rest
}: CheckboxSwitcherProps) {
	return (
		<button
			ref={ref}
			type='button'
			role='switch'
			aria-checked={checked}
			disabled={disabled}
			onClick={() => onCheckedChange(!checked)}
			className={[
				'relative h-7 w-12 shrink-0 rounded-full border transition disabled:cursor-not-allowed disabled:opacity-60',
				checked ? 'border-accent bg-accent' : 'border-accent/30 bg-accent-soft',
				className,
			]
				.filter(Boolean)
				.join(' ')}
			{...rest}
		>
			<span
				aria-hidden='true'
				className={[
					'absolute top-1/2 h-5 w-5 -translate-y-1/2 rounded-full bg-white shadow-[0_1px_3px_rgba(88,82,112,0.28)] transition-all',
					checked ? 'left-6' : 'left-0.5',
				].join(' ')}
			/>
		</button>
	);
}
