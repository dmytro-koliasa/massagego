'use client';

import { SectionCard } from '@/components/section-card';
import { SectionTitle } from '@/components/section-title';
import { SocialLinksEditor } from '@/components/social-links-editor';
import type { Dictionary } from '@/lib/i18n';
import type { SocialLink } from '@/lib/social-links';

export type ProfileSocialSectionProps = {
	t: Dictionary;
	socialLinks: SocialLink[];
	onSocialLinksChange: (value: SocialLink[]) => void;
	disabled?: boolean;
};

export function ProfileSocialSection({
	t,
	socialLinks,
	onSocialLinksChange,
	disabled = false,
}: ProfileSocialSectionProps) {
	return (
		<SectionCard className='mt-10' aria-labelledby='profile-social-title'>
			<div className='mb-6 text-left'>
				<SectionTitle id='profile-social-title'>
					{t.socialLinksTitle}
				</SectionTitle>
			</div>
			<SocialLinksEditor
				value={socialLinks}
				onChange={onSocialLinksChange}
				disabled={disabled}
				showHeading={false}
			/>
		</SectionCard>
	);
}
