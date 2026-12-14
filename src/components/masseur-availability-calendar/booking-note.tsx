import { useEffect, useId, useRef, useState } from 'react';
import type { Dictionary } from '@/lib/i18n';

export function BookingNote({ text, t }: { text: string; t: Dictionary }) {
	const id = useId();
	const content = useRef<HTMLParagraphElement>(null);
	const [expanded, setExpanded] = useState(false);
	const [long, setLong] = useState(false);

	useEffect(() => {
		const element = content.current;
		if (!element) return;
		const observer = new ResizeObserver(() => {
			const lineHeight = parseFloat(getComputedStyle(element).lineHeight);
			setLong(element.scrollHeight > 2 * lineHeight + 1);
		});
		observer.observe(element);
		return () => observer.disconnect();
	}, [text]);

	return (
		<div className='mt-3 text-left text-sm text-foreground'>
			<p className='font-medium'>{t.bookingNote}</p>
			<p ref={content} id={id} className={`whitespace-pre-wrap leading-5 [overflow-wrap:anywhere] ${expanded ? '' : 'line-clamp-2'}`}>
				{text}
			</p>
			{long ? (
				<button
					type='button'
					aria-controls={id}
					aria-expanded={expanded}
					className='min-h-8 font-medium text-accent underline underline-offset-2'
					onClick={() => setExpanded(value => !value)}
				>
					{expanded ? t.bookingNoteLess : t.bookingNoteMore}
				</button>
			) : null}
		</div>
	);
}
