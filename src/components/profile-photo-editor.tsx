'use client';

import Image from 'next/image';
import { Button } from '@/components/form/button';
import { GalleryCropModal } from '@/components/gallery-crop-modal';
import type { Dictionary } from '@/lib/i18n';
import { shouldSkipImageOptimization } from '@/lib/upload-url';

export type ProfilePhotoEditorProps = {
	t: Dictionary;
	image: string | null;
	displayName: string;
	initials: string;
	pending: boolean;
	modalOpen: boolean;
	onModalOpenChange: (open: boolean) => void;
	onSave: (payload: {
		blob: Blob;
		width: number;
		height: number;
	}) => Promise<boolean>;
	onDelete: () => void;
};

/**
 * Shared profile portrait control (client + masseur): square preview,
 * add/change/delete actions, and 1:1 crop modal.
 * Below `sm` fills the section width; from `sm` caps at 220px for the
 * photo|fields grid track.
 */
export function ProfilePhotoEditor({
	t,
	image,
	displayName,
	initials,
	pending,
	modalOpen,
	onModalOpenChange,
	onSave,
	onDelete,
}: ProfilePhotoEditorProps) {
	return (
		<div className='flex w-full flex-col gap-4 sm:max-w-[220px]'>
			<button
				type='button'
				disabled={pending}
				onClick={() => onModalOpenChange(true)}
				// Without a photo the visible initials must be part of the name (WCAG 2.5.3).
				aria-label={
					image ? t.profilePhotoChange : `${initials}, ${t.profilePhotoAdd}`
				}
				className='group relative aspect-square w-full overflow-hidden rounded-xl border border-surface-border bg-accent-soft outline-none transition hover:border-accent focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:opacity-60'
			>
				{image ? (
					<Image
						src={image}
						alt={displayName}
						fill
						sizes='(min-width: 640px) 220px, 100vw'
						className='object-cover'
						unoptimized={shouldSkipImageOptimization(image)}
					/>
				) : (
					<div className='flex h-full w-full items-center justify-center text-3xl font-medium text-accent'>
						{initials}
					</div>
				)}
				<span className='pointer-events-none absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition group-hover:bg-black/40 group-hover:opacity-100 group-focus-visible:bg-black/40 group-focus-visible:opacity-100'>
					<span className='flex h-11 w-11 items-center justify-center rounded-lg border border-white bg-accent/55 text-accent-foreground'>
						<CameraIcon />
					</span>
				</span>
			</button>

			<div className='flex w-full flex-col gap-2'>
				<Button
					fullWidth
					disabled={pending}
					onClick={() => onModalOpenChange(true)}
				>
					{image ? t.profilePhotoChange : t.profilePhotoAdd}
				</Button>
				{image ? (
					<Button
						variant='secondary'
						fullWidth
						disabled={pending}
						onClick={onDelete}
					>
						{t.profilePhotoDelete}
					</Button>
				) : null}
			</div>

			<GalleryCropModal
				open={modalOpen}
				pending={pending}
				remainingSlots={1}
				multiple={false}
				initialAspect='1:1'
				lockAspect
				title={t.profileCropTitle}
				selectHint={t.gallerySelectPhoto}
				addButtonLabel={image ? t.profilePhotoChange : t.profilePhotoAdd}
				onClose={() => onModalOpenChange(false)}
				onSave={onSave}
			/>
		</div>
	);
}

function CameraIcon() {
	return (
		<svg width='22' height='22' viewBox='0 0 24 24' fill='none' aria-hidden>
			<path
				d='M4 8.5A2.5 2.5 0 0 1 6.5 6h1.2l1.1-1.6A1.5 1.5 0 0 1 10 3.8h4a1.5 1.5 0 0 1 1.2.6L16.3 6h1.2A2.5 2.5 0 0 1 20 8.5v9A2.5 2.5 0 0 1 17.5 20h-11A2.5 2.5 0 0 1 4 17.5v-9Z'
				stroke='currentColor'
				strokeWidth='1.8'
				strokeLinejoin='round'
			/>
			<circle
				cx='12'
				cy='13'
				r='3.2'
				stroke='currentColor'
				strokeWidth='1.8'
			/>
		</svg>
	);
}
