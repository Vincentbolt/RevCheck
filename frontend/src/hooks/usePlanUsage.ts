import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';
import { useAuth } from '../stores/auth';

interface PlanUsage {
  plan: string;
  features: string[];
  ordersUsed: number;
  ordersIncluded: number;
  period: string;
  trialEndsAt?: string;
  trialDaysLeft?: number;
}

export function usePlanUsage() {
  const id = useAuth().user?.organizationId;
  return useQuery({
    queryKey: ['subscription', 'usage', id],
    queryFn: () => api.get<PlanUsage>('/subscription/usage'),
    enabled: Boolean(id),
    staleTime: 30000,
    refetchOnWindowFocus: true,
  }).data?.data;
}

export const moduleFeature: Record<string, string> = {
  '/copilot': 'COPILOT', '/invoices': 'RECOVERY', '/recovery': 'RECOVERY',
  '/change-requests': 'CHANGE_MANAGEMENT', '/approvals': 'APPROVALS',
};
