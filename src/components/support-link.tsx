'use client';

import { useLanguage } from '@/components/language-provider';
import { SUPPORT_EMAIL } from '@/lib/support';

export function SupportLink() {
	const { t } = useLanguage();
	return (
		<p className='text-sm text-muted'>
			{t.accountLostAccess}{' '}
			<a href={`mailto:${SUPPORT_EMAIL}`} className='text-accent underline underline-offset-2'>
				{t.accountContactSupport}
			</a>
		</p>
	);
}
