import { useMemo } from 'react';
import { useCaseTypes } from './queries';

/** code → short display name ("Implant crown (stock…)" → "Implant crown"). */
export function useCaseTypeNames(): (code: string) => string {
  const { data } = useCaseTypes();
  return useMemo(() => {
    const map = new Map((data ?? []).map((t) => [t.code, t.name.split(' (')[0] ?? t.name]));
    return (code: string) =>
      map.get(code) ?? code.charAt(0) + code.slice(1).toLowerCase().replace(/_/g, ' ');
  }, [data]);
}
