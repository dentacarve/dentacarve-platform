'use client';
import { useT } from '@/lib/i18n/client';
import { account as enAccount } from '@/lib/i18n/messages/en/account';
import type { Messages } from '@/lib/i18n/messages/types';

/**
 * The `account` dictionary for customer components that also render outside
 * the customer portal (login's phone input, the public /delete-account page):
 * there no provider supplies the namespace, so they fall back to English.
 */
export function useAccountT(): Messages['account'] {
  try {
    return useT('account');
  } catch {
    return enAccount;
  }
}
