import { useQuery } from '@tanstack/react-query';
import { adminApi } from '../../session';

export const INTEGRATIONS_KEY = ['admin', 'integrations'];
export const OVERVIEW_KEY = [...INTEGRATIONS_KEY, 'overview'];

export const useIntegrations = () =>
  useQuery({ queryKey: OVERVIEW_KEY, queryFn: () => adminApi().admin.integrations() });
