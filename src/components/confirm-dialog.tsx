'use client';

import { Button } from '@/components/form/button';
import { ModalDialog } from '@/components/modal-dialog';

type ConfirmDialogProps = {
	open: boolean;
	title: string;
	message: string;
	confirmLabel: string;
	cancelLabel: string;
	pending?: boolean;
	danger?: boolean;
	onConfirm: () => void;
	onCancel: () => void;
};

export function ConfirmDialog({
	open,
	title,
	message,
	confirmLabel,
	cancelLabel,
	pending = false,
	danger = false,
	onConfirm,
	onCancel,
}: ConfirmDialogProps) {
	return (
		<ModalDialog
			open={open}
			onClose={onCancel}
			closeDisabled={pending}
			labelledBy='confirm-dialog-title'
			overlayClassName='fixed inset-0 z-[80] flex items-center justify-center bg-black/45 p-4'
			panelClassName='w-full max-w-md rounded-2xl border border-surface-border bg-surface p-5 shadow-lg'
		>
			<h2
				id='confirm-dialog-title'
				className='text-lg font-semibold text-foreground'
			>
				{title}
			</h2>
			<p className='mt-2 text-sm leading-relaxed text-muted'>{message}</p>
			<div className='mt-5 flex flex-wrap justify-end gap-2'>
				<Button variant='secondary' disabled={pending} onClick={onCancel}>
					{cancelLabel}
				</Button>
				<Button
					variant={danger ? 'dangerSolid' : 'primary'}
					disabled={pending}
					onClick={onConfirm}
				>
					{pending ? '…' : confirmLabel}
				</Button>
			</div>
		</ModalDialog>
	);
}
