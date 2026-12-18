import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { contentKey } from './hooks';
import { getContentClient } from './default-client';
import type { EmissionQuery, RuleInput, RuleListQuery, RulePreviewRequest } from './rules-types';

const RULES = 'rules';
const EMISSIONS = 'emissions';
const DIRECTORY = 'directory';

export function useRuleList(query: RuleListQuery) {
  return useQuery({
    queryKey: contentKey(RULES, 'list', query),
    queryFn: () => getContentClient().rules.list(query),
  });
}

export function useRule(id: string | undefined) {
  return useQuery({
    queryKey: contentKey(RULES, 'detail', id),
    queryFn: () => getContentClient().rules.get(id ?? ''),
    enabled: id !== undefined,
  });
}

function useRuleMutation<V, R>(fn: (variables: V) => Promise<R>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    // También refresca el catálogo de eventos: trae el conteo de reglas activas.
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: contentKey(RULES) }),
        queryClient.invalidateQueries({ queryKey: contentKey('events') }),
      ]);
    },
  });
}

export const useCreateRule = () =>
  useRuleMutation((input: RuleInput) => getContentClient().rules.create(input));

export const useUpdateRule = () =>
  useRuleMutation(
    ({ id, patch, version }: { id: string; patch: Partial<RuleInput>; version?: number }) =>
      getContentClient().rules.update(id, patch, version),
  );

export const useDeleteRule = () =>
  useRuleMutation((id: string) => getContentClient().rules.remove(id));

export const useDuplicateRule = () =>
  useRuleMutation((id: string) => getContentClient().rules.duplicate(id));

export const useToggleRule = () =>
  useRuleMutation(({ id, active }: { id: string; active: boolean }) =>
    getContentClient().rules.toggle(id, active),
  );

export const usePreviewRule = () =>
  useMutation({
    mutationFn: (request: RulePreviewRequest) => getContentClient().rules.preview(request),
  });

export const useTestRule = () =>
  useMutation({
    mutationFn: ({ id, context }: { id: string; context: Record<string, unknown> }) =>
      getContentClient().rules.test(id, context),
  });

export function useEmissionList(query: EmissionQuery) {
  return useQuery({
    queryKey: contentKey(EMISSIONS, 'list', query),
    queryFn: () => getContentClient().emissions.list(query),
    placeholderData: keepPreviousData,
  });
}

export function useEmission(id: string | undefined) {
  return useQuery({
    queryKey: contentKey(EMISSIONS, 'detail', id),
    queryFn: () => getContentClient().emissions.get(id ?? ''),
    enabled: id !== undefined,
  });
}

/** Búsqueda de usuarios conocidos; sin texto no consulta. */
export function useKnownUsers(q: string) {
  return useQuery({
    queryKey: contentKey(DIRECTORY, 'users', q),
    queryFn: () => getContentClient().directory.knownUsers(q),
    enabled: q.trim().length >= 2,
    placeholderData: keepPreviousData,
  });
}

export function useKnownPermissions() {
  return useQuery({
    queryKey: contentKey(DIRECTORY, 'permissions'),
    queryFn: () => getContentClient().directory.knownPermissions(),
    staleTime: 5 * 60_000,
  });
}
