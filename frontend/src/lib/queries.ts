import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type {
  AppSettings,
  DashboardStats,
  LocationDto,
  LocationHistoryDto,
  Paged,
  SavedViewDto,
  ShirtDetail,
  ShirtOptions,
  ShirtSummary,
  StatsResponse,
  TeamDto,
} from '@kitvault/shared';
import { api, buildQuery } from './api';

export type QueryParams = Record<string, string | number | boolean | null | undefined>;

export interface LocationsResponse {
  items: LocationDto[];
  flat: LocationDto[];
  total: number;
  unpositioned: number;
}

export type TeamListItem = TeamDto;

export interface SettingsResponse {
  settings: AppSettings;
  app: { version: string; schemaVersion: number; env: string };
  storage: {
    databaseBytes: number;
    uploadsBytes: number;
    backupsBytes: number;
    photoCount: number;
    photoStorageBytes: number;
  };
}

export function useSettings() {
  return useQuery({
    queryKey: ['settings'],
    queryFn: () => api<SettingsResponse>('/settings'),
    staleTime: 60_000,
  });
}

export function useShirts(params: QueryParams, enabled = true) {
  const query = buildQuery(params);
  return useQuery({
    queryKey: ['shirts', query],
    queryFn: () => api<Paged<ShirtSummary>>(`/shirts${query}`),
    placeholderData: (previous) => previous,
    staleTime: 15_000,
    enabled,
  });
}

export function useShirt(id: number | string | undefined) {
  return useQuery({
    queryKey: ['shirt', String(id)],
    queryFn: () => api<ShirtDetail>(`/shirts/${id}`),
    enabled: Boolean(id),
    staleTime: 10_000,
  });
}

export function useOptions() {
  return useQuery({
    queryKey: ['options'],
    queryFn: () => api<ShirtOptions>('/meta/options'),
    staleTime: 60_000,
  });
}

export function useLocations() {
  return useQuery({
    queryKey: ['locations'],
    queryFn: () => api<LocationsResponse>('/locations'),
    staleTime: 20_000,
  });
}

export function useLocation(id: number | string | undefined) {
  return useQuery({
    queryKey: ['location', String(id)],
    queryFn: () =>
      api<{ location: LocationDto; history: { items: LocationHistoryDto[]; total: number } }>(`/locations/${id}`),
    enabled: Boolean(id),
    staleTime: 10_000,
  });
}

export function useTeams() {
  return useQuery({
    queryKey: ['teams'],
    queryFn: () => api<{ items: TeamListItem[] }>('/meta/teams'),
    staleTime: 30_000,
  });
}

export function useDashboard() {
  return useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api<DashboardStats>('/dashboard'),
    staleTime: 30_000,
  });
}

export function useStats(dimension: string) {
  return useQuery({
    queryKey: ['stats', dimension],
    queryFn: () => api<StatsResponse>(`/stats?dimension=${encodeURIComponent(dimension)}`),
    staleTime: 60_000,
  });
}

export function useSavedViews() {
  return useQuery({
    queryKey: ['saved-views'],
    queryFn: () => api<{ items: SavedViewDto[] }>('/saved-views'),
    staleTime: 60_000,
  });
}

export function useShirtHistory(shirtId: number | string | undefined) {
  return useQuery({
    queryKey: ['shirt-history', String(shirtId)],
    queryFn: () => api<{ items: LocationHistoryDto[]; total: number }>(`/shirts/${shirtId}/history?limit=50`),
    enabled: Boolean(shirtId),
  });
}

export function useLocationHistory(locationId?: number | string) {
  return useQuery({
    queryKey: ['location-history', String(locationId ?? 'all')],
    queryFn: () =>
      api<{ items: LocationHistoryDto[]; total: number }>(
        `/locations/history${locationId ? `?locationId=${locationId}&limit=30` : '?limit=30'}`,
      ),
    staleTime: 15_000,
  });
}

export function useShirtDuplicates(shirtId: number | string | undefined) {
  return useQuery({
    queryKey: ['shirt-duplicates', String(shirtId)],
    queryFn: () => api<{ duplicates: { shirt: ShirtSummary; reasons: string[] }[] }>(`/shirts/${shirtId}/duplicates`),
    enabled: Boolean(shirtId),
  });
}

export function useRefreshAll() {
  const client = useQueryClient();
  return () => {
    void client.invalidateQueries();
  };
}

export function useMutationAction<TData, TVariables>(
  mutationFn: (variables: TVariables) => Promise<TData>,
  onSuccess?: (data: TData, variables: TVariables) => void,
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (data, variables) => {
      void client.invalidateQueries();
      onSuccess?.(data, variables);
    },
  });
}

export function useDebouncedValue<T>(value: T, delay = 280): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timeout = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timeout);
  }, [value, delay]);
  return debounced;
}

export function useDocumentTitle(title?: string) {
  useEffect(() => {
    document.title = title ? `${title} · KitVault` : 'KitVault — La mia collezione di magliette';
  }, [title]);
}
