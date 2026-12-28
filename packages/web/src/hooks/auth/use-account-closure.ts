import type { AccountClosureInput } from '@luma/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { authApi } from '@/api/auth';
import { QueryKeys } from '@/lib/query-keys';
import { homePathFor } from '@/lib/roles';
import { toast } from '@/lib/toast';
import { useAuth } from '@/providers/auth-provider';

/** Qué pasa si se da de baja. Se pide sólo al abrir el diálogo. */
export function useClosurePreview(open: boolean) {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: [QueryKeys.accountClosure],
    queryFn: () => authApi.closurePreview(),
    enabled: isAuthenticated && open,
    staleTime: 0,
  });
}

/** Se queda con el descuento. Falla sin formulario detrás → toast (lo da el diálogo). */
export function useAcceptRetention() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => authApi.acceptRetention(),
    onSuccess: (data) => {
      toast.success(t('account.closure.retentionAccepted', { percent: data.percentOff, months: data.months }));
      void queryClient.invalidateQueries({ queryKey: [QueryKeys.accountClosure] });
      void queryClient.invalidateQueries({ queryKey: [QueryKeys.subscription] });
    },
  });
}

/** Da de baja y cierra la sesión. Sin `onError`: lo muestra el banner del formulario. */
export function useCloseAccount() {
  const { t } = useTranslation();
  const { logout } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: AccountClosureInput) => authApi.closeAccount(payload),
    onSuccess: () => {
      queryClient.clear();
      logout();
      toast.success(t('account.closure.closed'));
    },
  });
}

/** Desde el login, con el token del error `ACCOUNT_DEACTIVATED`. */
export function useReactivateAccount() {
  const { t } = useTranslation();
  const { login } = useAuth();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: (token: string) => authApi.reactivate(token),
    onSuccess: (data) => {
      login(data.accessToken, data.user);
      toast.success(t('account.reactivate.done'));
      navigate(homePathFor(data.user.role));
    },
  });
}
