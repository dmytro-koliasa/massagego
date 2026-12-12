/** Copy glyph — two overlapping rounded squares (#310). */
export function ClipboardIcon({
	className = "h-[1.7rem] w-[1.7rem]",
}: { className?: string }) {
	return (
		<svg
			viewBox="0 0 24 24"
			className={className}
			fill="none"
			stroke="currentColor"
			strokeWidth="1"
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
		>
			{/* Back sheet (top-right) */}
			<rect x="8.5" y="3.5" width="12" height="12" rx="2.5" />
			{/* Front sheet — opaque so it covers the back sheet like the reference */}
			<rect
				x="3.5"
				y="8.5"
				width="12"
				height="12"
				rx="2.5"
				fill="var(--background)"
			/>
		</svg>
	);
}
