import { useState } from 'react';
import { Pills } from '../kit';
import { Accounts } from './social/Accounts';
import type { SocialFrame } from './social/api';
import { Comments } from './social/Comments';
import { Composer } from './social/Composer';
import { EMPTY_DRAFT, type SocialDraft } from './social/draft';
import { Posts } from './social/Posts';

const TABS = [
  { value: 'accounts', label: 'Accounts' },
  { value: 'new', label: 'New post' },
  { value: 'posts', label: 'Posts' },
  { value: 'comments', label: 'Comments' },
] as const;
type Tab = (typeof TABS)[number]['value'];

export function SocialScreen() {
  const [tab, setTab] = useState<Tab>('accounts');
  // Kept here so a half-written post survives a look at another tab.
  const [draft, setDraft] = useState<SocialDraft>(EMPTY_DRAFT);
  const frame: SocialFrame = {
    title: 'Social media',
    below: <Pills options={TABS} value={tab} onChange={setTab} />,
  };

  if (tab === 'new')
    return (
      <Composer
        {...frame}
        draft={draft}
        onChange={(p) => setDraft((d) => ({ ...d, ...p }))}
        onSent={() => {
          setDraft(EMPTY_DRAFT);
          setTab('posts');
        }}
      />
    );
  if (tab === 'posts') return <Posts {...frame} />;
  if (tab === 'comments') return <Comments {...frame} />;
  return <Accounts {...frame} />;
}
