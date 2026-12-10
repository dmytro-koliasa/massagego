import type { ReactNode } from 'react';

type SectionTitleProps = {
	children: ReactNode;
	/** Default `h2` for card sections; use `h3` when nested under another section heading. */
	as?: 'h2' | 'h3';
	id?: string;
	className?: string;
};

/**
 * Shared title for portal / public card sections
 * (General information, Available masseurs, Massage types, Reviews, …).
 * Typography tokens: `--section-title-*` in `globals.css`.
 */
export function SectionTitle({
	children,
	as = 'h2',
	id,
	className = '',
}: SectionTitleProps) {
	const Tag = as;
	return (
		<Tag
			id={id}
			className={['section-title', className].filter(Boolean).join(' ')}
		>
			{children}
		</Tag>
	);
}
