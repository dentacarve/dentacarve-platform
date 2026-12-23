'use client';
/**
 * New-case upload limits from the admin setting files.intake
 * (GET /v1/files/intake-limits). Until it loads, or if the API can't be
 * reached, the shared defaults apply; the server enforces the live values anyway.
 */
import { DEFAULT_INTAKE_LIMITS, intakeSlots, type IntakeLimits, type InputSlot } from '@dd/shared';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { api } from '@/lib/api/client';

export function useIntakeLimits(): { limits: IntakeLimits; slots: InputSlot[] } {
  const q = useQuery({
    queryKey: ['files', 'intake-limits'],
    queryFn: () => api.files.intakeLimits(),
    staleTime: 5 * 60_000,
    retry: 1,
  });
  const limits = q.data ?? DEFAULT_INTAKE_LIMITS;
  const slots = useMemo(() => {
    const { scan, other } = intakeSlots(limits);
    return [scan, other];
  }, [limits]);
  return { limits, slots };
}
