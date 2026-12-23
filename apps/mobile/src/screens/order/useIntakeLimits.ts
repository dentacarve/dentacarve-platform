/**
 * New-case upload limits from the admin setting files.intake
 * (GET /v1/files/intake-limits). Offline and the first
 * render use the shared defaults; the server enforces the live values anyway.
 */
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { DEFAULT_INTAKE_LIMITS, intakeSlots, type InputSlot, type IntakeLimits } from '@dd/shared';
import { api } from '../../lib/api';

export function useIntakeLimits(): { limits: IntakeLimits; scan: InputSlot; slots: InputSlot[] } {
  const q = useQuery({
    queryKey: ['files', 'intake-limits'],
    queryFn: () => api().files.intakeLimits(),
    staleTime: 5 * 60_000,
    retry: 1,
  });
  const limits = q.data || DEFAULT_INTAKE_LIMITS;
  return useMemo(() => {
    const { scan, other } = intakeSlots(limits);
    return { limits, scan, slots: [scan, other] };
  }, [limits]);
}
