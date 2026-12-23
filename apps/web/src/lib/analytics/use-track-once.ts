'use client';
import type { AnalyticsEventName, AnalyticsEventProps } from '@dd/shared';
import { useEffect, useRef } from 'react';
import { track } from './tracker';

/**
 * Fire `name` once per distinct `key` while mounted (strict-mode safe).
 * Pass a null key to wait (data still loading).
 */
export function useTrackOnce<N extends AnalyticsEventName>(
  name: N,
  key: string | null | undefined,
  props: () => AnalyticsEventProps<N>,
): void {
  const fired = useRef<string | null>(null);
  const propsRef = useRef(props);
  useEffect(() => {
    propsRef.current = props;
  });
  useEffect(() => {
    if (!key || fired.current === key) return;
    fired.current = key;
    track(name, propsRef.current());
  }, [name, key]);
}
