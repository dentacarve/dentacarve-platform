import { type ClassValue, clsx } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/**
 * tailwind-merge must know the token type scale (text-h-1, text-caption…) is a
 * font size; otherwise it treats `text-h-2` as a colour and drops it when a
 * colour class like `text-ink` follows.
 */
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: [
        'display',
        'h-1',
        'h-2',
        'h-3',
        'body-lg',
        'body',
        'small',
        'caption',
        'label',
        'chip',
      ],
      radius: ['card', 'card-lg', 'sheet', 'pill'],
      shadow: ['card', 'card-soft', 'raised', 'focus'],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
