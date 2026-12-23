/**
 * STYLE EXAMPLE for help writers (not exported to the site). Copy its tone:
 * plain words, one action per step, exact on-screen labels in quotes.
 */
import type { HelpArticle } from '../types';

export const example: HelpArticle = {
  id: 'dentist-sign-in-web',
  audience: 'dentist',
  platform: 'web',
  section: 'getting-started',
  title: 'Sign in on the website',
  summary:
    'DentaCarve has no passwords. You sign in with a one-time code sent to your mobile number or email.',
  needs: ['The mobile number or email your clinic uses with DentaCarve.'],
  steps: [
    {
      id: 'open',
      say: 'Go to dentacarve.com and click “Sign in”.',
    },
    {
      id: 'method',
      say: 'Choose “Phone” or “Email”.',
      more: 'Use whichever you gave when you joined. Both lead to the same account.',
    },
    {
      id: 'identifier',
      say: 'Type your mobile number or email, then click “Send code”.',
      more: 'For a mobile number, first check the country code on the left (for example +91 for India).',
    },
    {
      id: 'code',
      say: 'Type the 6-digit code we sent you.',
      more: 'The code arrives by SMS or email within a minute. No code? Wait for the timer, then click “Resend code”.',
    },
    {
      id: 'verify',
      say: 'The code is checked as soon as you type the last digit, and your dashboard opens.',
      more: 'If it does not open by itself, click “Verify and sign in”.',
    },
  ],
  tips: [
    'The first time you sign in, we ask a few questions to set up your practice. It takes under a minute.',
    'Typed the wrong number? Click “Use a different number” and start again.',
    'Too many wrong codes lock sign-in for a few minutes. Wait, then try again.',
  ],
  video: true,
};
