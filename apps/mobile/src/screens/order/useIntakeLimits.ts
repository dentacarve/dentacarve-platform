/**
 * New-case upload limits from the admin setting files.intake
 * (GET /v1/files/intake-limits). Demo (mock) mode, offline and the first
 * render use the shared defaults; the server enforces the live values anyway.
 */
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { DEFAULT_INTAKE_LIMITS, intakeSlots, type InputSlot, type IntakeLimits } from '@dd/shared';
import { api } from '../../lib/api';
import { devSettings } from '../../lib/devSettings';

export function useIntakeLimits(): { limits: IntakeLimits; scan: InputSlot; slots: InputSlot[] } {
  const mock = devSettings.isMock();
  const q = useQuery({
    queryKey: ['files', 'intake-limits'],
    queryFn: () => api().files.intakeLimits(),
    enabled: !mock,
    staleTime: 5 * 60_000,
    retry: 1,
  });
  const limits = (!mock && q.data) || DEFAULT_INTAKE_LIMITS;
  return useMemo(() => {
    const { scan, other } = intakeSlots(limits);
    return { limits, scan, slots: [scan, other] };
  }, [limits]);
}
