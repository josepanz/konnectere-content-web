import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { contentKey } from './hooks';
import { getContentClient } from './default-client';
import type {
  AnnouncementInput,
  AnnouncementPatch,
  BroadcastInput,
  BroadcastListQuery,
  BroadcastPatch,
  EventInput,
  EventPatch,
  Target,
  TargetType,
} from './messaging-types';

const BROADCASTS = 'broadcasts';
const ANNOUNCEMENTS = 'announcements';
const EVENTS = 'events';

export function useBroadcastList(query: BroadcastListQuery) {
  return useQuery({
    queryKey: contentKey(BROADCASTS, 'list', query),
    queryFn: () => getContentClient().broadcasts.list(query),
    placeholderData: keepPreviousData,
  });
}

export function useBroadcastDetail(id: string | undefined) {
  return useQuery({
    queryKey: contentKey(BROADCASTS, 'detail', id),
    queryFn: () => getContentClient().broadcasts.get(id ?? ''),
    enabled: id !== undefined,
  });
}

function useInvalidating<V, R>(root: string, fn: (variables: V) => Promise<R>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: contentKey(root) }),
  });
}

export const useCreateBroadcast = () =>
  useInvalidating(BROADCASTS, (input: BroadcastInput) =>
    getContentClient().broadcasts.create(input),
  );

export const useUpdateBroadcast = () =>
  useInvalidating(BROADCASTS, ({ id, patch }: { id: string; patch: BroadcastPatch }) =>
    getContentClient().broadcasts.update(id, patch),
  );

export const useToggleBroadcast = () =>
  useInvalidating(
    BROADCASTS,
    ({ id, version, active }: { id: string; version: number; active: boolean }) =>
      active
        ? getContentClient().broadcasts.activate(id, version)
        : getContentClient().broadcasts.deactivate(id, version),
  );

export const useDeleteBroadcast = () =>
  useInvalidating(BROADCASTS, (id: string) => getContentClient().broadcasts.remove(id));

export const usePreviewRecipients = () =>
  useMutation({
    mutationFn: (input: { target?: Target | undefined; permission?: string | undefined }) =>
      getContentClient().broadcasts.previewRecipients(input),
  });

export const useValidateCsv = () =>
  useMutation({
    mutationFn: ({ type, csv }: { type: Exclude<TargetType, 'ALL'>; csv: string }) =>
      getContentClient().broadcasts.validateCsv(type, csv),
  });

/** Pide la URL prefirmada y sube el archivo; devuelve la `key` para referenciar en `imageKey`. */
export const useUploadImage = () =>
  useMutation({
    mutationFn: async (file: File) => {
      const client = getContentClient();
      const ticket = await client.images.uploadUrl({ contentType: file.type, size: file.size });
      await client.images.upload(ticket, file);
      return ticket.key;
    },
  });

export function useAnnouncementList() {
  return useQuery({
    queryKey: contentKey(ANNOUNCEMENTS, 'list'),
    queryFn: () => getContentClient().announcements.list(),
  });
}

export function useAnnouncementDetail(id: string | undefined) {
  return useQuery({
    queryKey: contentKey(ANNOUNCEMENTS, 'detail', id),
    queryFn: () => getContentClient().announcements.get(id ?? ''),
    enabled: id !== undefined,
  });
}

export const useCreateAnnouncement = () =>
  useInvalidating(ANNOUNCEMENTS, (input: AnnouncementInput) =>
    getContentClient().announcements.create(input),
  );

export const useUpdateAnnouncement = () =>
  useInvalidating(ANNOUNCEMENTS, ({ id, patch }: { id: string; patch: AnnouncementPatch }) =>
    getContentClient().announcements.update(id, patch),
  );

export const useToggleAnnouncement = () =>
  useInvalidating(
    ANNOUNCEMENTS,
    ({ id, version, active }: { id: string; version: number; active: boolean }) =>
      active
        ? getContentClient().announcements.activate(id, version)
        : getContentClient().announcements.deactivate(id, version),
  );

export const useDeleteAnnouncement = () =>
  useInvalidating(ANNOUNCEMENTS, (id: string) => getContentClient().announcements.remove(id));

export function useEventCatalog() {
  return useQuery({
    queryKey: contentKey(EVENTS, 'list'),
    queryFn: () => getContentClient().events.list(),
  });
}

export const useCreateEvent = () =>
  useInvalidating(EVENTS, (input: EventInput) => getContentClient().events.create(input));

export const useUpdateEvent = () =>
  useInvalidating(EVENTS, ({ id, patch }: { id: string; patch: EventPatch }) =>
    getContentClient().events.update(id, patch),
  );

export const useDeleteEvent = () =>
  useInvalidating(EVENTS, (id: string) => getContentClient().events.remove(id));
