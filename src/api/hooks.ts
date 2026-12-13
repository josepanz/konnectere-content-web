import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getContentClient } from './default-client';
import type {
  BroadcastInput,
  DraftPreviewRequest,
  Layout,
  LayoutInput,
  LayoutPatch,
  MessageQuery,
  PreviewRequest,
  TemplateInput,
  TemplateListQuery,
  TemplatePatch,
} from './types';

export const contentKey = (...parts: unknown[]) => ['knx', 'content', ...parts] as const;

export function useTemplates(query: TemplateListQuery = {}) {
  return useQuery({
    queryKey: contentKey('templates', 'list', query),
    queryFn: () => getContentClient().templates.list(query),
  });
}

export function useTemplate(id: string | undefined) {
  return useQuery({
    queryKey: contentKey('templates', 'detail', id),
    queryFn: () => getContentClient().templates.get(id ?? ''),
    enabled: id !== undefined,
  });
}

/** Todas las versiones de una clave (historial). */
export function useTemplateHistory(key: string | undefined) {
  return useQuery({
    queryKey: contentKey('templates', 'history', key),
    queryFn: () => getContentClient().templates.list({ key: key ?? '' }),
    enabled: key !== undefined && key !== '',
  });
}

export function useCreateTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: TemplateInput) => getContentClient().templates.create(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: contentKey('templates') }),
  });
}

export function useUpdateTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: TemplatePatch }) =>
      getContentClient().templates.update(id, patch),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: contentKey('templates') }),
  });
}

export function useDeleteTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => getContentClient().templates.remove(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: contentKey('templates') }),
  });
}

export function usePreviewTemplate() {
  return useMutation({
    mutationFn: ({ key, request }: { key: string; request: PreviewRequest }) =>
      getContentClient().templates.preview(key, request),
  });
}

/** Vista previa del borrador del editor (sin guardar): no persiste nada. */
export function usePreviewDraft() {
  return useMutation({
    mutationFn: (request: DraftPreviewRequest) =>
      getContentClient().templates.previewDraft(request),
  });
}

export function useLayouts() {
  return useQuery({
    queryKey: contentKey('layouts'),
    queryFn: () => getContentClient().layouts.list(),
  });
}

export function useSaveLayout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      input,
      version,
    }: {
      id?: string | undefined;
      input: LayoutInput;
      /** Versión del layout leído al abrir el editor (obligatoria al editar). */
      version?: number | undefined;
    }) => {
      if (id === undefined) {
        // Alta sobre una marca que ya tiene layout: el servidor lo reemplaza sólo si se envía su versión.
        const existing = queryClient
          .getQueryData<Layout[]>(contentKey('layouts'))
          ?.find((l) => l.brandId === input.brandId);
        return getContentClient().layouts.create(
          existing ? { ...input, version: existing.version } : input,
        );
      }
      if (version === undefined) throw new Error('Falta la versión del layout');
      const patch: LayoutPatch = {
        version,
        name: input.name,
        headerHtml: input.headerHtml,
        footerHtml: input.footerHtml,
        primaryColor: input.primaryColor,
        backgroundColor: input.backgroundColor,
        textColor: input.textColor,
      };
      return getContentClient().layouts.update(id, patch);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: contentKey('layouts') }),
  });
}

export function useDeleteLayout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => getContentClient().layouts.remove(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: contentKey('layouts') }),
  });
}

export function useLedger(query: MessageQuery) {
  return useQuery({
    queryKey: contentKey('messages', 'list', query),
    queryFn: () => getContentClient().messages.list(query),
    placeholderData: keepPreviousData,
  });
}

export function useMessageDetail(id: string | undefined) {
  return useQuery({
    queryKey: contentKey('messages', 'detail', id),
    queryFn: () => getContentClient().messages.get(id ?? ''),
    enabled: id !== undefined,
  });
}

/** Un broadcast crea un mensaje `inbox` en el ledger: invalida el listado. */
export function useBroadcast() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: BroadcastInput) => getContentClient().notifications.broadcast(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: contentKey('messages') }),
  });
}
