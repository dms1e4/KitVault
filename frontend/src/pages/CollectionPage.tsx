import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Check, Filter, Grid3X3, Images, LayoutList, Plus, Save, Search, Star, Table2, Trash2, X } from 'lucide-react';
import type { ShirtSummary } from '@kitvault/shared';
import {
  AUTHENTICITY_LABELS,
  CATEGORY_LABELS,
  CONDITION_LABELS,
  KIT_TYPE_LABELS,
  MODEL_FIT_LABELS,
  PERSONAL_FIT_LABELS,
  SIZE_LABELS,
  STATUS_LABELS,
  USAGE_LABELS,
  VERSION_LABELS,
} from '@kitvault/shared';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button, IconButton } from '@/components/ui/Button';
import { Checkbox, Field, Input, SearchInput, Select } from '@/components/ui/Field';
import { Badge, statusTone } from '@/components/ui/Badge';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { GallerySkeleton, EmptyState, ErrorState } from '@/components/ui/Feedback';
import { Pagination } from '@/components/ui/Pagination';
import { Modal, ConfirmDialog, Drawer } from '@/components/ui/Modal';
import { SuggestInput } from '@/components/ui/TagInput';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { ShirtCard } from '@/components/shirts/ShirtCard';
import { MoveShirtDialog } from '@/components/shirts/MoveShirtDialog';
import { useToast } from '@/components/ui/Toast';
import { useDebouncedValue, useDocumentTitle, useLocations, useOptions, useSavedViews, useShirts } from '@/lib/queries';
import { api } from '@/lib/api';
import { cn, formatMoney, formatNumber, parseMoneyInput, scoreTeam } from '@/lib/utils';
import { t } from '@/i18n/it';
import { useQueryClient } from '@tanstack/react-query';

type Mode = 'active' | 'favorites' | 'sale' | 'trash';
type ViewMode = 'gallery' | 'list' | 'table';
type SortField =
  'updated_at' | 'created_at' | 'team' | 'season' | 'purchase_date' | 'purchase_price' | 'estimated_value' | 'code';

const FILTER_KEYS = [
  'teamId',
  'countryId',
  'leagueId',
  'brandId',
  'category',
  'season',
  'kitType',
  'size',
  'authenticity',
  'version',
  'condition',
  'modelFit',
  'personalFit',
  'usage',
  'status',
  'locationId',
  'purchaseYear',
  'minPrice',
  'maxPrice',
  'hasPhotos',
  'hasLocation',
  'archives',
  'favorite',
] as const;

const SORTS: { value: SortField; label: string }[] = [
  { value: 'updated_at', label: t('sort.updated_at') },
  { value: 'created_at', label: t('sort.created_at') },
  { value: 'team', label: t('sort.team') },
  { value: 'season', label: t('sort.season') },
  { value: 'purchase_date', label: t('sort.purchase_date') },
  { value: 'purchase_price', label: t('sort.purchase_price') },
  { value: 'estimated_value', label: t('sort.estimated_value') },
  { value: 'code', label: t('sort.code') },
];

const MODE_LABELS: Record<Mode, { title: string; subtitle: string }> = {
  active: { title: t('collection.title'), subtitle: t('collection.subtitle') },
  favorites: { title: t('collection.favoritesTitle'), subtitle: t('collection.favoritesSubtitle') },
  sale: { title: t('collection.saleTitle'), subtitle: t('collection.saleSubtitle') },
  trash: { title: t('collection.trashTitle'), subtitle: t('collection.trashSubtitle') },
};

interface FilterDraft {
  teamId: string;
  countryId: string;
  leagueId: string;
  brandId: string;
  category: string;
  season: string;
  kitType: string;
  size: string;
  authenticity: string;
  version: string;
  condition: string;
  modelFit: string;
  personalFit: string;
  usage: string;
  status: string;
  locationId: string;
  purchaseYear: string;
  minPrice: string;
  maxPrice: string;
  hasPhotos: string;
  hasLocation: string;
  archives: string;
  includeDescendants: boolean;
}

const emptyDraft: FilterDraft = {
  teamId: '',
  countryId: '',
  leagueId: '',
  brandId: '',
  category: '',
  season: '',
  kitType: '',
  size: '',
  authenticity: '',
  version: '',
  condition: '',
  modelFit: '',
  personalFit: '',
  usage: '',
  status: '',
  locationId: '',
  purchaseYear: '',
  minPrice: '',
  maxPrice: '',
  hasPhotos: '',
  hasLocation: '',
  archives: '',
  includeDescendants: true,
};

function enumChipLabel(raw: string, labels: Record<string, string>): string {
  return raw
    .split(',')
    .map((value) => labels[value] ?? value)
    .join(', ');
}

export default function CollectionPage({ mode = 'active' }: { mode?: Mode }) {
  useDocumentTitle(MODE_LABELS[mode].title);
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();
  const options = useOptions();
  const locations = useLocations();
  const savedViews = useSavedViews();
  const [search, setSearch] = useState(searchParams.get('q') ?? '');
  const debouncedSearch = useDebouncedValue(search, 300);
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    const stored = localStorage.getItem('kitvault-view');
    return stored === 'list' || stored === 'table' || stored === 'gallery' ? stored : 'gallery';
  });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [draft, setDraft] = useState<FilterDraft>(emptyDraft);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [moveIds, setMoveIds] = useState<number[] | null>(null);
  const [bulkEditOpen, setBulkEditOpen] = useState(false);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkTrashOpen, setBulkTrashOpen] = useState(false);
  const [singleTrash, setSingleTrash] = useState<ShirtSummary | null>(null);
  const [singleDelete, setSingleDelete] = useState<ShirtSummary | null>(null);
  const [savedOpen, setSavedOpen] = useState(false);
  const [viewName, setViewName] = useState('');
  const [savingView, setSavingView] = useState(false);
  const [busy, setBusy] = useState(false);

  const qParam = searchParams.get('q') ?? '';
  const page = Math.max(1, Number(searchParams.get('page') ?? '1') || 1);
  const pageSize = [24, 48, 96].includes(Number(searchParams.get('pagesize')))
    ? Number(searchParams.get('pagesize'))
    : 48;
  const sort = (SORTS.find((entry) => entry.value === searchParams.get('sort'))?.value ?? 'updated_at') as SortField;
  const dir = searchParams.get('dir') === 'asc' ? 'asc' : 'desc';

  useEffect(() => {
    setSearch(qParam);
  }, [qParam]);
  useEffect(() => {
    if (debouncedSearch === qParam) return;
    const next = new URLSearchParams(searchParams);
    if (debouncedSearch.trim()) next.set('q', debouncedSearch.trim());
    else next.delete('q');
    next.delete('page');
    setSearchParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch]);

  useEffect(() => {
    localStorage.setItem('kitvault-view', viewMode);
  }, [viewMode]);

  const setParam = useCallback(
    (key: string, value: string | null, resetPage = true) => {
      const next = new URLSearchParams(searchParams);
      if (value === null || value === '') next.delete(key);
      else next.set(key, value);
      if (resetPage) next.delete('page');
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const filterState = useMemo(() => {
    const state: Record<string, string> = {};
    for (const key of FILTER_KEYS) {
      const value = searchParams.get(key);
      if (value) state[key] = value;
    }
    return state;
  }, [searchParams]);

  const params = useMemo(() => {
    const base: Record<string, string | number> = {
      page,
      pageSize,
      sort,
      dir,
      view: mode === 'trash' ? 'trash' : 'active',
      ...(qParam ? { q: qParam } : {}),
      ...filterState,
    };
    if (mode === 'favorites') base.favorite = '1';
    if (mode === 'sale') base.status = 'for_sale';
    return base;
  }, [page, pageSize, sort, dir, mode, filterState, qParam]);

  const query = useShirts(params);
  const items = query.data?.items ?? [];

  useEffect(() => {
    setSelected(new Set());
  }, [searchParams]);

  const allSelected = items.length > 0 && items.every((item) => selected.has(item.id));
  const toggleAll = () => {
    if (allSelected) setSelected(new Set());
    else setSelected(new Set(items.map((item) => item.id)));
  };
  const toggleOne = (id: number) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const filterCount = Object.keys(filterState).length;
  const ids = [...selected];

  const openFilters = () => {
    setDraft({
      ...emptyDraft,
      teamId: searchParams.get('teamId') ?? '',
      countryId: searchParams.get('countryId') ?? '',
      leagueId: searchParams.get('leagueId') ?? '',
      brandId: searchParams.get('brandId') ?? '',
      category: searchParams.get('category') ?? '',
      season: searchParams.get('season') ?? '',
      kitType: searchParams.get('kitType') ?? '',
      size: searchParams.get('size') ?? '',
      authenticity: searchParams.get('authenticity') ?? '',
      version: searchParams.get('version') ?? '',
      condition: searchParams.get('condition') ?? '',
      modelFit: searchParams.get('modelFit') ?? '',
      personalFit: searchParams.get('personalFit') ?? '',
      usage: searchParams.get('usage') ?? '',
      status: searchParams.get('status') ?? '',
      locationId: searchParams.get('locationId') ?? '',
      purchaseYear: searchParams.get('purchaseYear') ?? '',
      minPrice: searchParams.get('minPrice') ? String(Number(searchParams.get('minPrice')) / 100) : '',
      maxPrice: searchParams.get('maxPrice') ? String(Number(searchParams.get('maxPrice')) / 100) : '',
      hasPhotos: searchParams.get('hasPhotos') ?? '',
      hasLocation: searchParams.get('hasLocation') ?? '',
      archives: searchParams.get('archives') ?? '',
      includeDescendants: searchParams.get('includeDescendantLocations') !== '0',
    });
    setFiltersOpen(true);
  };

  const applyFilters = () => {
    const next = new URLSearchParams(searchParams);
    for (const key of FILTER_KEYS) next.delete(key);
    const mappings: [keyof FilterDraft, string][] = [
      ['teamId', 'teamId'],
      ['countryId', 'countryId'],
      ['leagueId', 'leagueId'],
      ['brandId', 'brandId'],
      ['category', 'category'],
      ['season', 'season'],
      ['kitType', 'kitType'],
      ['size', 'size'],
      ['authenticity', 'authenticity'],
      ['version', 'version'],
      ['condition', 'condition'],
      ['modelFit', 'modelFit'],
      ['personalFit', 'personalFit'],
      ['usage', 'usage'],
      ['status', 'status'],
      ['locationId', 'locationId'],
      ['purchaseYear', 'purchaseYear'],
      ['hasPhotos', 'hasPhotos'],
      ['hasLocation', 'hasLocation'],
      ['archives', 'archives'],
    ];
    for (const [draftKey, paramKey] of mappings) {
      const value = draft[draftKey];
      if (typeof value === 'string' && value.trim()) next.set(paramKey, value.trim());
    }
    const min = draft.minPrice.trim();
    const max = draft.maxPrice.trim();
    if (min) {
      const cents = parseMoneyInput(min);
      if (cents !== null) next.set('minPrice', String(cents));
    }
    if (max) {
      const cents = parseMoneyInput(max);
      if (cents !== null) next.set('maxPrice', String(cents));
    }
    if (!draft.includeDescendants && draft.locationId) next.set('includeDescendantLocations', '0');
    else next.delete('includeDescendantLocations');
    next.delete('page');
    setSearchParams(next, { replace: true });
    setFiltersOpen(false);
  };

  const clearFilters = () => {
    const next = new URLSearchParams(searchParams);
    for (const key of FILTER_KEYS) next.delete(key);
    next.delete('page');
    next.delete('includeDescendantLocations');
    setSearchParams(next, { replace: true });
    setDraft(emptyDraft);
    setFiltersOpen(false);
  };

  const toggleFavorite = async (shirt: ShirtSummary) => {
    try {
      await api(`/shirts/${shirt.id}/favorite`, { method: 'POST', body: { favorite: !shirt.favorite } });
      toast.success(shirt.favorite ? t('collection.favoriteRemoved') : t('collection.favoriteAdded'));
      await queryClient.invalidateQueries();
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const duplicate = async (shirt: ShirtSummary) => {
    try {
      await api(`/shirts/${shirt.id}/duplicate`, { method: 'POST' });
      toast.success(t('collection.duplicatedSuccess'));
      await queryClient.invalidateQueries();
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const restore = async (shirt: ShirtSummary) => {
    try {
      await api(`/shirts/${shirt.id}/restore`, { method: 'POST' });
      toast.success(t('collection.restoreSuccess'));
      await queryClient.invalidateQueries();
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const doSingleTrash = async () => {
    if (!singleTrash) return;
    setBusy(true);
    try {
      await api('/shirts/bulk', { method: 'POST', body: { action: 'trash', ids: [singleTrash.id] } });
      toast.success(t('collection.trashSuccess'));
      await queryClient.invalidateQueries();
      setSingleTrash(null);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const doSingleDelete = async () => {
    if (!singleDelete) return;
    setBusy(true);
    try {
      await api('/shirts/bulk', { method: 'POST', body: { action: 'delete', ids: [singleDelete.id] } });
      toast.success(t('collection.deletedSuccess'));
      await queryClient.invalidateQueries();
      setSingleDelete(null);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const runBulk = async (action: 'trash' | 'restore' | 'delete') => {
    if (ids.length === 0) return;
    setBusy(true);
    try {
      await api('/shirts/bulk', { method: 'POST', body: { action, ids } });
      const message =
        action === 'trash'
          ? t('collection.bulkTrashed', { count: ids.length })
          : action === 'restore'
            ? t('collection.bulkRestored', { count: ids.length })
            : t('collection.bulkDeleted', { count: ids.length });
      toast.success(message);
      setSelected(new Set());
      setBulkTrashOpen(false);
      setBulkDeleteOpen(false);
      await queryClient.invalidateQueries();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const saveView = async () => {
    if (!viewName.trim()) return;
    setSavingView(true);
    try {
      const queryObject: Record<string, string> = {};
      for (const [key, value] of searchParams.entries()) {
        if (key !== 'page' && key !== 'pagesize') queryObject[key] = value;
      }
      await api('/saved-views', { method: 'POST', body: { name: viewName.trim(), query: queryObject } });
      setViewName('');
      toast.success(t('collection.viewSaved'));
      await queryClient.invalidateQueries();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setSavingView(false);
    }
  };

  const applyView = (queryJson: string) => {
    try {
      const parsed = JSON.parse(queryJson) as Record<string, string>;
      setSearchParams(new URLSearchParams(parsed), { replace: true });
      setSavedOpen(false);
    } catch {
      toast.error('Vista salvata non valida');
    }
  };

  const removeView = async (id: number) => {
    try {
      await api(`/saved-views/${id}`, { method: 'DELETE' });
      await queryClient.invalidateQueries();
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const activeChips: { key: string; value: string; label: string }[] = [];
  if (filterState.teamId) {
    const team = options.data?.teams.find((item) => String(item.id) === filterState.teamId);
    activeChips.push({
      key: 'teamId',
      value: filterState.teamId,
      label: `${t('filter.team')}: ${team?.name ?? filterState.teamId}`,
    });
  }
  if (filterState.countryId) {
    const country = options.data?.countries.find((item) => String(item.id) === filterState.countryId);
    activeChips.push({
      key: 'countryId',
      value: filterState.countryId,
      label: `${t('filter.country')}: ${country?.name ?? filterState.countryId}`,
    });
  }
  if (filterState.leagueId) {
    const league = options.data?.leagues.find((item) => String(item.id) === filterState.leagueId);
    activeChips.push({
      key: 'leagueId',
      value: filterState.leagueId,
      label: `${t('filter.league')}: ${league?.name ?? filterState.leagueId}`,
    });
  }
  if (filterState.brandId) {
    const brand = options.data?.brands.find((item) => String(item.id) === filterState.brandId);
    activeChips.push({
      key: 'brandId',
      value: filterState.brandId,
      label: `${t('filter.brand')}: ${brand?.name ?? filterState.brandId}`,
    });
  }
  if (filterState.locationId) {
    const location = locations.data?.flat.find((item) => String(item.id) === filterState.locationId);
    activeChips.push({
      key: 'locationId',
      value: filterState.locationId,
      label: `${t('filter.location')}: ${location?.name ?? filterState.locationId}`,
    });
  }
  if (filterState.category)
    activeChips.push({
      key: 'category',
      value: filterState.category,
      label: `${t('filter.category')}: ${CATEGORY_LABELS[filterState.category as keyof typeof CATEGORY_LABELS] ?? filterState.category}`,
    });
  if (filterState.kitType)
    activeChips.push({
      key: 'kitType',
      value: filterState.kitType,
      label: `${t('filter.kitType')}: ${enumChipLabel(filterState.kitType, KIT_TYPE_LABELS)}`,
    });
  if (filterState.size)
    activeChips.push({
      key: 'size',
      value: filterState.size,
      label: `${t('filter.size')}: ${enumChipLabel(filterState.size, SIZE_LABELS)}`,
    });
  if (filterState.authenticity)
    activeChips.push({
      key: 'authenticity',
      value: filterState.authenticity,
      label: `${t('filter.authenticity')}: ${AUTHENTICITY_LABELS[filterState.authenticity as keyof typeof AUTHENTICITY_LABELS] ?? filterState.authenticity}`,
    });
  if (filterState.version)
    activeChips.push({
      key: 'version',
      value: filterState.version,
      label: `${t('filter.version')}: ${VERSION_LABELS[filterState.version as keyof typeof VERSION_LABELS] ?? filterState.version}`,
    });
  if (filterState.condition)
    activeChips.push({
      key: 'condition',
      value: filterState.condition,
      label: `${t('filter.condition')}: ${CONDITION_LABELS[filterState.condition as keyof typeof CONDITION_LABELS] ?? filterState.condition}`,
    });
  if (filterState.usage)
    activeChips.push({
      key: 'usage',
      value: filterState.usage,
      label: `${t('filter.usage')}: ${USAGE_LABELS[filterState.usage as keyof typeof USAGE_LABELS] ?? filterState.usage}`,
    });
  if (filterState.personalFit)
    activeChips.push({
      key: 'personalFit',
      value: filterState.personalFit,
      label: `${t('filter.personalFit')}: ${PERSONAL_FIT_LABELS[filterState.personalFit as keyof typeof PERSONAL_FIT_LABELS] ?? filterState.personalFit}`,
    });
  if (filterState.modelFit)
    activeChips.push({
      key: 'modelFit',
      value: filterState.modelFit,
      label: `${t('filter.modelFit')}: ${MODEL_FIT_LABELS[filterState.modelFit as keyof typeof MODEL_FIT_LABELS] ?? filterState.modelFit}`,
    });
  if (filterState.status && mode !== 'sale')
    activeChips.push({
      key: 'status',
      value: filterState.status,
      label: `${t('filter.status')}: ${enumChipLabel(filterState.status, STATUS_LABELS)}`,
    });
  if (filterState.season)
    activeChips.push({
      key: 'season',
      value: filterState.season,
      label: `${t('filter.season')}: ${filterState.season}`,
    });
  if (filterState.purchaseYear)
    activeChips.push({
      key: 'purchaseYear',
      value: filterState.purchaseYear,
      label: `${t('filter.purchaseYear')}: ${filterState.purchaseYear}`,
    });
  if (filterState.hasPhotos)
    activeChips.push({
      key: 'hasPhotos',
      value: filterState.hasPhotos,
      label: filterState.hasPhotos === '1' ? 'Con foto' : 'Senza foto',
    });
  if (filterState.hasLocation)
    activeChips.push({
      key: 'hasLocation',
      value: filterState.hasLocation,
      label: filterState.hasLocation === '1' ? 'Con posizione' : 'Senza posizione',
    });
  if (filterState.archives)
    activeChips.push({
      key: 'archives',
      value: filterState.archives,
      label: filterState.archives === 'only' ? 'Solo archiviate' : 'Incluse archiviate',
    });
  if (filterState.minPrice)
    activeChips.push({
      key: 'minPrice',
      value: filterState.minPrice,
      label: `Prezzo ≥ ${formatMoney(Number(filterState.minPrice))}`,
    });
  if (filterState.maxPrice)
    activeChips.push({
      key: 'maxPrice',
      value: filterState.maxPrice,
      label: `Prezzo ≤ ${formatMoney(Number(filterState.maxPrice))}`,
    });

  const empty = query.data && query.data.total === 0;
  const hasFiltering = Boolean(qParam || filterCount > 0);

  return (
    <div className="animate-fade-in">
      <PageHeader
        title={MODE_LABELS[mode].title}
        subtitle={MODE_LABELS[mode].subtitle}
        actions={
          mode !== 'trash' ? (
            <Button onClick={() => navigate('/aggiungi')} icon={<Plus className="h-4 w-4" />}>
              {t('nav.add')}
            </Button>
          ) : undefined
        }
      />

      <div className="card mb-4 p-3 sm:p-4">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
          <div className="relative min-w-0 flex-1">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder={t('collection.searchPlaceholder')}
              ariaLabel="Cerca nella collezione"
              className="w-full"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={openFilters} icon={<Filter className="h-3.5 w-3.5" />}>
              {t('common.filters')}
              {filterCount > 0 ? (
                <span className="ml-0.5 rounded bg-accent px-1.5 py-0.5 text-[10px] text-accent-ink">
                  {filterCount}
                </span>
              ) : null}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setSavedOpen(true)}
              icon={<Save className="h-3.5 w-3.5" />}
            >
              <span className="hidden sm:inline">{t('collection.savedViews')}</span>
            </Button>
            <div className="flex items-center gap-1.5">
              <Select
                aria-label={t('collection.sortBy')}
                value={`${sort}:${dir}`}
                onChange={(event) => {
                  const [nextSort, nextDir] = event.target.value.split(':');
                  const next = new URLSearchParams(searchParams);
                  next.set('sort', nextSort ?? 'updated_at');
                  next.set('dir', nextDir ?? 'desc');
                  next.delete('page');
                  setSearchParams(next, { replace: true });
                }}
                className="h-9 min-w-[150px] py-1.5 text-xs"
              >
                {SORTS.map((entry) => (
                  <optgroup key={entry.value} label={entry.label}>
                    <option value={`${entry.value}:desc`}>{entry.label} ↓</option>
                    <option value={`${entry.value}:asc`}>{entry.label} ↑</option>
                  </optgroup>
                ))}
              </Select>
            </div>
            <SegmentedControl
              ariaLabel={t('collection.viewMode')}
              value={viewMode}
              onChange={setViewMode}
              options={[
                { value: 'gallery', label: t('collection.gallery'), icon: <Grid3X3 className="h-3.5 w-3.5" /> },
                { value: 'list', label: t('collection.list'), icon: <LayoutList className="h-3.5 w-3.5" /> },
                { value: 'table', label: t('collection.table'), icon: <Table2 className="h-3.5 w-3.5" /> },
              ]}
            />
          </div>
        </div>

        {filterCount > 0 ? (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-line pt-3">
            {activeChips.map((chip) => (
              <span
                key={`${chip.key}-${chip.value}`}
                className="inline-flex items-center gap-1 rounded-full bg-accent-soft py-1 pl-2.5 pr-1 text-[10px] font-medium text-accent"
              >
                {chip.label}
                <button
                  type="button"
                  onClick={() => setParam(chip.key, null)}
                  className="rounded-full p-0.5 hover:bg-accent/15"
                  aria-label={`${t('collection.removeFilter')}: ${chip.label}`}
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </span>
            ))}
            <button
              type="button"
              onClick={clearFilters}
              className="ml-1 text-[10px] font-medium text-muted underline-offset-2 hover:text-ink hover:underline"
            >
              {t('common.reset')}
            </button>
          </div>
        ) : null}
      </div>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-muted">
          {query.data ? (
            <>
              <span>
                <span className="font-semibold text-ink">{formatNumber(query.data.total)}</span>{' '}
                {query.data.total === 1 ? 'maglietta' : 'magliette'}
              </span>
              {items.length > 0 ? (
                <button
                  type="button"
                  onClick={toggleAll}
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 hover:bg-surface hover:text-ink"
                >
                  {allSelected ? <Check className="h-3 w-3" /> : null}
                  {allSelected ? t('common.deselectAll') : t('common.selectAll')}
                </button>
              ) : null}
            </>
          ) : (
            <span>Caricamento…</span>
          )}
        </div>
        <div className="flex items-center gap-2 text-[11px] text-muted">
          {selected.size > 0 ? (
            <span className="font-medium text-ink">{t('common.selected', { count: selected.size })}</span>
          ) : null}
          <label className="flex items-center gap-1">
            <span>{t('collection.perPage')}</span>
            <select
              value={pageSize}
              onChange={(event) => {
                const next = new URLSearchParams(searchParams);
                next.set('pagesize', event.target.value);
                next.delete('page');
                setSearchParams(next, { replace: true });
              }}
              className="rounded border border-line bg-surface px-1 py-0.5 text-[11px] text-ink"
            >
              {[24, 48, 96].map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {query.isLoading && !query.data ? (
        <GallerySkeleton count={10} />
      ) : query.isError ? (
        <ErrorState message={(query.error as Error).message} onRetry={() => void query.refetch()} />
      ) : empty ? (
        <EmptyState
          icon={mode === 'trash' ? <Trash2 className="h-6 w-6" /> : <Search className="h-6 w-6" />}
          title={
            hasFiltering
              ? t('common.noResults')
              : mode === 'trash'
                ? t('trash.emptyTitle')
                : mode === 'favorites'
                  ? 'Nessuna preferita'
                  : t('collection.emptyTitle')
          }
          description={
            hasFiltering
              ? t('collection.emptyFiltered')
              : mode === 'trash'
                ? t('trash.emptyText')
                : t('collection.emptyText')
          }
          action={
            hasFiltering ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setSearch('');
                  clearFilters();
                }}
              >
                {t('collection.clearFilters')}
              </Button>
            ) : mode !== 'trash' ? (
              <Button onClick={() => navigate('/aggiungi')} icon={<Plus className="h-4 w-4" />}>
                {t('nav.add')}
              </Button>
            ) : undefined
          }
        />
      ) : viewMode === 'gallery' ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
          {items.map((shirt, index) => (
            <ShirtCard
              key={shirt.id}
              shirt={shirt}
              eager={index < 4}
              selectable
              selected={selected.has(shirt.id)}
              onSelect={() => toggleOne(shirt.id)}
              onFavorite={(item) => void toggleFavorite(item)}
              onEdit={mode !== 'trash' ? (item) => navigate(`/modifica/${item.id}`) : undefined}
              onDuplicate={mode !== 'trash' ? (item) => void duplicate(item) : undefined}
              onMove={mode !== 'trash' ? (item) => setMoveIds([item.id]) : undefined}
              onRestore={mode === 'trash' ? (item) => void restore(item) : undefined}
              onDelete={mode === 'trash' ? (item) => setSingleDelete(item) : (item) => setSingleTrash(item)}
              deleteLabel={mode === 'trash' ? t('detail.permanentDelete') : t('detail.delete')}
            />
          ))}
        </div>
      ) : viewMode === 'list' ? (
        <div className="space-y-2">
          {items.map((shirt) => (
            <ShirtCard
              key={shirt.id}
              shirt={shirt}
              view="compact"
              selectable
              selected={selected.has(shirt.id)}
              onSelect={() => toggleOne(shirt.id)}
              onFavorite={(item) => void toggleFavorite(item)}
              onEdit={mode !== 'trash' ? (item) => navigate(`/modifica/${item.id}`) : undefined}
              onDuplicate={mode !== 'trash' ? (item) => void duplicate(item) : undefined}
              onMove={mode !== 'trash' ? (item) => setMoveIds([item.id]) : undefined}
              onRestore={mode === 'trash' ? (item) => void restore(item) : undefined}
              onDelete={mode === 'trash' ? (item) => setSingleDelete(item) : (item) => setSingleTrash(item)}
              deleteLabel={mode === 'trash' ? t('detail.permanentDelete') : t('detail.delete')}
            />
          ))}
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-line bg-card shadow-soft">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-xs">
              <thead className="border-b border-line bg-surface/70 text-[10px] uppercase tracking-wider text-muted">
                <tr>
                  <th className="w-10 px-3 py-3">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleAll}
                      aria-label={t('common.selectAll')}
                      className="h-3.5 w-3.5 rounded accent-[rgb(var(--c-accent))]"
                    />
                  </th>
                  <th className="px-2 py-3"> </th>
                  <th className="px-2 py-3">Codice</th>
                  <th className="px-2 py-3">Squadra</th>
                  <th className="px-2 py-3">Stagione</th>
                  <th className="px-2 py-3">Tipologia</th>
                  <th className="px-2 py-3">Brand</th>
                  <th className="px-2 py-3">Taglia</th>
                  <th className="px-2 py-3">Autenticità</th>
                  <th className="px-2 py-3">Stato</th>
                  <th className="px-2 py-3">Posizione</th>
                  <th className="px-2 py-3 text-right">Valore</th>
                  <th className="px-2 py-3">Aggiornata</th>
                  <th className="w-8 px-2 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70">
                {items.map((shirt) => (
                  <tr
                    key={shirt.id}
                    className={cn(
                      'group transition hover:bg-surface/60',
                      selected.has(shirt.id) && 'bg-accent-soft/30',
                    )}
                  >
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        checked={selected.has(shirt.id)}
                        onChange={() => toggleOne(shirt.id)}
                        aria-label={t('collection.selectItem', { code: shirt.code })}
                        className="h-3.5 w-3.5 rounded accent-[rgb(var(--c-accent))]"
                      />
                    </td>
                    <td className="px-2 py-2">
                      <Link
                        to={mode === 'trash' ? `/cestino/${shirt.id}` : `/collezione/${shirt.id}`}
                        className="block h-11 w-9 overflow-hidden rounded-md bg-line/40"
                      >
                        {shirt.primaryPhoto ? (
                          <img
                            src={shirt.primaryPhoto.thumbUrl}
                            alt=""
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="flex h-full w-full items-center justify-center text-muted/40">
                            <Images className="h-3.5 w-3.5" />
                          </span>
                        )}
                      </Link>
                    </td>
                    <td className="px-2 py-2 font-mono text-[10px] text-muted">
                      <Link
                        to={mode === 'trash' ? `/cestino/${shirt.id}` : `/collezione/${shirt.id}`}
                        className="hover:text-accent"
                      >
                        {shirt.code}
                      </Link>
                    </td>
                    <td className="max-w-[160px] truncate px-2 py-2 font-medium text-ink">
                      {scoreTeam(shirt.team)}
                      {shirt.playerName ? (
                        <span className="block truncate text-[10px] font-normal text-muted">
                          {shirt.playerName}
                          {shirt.number ? ` #${shirt.number}` : ''}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-2 py-2 text-muted">{shirt.season ?? '—'}</td>
                    <td className="px-2 py-2 text-muted">{shirt.kitType ? KIT_TYPE_LABELS[shirt.kitType] : '—'}</td>
                    <td className="px-2 py-2 text-muted">{shirt.brand ?? '—'}</td>
                    <td className="px-2 py-2 text-muted">
                      {shirt.size === 'custom'
                        ? shirt.sizeCustom || 'Personalizzata'
                        : shirt.size
                          ? SIZE_LABELS[shirt.size]
                          : '—'}
                    </td>
                    <td className="px-2 py-2">
                      <Badge
                        tone={
                          shirt.authenticity === 'original'
                            ? 'accent'
                            : shirt.authenticity === 'unofficial_replica'
                              ? 'danger'
                              : shirt.authenticity === 'to_verify'
                                ? 'warning'
                                : 'muted'
                        }
                      >
                        {shirt.authenticity ? AUTHENTICITY_LABELS[shirt.authenticity] : '—'}
                      </Badge>
                    </td>
                    <td className="px-2 py-2">
                      <Badge tone={statusTone(shirt.status)}>{STATUS_LABELS[shirt.status]}</Badge>
                    </td>
                    <td className="max-w-[160px] truncate px-2 py-2 text-muted">{shirt.location?.name ?? '—'}</td>
                    <td className="px-2 py-2 text-right tabular-nums text-muted">
                      {shirt.estimatedValueCents !== null ? formatMoney(shirt.estimatedValueCents) : '—'}
                    </td>
                    <td className="whitespace-nowrap px-2 py-2 text-muted">
                      {shirt.updatedAt.slice(0, 10).split('-').reverse().join('/')}
                    </td>
                    <td className="px-2 py-2">
                      <ActionMenu
                        items={[
                          ...(mode !== 'trash'
                            ? [{ label: t('common.edit'), onSelect: () => navigate(`/modifica/${shirt.id}`) }]
                            : []),
                          ...(mode !== 'trash'
                            ? [{ label: t('common.duplicate'), onSelect: () => void duplicate(shirt) }]
                            : []),
                          ...(mode !== 'trash'
                            ? [{ label: t('common.move'), onSelect: () => setMoveIds([shirt.id]) }]
                            : []),
                          ...(mode === 'trash'
                            ? [{ label: t('common.restore'), onSelect: () => void restore(shirt) }]
                            : []),
                          {
                            label: mode === 'trash' ? t('detail.permanentDelete') : t('detail.delete'),
                            danger: true,
                            onSelect: () => (mode === 'trash' ? setSingleDelete(shirt) : setSingleTrash(shirt)),
                          },
                        ]}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {query.data && query.data.total > 0 ? (
        <div className="mt-6 flex flex-col items-center gap-2">
          <Pagination
            page={page}
            totalPages={query.data.totalPages}
            onChange={(nextPage) => {
              setParam('page', String(nextPage), false);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
          {query.isFetching ? <span className="text-[10px] text-muted">Aggiornamento…</span> : null}
        </div>
      ) : null}

      {selected.size > 0 ? (
        <div
          data-testid="bulk-bar"
          className="fixed inset-x-3 bottom-[calc(72px+env(safe-area-inset-bottom))] z-50 mx-auto max-w-3xl rounded-2xl border border-line bg-card p-2.5 shadow-lift animate-slide-up lg:bottom-6"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="flex items-center gap-2 px-2 text-xs font-semibold text-ink">
              <button
                type="button"
                onClick={() => setSelected(new Set())}
                className="flex h-5 w-5 items-center justify-center rounded-full bg-line/60 text-muted hover:text-ink"
                aria-label={t('common.deselectAll')}
              >
                <X className="h-3 w-3" />
              </button>
              {t('common.selected', { count: selected.size })}
            </span>
            <div className="ml-auto flex flex-wrap items-center gap-1.5">
              {mode !== 'trash' ? (
                <>
                  <Button size="xs" variant="secondary" onClick={() => setBulkEditOpen(true)}>
                    {t('collection.bulkEdit')}
                  </Button>
                  <Button size="xs" variant="secondary" onClick={() => setMoveIds(ids)}>
                    {t('collection.bulkMove')}
                  </Button>
                  <Button size="xs" variant="ghost" onClick={() => setBulkTrashOpen(true)}>
                    <Trash2 className="h-3 w-3" /> {t('common.delete')}
                  </Button>
                </>
              ) : (
                <>
                  <Button size="xs" variant="secondary" onClick={() => void runBulk('restore')} loading={busy}>
                    {t('common.restore')}
                  </Button>
                  <Button size="xs" variant="danger" onClick={() => setBulkDeleteOpen(true)}>
                    {t('collection.bulkDelete')}
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      ) : null}

      <FilterDrawer
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        draft={draft}
        setDraft={setDraft}
        onApply={applyFilters}
        onClear={clearFilters}
        options={options.data}
        locations={locations.data?.flat ?? []}
        showArchives={mode !== 'trash'}
      />

      <BulkEditModal
        open={bulkEditOpen}
        onClose={() => setBulkEditOpen(false)}
        ids={ids}
        options={options.data}
        onDone={() => {
          setSelected(new Set());
          setBulkEditOpen(false);
        }}
      />

      <MoveShirtDialog
        open={moveIds !== null}
        onClose={() => setMoveIds(null)}
        shirtIds={moveIds ?? []}
        onMoved={() => setMoveIds(null)}
        currentLocationId={undefined}
      />

      <ConfirmDialog
        open={Boolean(singleTrash)}
        onClose={() => setSingleTrash(null)}
        onConfirm={() => void doSingleTrash()}
        title={t('detail.delete')}
        description={t('detail.deleteConfirm')}
        confirmLabel={t('detail.delete')}
        danger
        loading={busy}
      />
      <ConfirmDialog
        open={Boolean(singleDelete)}
        onClose={() => setSingleDelete(null)}
        onConfirm={() => void doSingleDelete()}
        title={t('collection.deletedConfirmTitle')}
        description={t('collection.deletedConfirmText')}
        confirmLabel={t('common.delete')}
        danger
        loading={busy}
      />
      <ConfirmDialog
        open={bulkTrashOpen}
        onClose={() => setBulkTrashOpen(false)}
        onConfirm={() => void runBulk('trash')}
        title={t('collection.bulkTrash')}
        description={`${selected.size} magliette andranno nel cestino. Potrai ripristinarle in seguito.`}
        confirmLabel={t('collection.bulkTrash')}
        danger
        loading={busy}
      />
      <ConfirmDialog
        open={bulkDeleteOpen}
        onClose={() => setBulkDeleteOpen(false)}
        onConfirm={() => void runBulk('delete')}
        title={t('collection.deletedConfirmTitle')}
        description={`${selected.size} schede e le relative fotografie saranno cancellate per sempre.`}
        confirmLabel={t('collection.bulkDelete')}
        danger
        loading={busy}
      />

      <Modal
        open={savedOpen}
        onClose={() => setSavedOpen(false)}
        title={t('collection.savedViews')}
        description="Salva combinazioni di ricerca e filtri per ritrovarle al volo."
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setSavedOpen(false)}>
              {t('common.close')}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex gap-2">
            <Input
              value={viewName}
              onChange={(event) => setViewName(event.target.value)}
              placeholder={t('collection.viewName')}
              maxLength={80}
            />
            <Button
              onClick={() => void saveView()}
              loading={savingView}
              disabled={!viewName.trim()}
              icon={<Save className="h-4 w-4" />}
            >
              {t('common.save')}
            </Button>
          </div>
          <div className="space-y-1">
            {(savedViews.data?.items ?? []).length === 0 ? (
              <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-xs text-muted">
                {t('collection.noSavedViews')}
              </p>
            ) : (
              savedViews.data?.items.map((view) => (
                <div key={view.id} className="flex items-center gap-2 rounded-xl border border-line px-3 py-2">
                  <button
                    type="button"
                    onClick={() => applyView(view.query)}
                    className="min-w-0 flex-1 truncate text-left text-sm font-medium text-ink hover:text-accent"
                  >
                    {view.name}
                  </button>
                  <IconButton
                    label={t('collection.deleteView')}
                    variant="ghost"
                    onClick={() => void removeView(view.id)}
                    className="text-muted hover:text-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </IconButton>
                </div>
              ))
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}

function FilterDrawer({
  open,
  onClose,
  draft,
  setDraft,
  onApply,
  onClear,
  options,
  locations,
  showArchives,
}: {
  open: boolean;
  onClose: () => void;
  draft: FilterDraft;
  setDraft: (draft: FilterDraft) => void;
  onApply: () => void;
  onClear: () => void;
  options: ReturnType<typeof useOptions>['data'];
  locations: { id: number; name: string; depth: number; code: string }[];
  showArchives: boolean;
}) {
  const set = <K extends keyof FilterDraft>(key: K, value: FilterDraft[K]) => setDraft({ ...draft, [key]: value });
  const idPrefix = useId();
  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={t('collection.filtersTitle')}
      footer={
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={onClear}>
            {t('common.reset')}
          </Button>
          <Button className="flex-1" onClick={onApply}>
            {t('common.apply')}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('filter.category')} htmlFor={`${idPrefix}-category`}>
            <Select
              id={`${idPrefix}-category`}
              value={draft.category}
              onChange={(event) => set('category', event.target.value)}
            >
              <option value="">{t('common.all')}</option>
              {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('filter.kitType')} htmlFor={`${idPrefix}-kit`}>
            <Select
              id={`${idPrefix}-kit`}
              value={draft.kitType}
              onChange={(event) => set('kitType', event.target.value)}
            >
              <option value="">{t('common.all')}</option>
              {Object.entries(KIT_TYPE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label={t('filter.team')} htmlFor={`${idPrefix}-team`}>
          <Select id={`${idPrefix}-team`} value={draft.teamId} onChange={(event) => set('teamId', event.target.value)}>
            <option value="">{t('common.all')}</option>
            {(options?.teams ?? []).map((team) => (
              <option key={team.id} value={team.id}>
                {team.name} ({team.shirtCount})
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('filter.brand')} htmlFor={`${idPrefix}-brand`}>
            <Select
              id={`${idPrefix}-brand`}
              value={draft.brandId}
              onChange={(event) => set('brandId', event.target.value)}
            >
              <option value="">{t('common.all')}</option>
              {(options?.brands ?? []).map((brand) => (
                <option key={brand.id} value={brand.id}>
                  {brand.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('filter.size')} htmlFor={`${idPrefix}-size`}>
            <Select id={`${idPrefix}-size`} value={draft.size} onChange={(event) => set('size', event.target.value)}>
              <option value="">{t('common.all')}</option>
              {Object.entries(SIZE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('filter.authenticity')} htmlFor={`${idPrefix}-auth`}>
            <Select
              id={`${idPrefix}-auth`}
              value={draft.authenticity}
              onChange={(event) => set('authenticity', event.target.value)}
            >
              <option value="">{t('common.all')}</option>
              {Object.entries(AUTHENTICITY_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('filter.version')} htmlFor={`${idPrefix}-version`}>
            <Select
              id={`${idPrefix}-version`}
              value={draft.version}
              onChange={(event) => set('version', event.target.value)}
            >
              <option value="">{t('common.all')}</option>
              {Object.entries(VERSION_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('filter.condition')} htmlFor={`${idPrefix}-condition`}>
            <Select
              id={`${idPrefix}-condition`}
              value={draft.condition}
              onChange={(event) => set('condition', event.target.value)}
            >
              <option value="">{t('common.all')}</option>
              {Object.entries(CONDITION_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('filter.usage')} htmlFor={`${idPrefix}-usage`}>
            <Select id={`${idPrefix}-usage`} value={draft.usage} onChange={(event) => set('usage', event.target.value)}>
              <option value="">{t('common.all')}</option>
              {Object.entries(USAGE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('filter.modelFit')} htmlFor={`${idPrefix}-modelfit`}>
            <Select
              id={`${idPrefix}-modelfit`}
              value={draft.modelFit}
              onChange={(event) => set('modelFit', event.target.value)}
            >
              <option value="">{t('common.all')}</option>
              {Object.entries(MODEL_FIT_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('filter.personalFit')} htmlFor={`${idPrefix}-personalfit`}>
            <Select
              id={`${idPrefix}-personalfit`}
              value={draft.personalFit}
              onChange={(event) => set('personalFit', event.target.value)}
            >
              <option value="">{t('common.all')}</option>
              {Object.entries(PERSONAL_FIT_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label={t('filter.status')} htmlFor={`${idPrefix}-status`}>
          <Select
            id={`${idPrefix}-status`}
            value={draft.status}
            onChange={(event) => set('status', event.target.value)}
          >
            <option value="">{t('common.all')}</option>
            {Object.entries(STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('filter.location')} htmlFor={`${idPrefix}-location`}>
          <Select
            id={`${idPrefix}-location`}
            value={draft.locationId}
            onChange={(event) => set('locationId', event.target.value)}
          >
            <option value="">{t('common.all')}</option>
            {locations.map((location) => (
              <option key={location.id} value={location.id}>
                {'— '.repeat(Math.min(location.depth, 3))}
                {location.name}
              </option>
            ))}
          </Select>
        </Field>
        {draft.locationId ? (
          <Checkbox
            label="Includi sotto-posizioni"
            checked={draft.includeDescendants}
            onChange={(checked) => set('includeDescendants', checked)}
          />
        ) : null}
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('filter.purchaseYear')} htmlFor={`${idPrefix}-year`}>
            <Input
              id={`${idPrefix}-year`}
              type="number"
              min={1900}
              max={2100}
              value={draft.purchaseYear}
              onChange={(event) => set('purchaseYear', event.target.value)}
              placeholder="2024"
            />
          </Field>
          <Field label={t('filter.season')} htmlFor={`${idPrefix}-season`}>
            <Input
              id={`${idPrefix}-season`}
              value={draft.season}
              onChange={(event) => set('season', event.target.value)}
              placeholder="2022/23"
            />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('filter.minPrice')} htmlFor={`${idPrefix}-minprice`}>
            <Input
              id={`${idPrefix}-minprice`}
              inputMode="decimal"
              value={draft.minPrice}
              onChange={(event) => set('minPrice', event.target.value)}
              placeholder="0"
            />
          </Field>
          <Field label={t('filter.maxPrice')} htmlFor={`${idPrefix}-maxprice`}>
            <Input
              id={`${idPrefix}-maxprice`}
              inputMode="decimal"
              value={draft.maxPrice}
              onChange={(event) => set('maxPrice', event.target.value)}
              placeholder="500"
            />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('filter.hasPhotos')} htmlFor={`${idPrefix}-photos`}>
            <Select
              id={`${idPrefix}-photos`}
              value={draft.hasPhotos}
              onChange={(event) => set('hasPhotos', event.target.value)}
            >
              <option value="">{t('filter.hasPhotosAny')}</option>
              <option value="1">{t('filter.hasPhotosYes')}</option>
              <option value="0">{t('filter.hasPhotosNo')}</option>
            </Select>
          </Field>
          <Field label={t('filter.hasLocation')} htmlFor={`${idPrefix}-haslocation`}>
            <Select
              id={`${idPrefix}-haslocation`}
              value={draft.hasLocation}
              onChange={(event) => set('hasLocation', event.target.value)}
            >
              <option value="">{t('filter.locationAny')}</option>
              <option value="1">{t('filter.locationYes')}</option>
              <option value="0">{t('filter.locationNo')}</option>
            </Select>
          </Field>
        </div>
        {showArchives ? (
          <Field label={t('filter.archives')} htmlFor={`${idPrefix}-archives`}>
            <Select
              id={`${idPrefix}-archives`}
              value={draft.archives}
              onChange={(event) => set('archives', event.target.value)}
            >
              <option value="">Escludi vendute e regalate</option>
              <option value="include">{t('collection.showArchived')}</option>
              <option value="only">{t('collection.onlyArchived')}</option>
            </Select>
          </Field>
        ) : null}
      </div>
    </Drawer>
  );
}

function BulkEditModal({
  open,
  onClose,
  ids,
  options,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  ids: number[];
  options: ReturnType<typeof useOptions>['data'];
  onDone: () => void;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [fields, setFields] = useState({
    team: '',
    brand: '',
    category: '',
    size: '',
    status: '',
    authenticity: '',
    condition: '',
    usage: '',
    favorite: '',
    season: '',
    country: '',
    league: '',
    kitType: '',
    version: '',
    modelFit: '',
    personalFit: '',
    customized: '',
  });
  const idPrefix = useId();

  useEffect(() => {
    if (open) {
      setFields({
        team: '',
        brand: '',
        category: '',
        size: '',
        status: '',
        authenticity: '',
        condition: '',
        usage: '',
        favorite: '',
        season: '',
        country: '',
        league: '',
        kitType: '',
        version: '',
        modelFit: '',
        personalFit: '',
        customized: '',
      });
    }
  }, [open]);

  const submit = async () => {
    const payload: Record<string, unknown> = {};
    if (fields.team.trim()) payload.team = fields.team.trim();
    if (fields.brand.trim()) payload.brand = fields.brand.trim();
    if (fields.country.trim()) payload.country = fields.country.trim();
    if (fields.league.trim()) payload.league = fields.league.trim();
    if (fields.season.trim()) payload.season = fields.season.trim();
    if (fields.category) payload.category = fields.category;
    if (fields.size) payload.size = fields.size;
    if (fields.status) payload.status = fields.status;
    if (fields.authenticity) payload.authenticity = fields.authenticity;
    if (fields.condition) payload.condition = fields.condition;
    if (fields.usage) payload.usage = fields.usage;
    if (fields.kitType) payload.kitType = fields.kitType;
    if (fields.version) payload.version = fields.version;
    if (fields.modelFit) payload.modelFit = fields.modelFit;
    if (fields.personalFit) payload.personalFit = fields.personalFit;
    if (fields.favorite) payload.favorite = fields.favorite === '1';
    if (fields.customized) payload.customized = fields.customized === '1';
    if (Object.keys(payload).length === 0) {
      toast.error('Seleziona almeno un campo da modificare.');
      return;
    }
    setSaving(true);
    try {
      await api('/shirts/bulk', { method: 'POST', body: { action: 'update', ids, fields: payload } });
      toast.success(t('collection.bulkUpdated', { count: ids.length }));
      await queryClient.invalidateQueries();
      onDone();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('collection.editSelected')}
      description={`${t('collection.bulkEmptyFields')} ${ids.length} magliette selezionate.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button onClick={() => void submit()} loading={saving}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label={t('filter.team')} htmlFor={`${idPrefix}-bulk-team`}>
          <SuggestInput
            id={`${idPrefix}-bulk-team`}
            value={fields.team}
            onChange={(value) => setFields((current) => ({ ...current, team: value }))}
            suggestions={(options?.teams ?? []).map((team) => team.name)}
            placeholder={t('common.change')}
          />
        </Field>
        <Field label={t('filter.brand')} htmlFor={`${idPrefix}-bulk-brand`}>
          <SuggestInput
            id={`${idPrefix}-bulk-brand`}
            value={fields.brand}
            onChange={(value) => setFields((current) => ({ ...current, brand: value }))}
            suggestions={(options?.brands ?? []).map((brand) => brand.name)}
            placeholder={t('common.change')}
          />
        </Field>
        <Field label={t('filter.category')} htmlFor={`${idPrefix}-bulk-category`}>
          <Select
            id={`${idPrefix}-bulk-category`}
            value={fields.category}
            onChange={(event) => setFields((current) => ({ ...current, category: event.target.value }))}
          >
            <option value="">{t('common.change')}</option>
            {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('filter.size')} htmlFor={`${idPrefix}-bulk-size`}>
          <Select
            id={`${idPrefix}-bulk-size`}
            value={fields.size}
            onChange={(event) => setFields((current) => ({ ...current, size: event.target.value }))}
          >
            <option value="">{t('common.change')}</option>
            {Object.entries(SIZE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('filter.status')} htmlFor={`${idPrefix}-bulk-status`}>
          <Select
            id={`${idPrefix}-bulk-status`}
            value={fields.status}
            onChange={(event) => setFields((current) => ({ ...current, status: event.target.value }))}
          >
            <option value="">{t('common.change')}</option>
            {Object.entries(STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('filter.authenticity')} htmlFor={`${idPrefix}-bulk-auth`}>
          <Select
            id={`${idPrefix}-bulk-auth`}
            value={fields.authenticity}
            onChange={(event) => setFields((current) => ({ ...current, authenticity: event.target.value }))}
          >
            <option value="">{t('common.change')}</option>
            {Object.entries(AUTHENTICITY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('filter.condition')} htmlFor={`${idPrefix}-bulk-condition`}>
          <Select
            id={`${idPrefix}-bulk-condition`}
            value={fields.condition}
            onChange={(event) => setFields((current) => ({ ...current, condition: event.target.value }))}
          >
            <option value="">{t('common.change')}</option>
            {Object.entries(CONDITION_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('filter.usage')} htmlFor={`${idPrefix}-bulk-usage`}>
          <Select
            id={`${idPrefix}-bulk-usage`}
            value={fields.usage}
            onChange={(event) => setFields((current) => ({ ...current, usage: event.target.value }))}
          >
            <option value="">{t('common.change')}</option>
            {Object.entries(USAGE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('form.favorite')} htmlFor={`${idPrefix}-bulk-favorite`}>
          <Select
            id={`${idPrefix}-bulk-favorite`}
            value={fields.favorite}
            onChange={(event) => setFields((current) => ({ ...current, favorite: event.target.value }))}
          >
            <option value="">{t('common.change')}</option>
            <option value="1">{t('common.yes')}</option>
            <option value="0">{t('common.no')}</option>
          </Select>
        </Field>
        <Field label={t('filter.season')} htmlFor={`${idPrefix}-bulk-season`}>
          <Input
            id={`${idPrefix}-bulk-season`}
            value={fields.season}
            onChange={(event) => setFields((current) => ({ ...current, season: event.target.value }))}
            placeholder={t('common.change')}
            maxLength={30}
          />
        </Field>
        <Field label={t('filter.country')} htmlFor={`${idPrefix}-bulk-country`}>
          <SuggestInput
            id={`${idPrefix}-bulk-country`}
            value={fields.country}
            onChange={(value) => setFields((current) => ({ ...current, country: value }))}
            suggestions={(options?.countries ?? []).map((country) => country.name)}
            placeholder={t('common.change')}
          />
        </Field>
        <Field label={t('filter.league')} htmlFor={`${idPrefix}-bulk-league`}>
          <SuggestInput
            id={`${idPrefix}-bulk-league`}
            value={fields.league}
            onChange={(value) => setFields((current) => ({ ...current, league: value }))}
            suggestions={(options?.leagues ?? []).map((league) => league.name)}
            placeholder={t('common.change')}
          />
        </Field>
        <Field label={t('filter.kitType')} htmlFor={`${idPrefix}-bulk-kit`}>
          <Select
            id={`${idPrefix}-bulk-kit`}
            value={fields.kitType}
            onChange={(event) => setFields((current) => ({ ...current, kitType: event.target.value }))}
          >
            <option value="">{t('common.change')}</option>
            {Object.entries(KIT_TYPE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('filter.version')} htmlFor={`${idPrefix}-bulk-version`}>
          <Select
            id={`${idPrefix}-bulk-version`}
            value={fields.version}
            onChange={(event) => setFields((current) => ({ ...current, version: event.target.value }))}
          >
            <option value="">{t('common.change')}</option>
            {Object.entries(VERSION_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('filter.modelFit')} htmlFor={`${idPrefix}-bulk-modelfit`}>
          <Select
            id={`${idPrefix}-bulk-modelfit`}
            value={fields.modelFit}
            onChange={(event) => setFields((current) => ({ ...current, modelFit: event.target.value }))}
          >
            <option value="">{t('common.change')}</option>
            {Object.entries(MODEL_FIT_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('filter.personalFit')} htmlFor={`${idPrefix}-bulk-personalfit`}>
          <Select
            id={`${idPrefix}-bulk-personalfit`}
            value={fields.personalFit}
            onChange={(event) => setFields((current) => ({ ...current, personalFit: event.target.value }))}
          >
            <option value="">{t('common.change')}</option>
            {Object.entries(PERSONAL_FIT_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('form.customized')} htmlFor={`${idPrefix}-bulk-customized`}>
          <Select
            id={`${idPrefix}-bulk-customized`}
            value={fields.customized}
            onChange={(event) => setFields((current) => ({ ...current, customized: event.target.value }))}
          >
            <option value="">{t('common.change')}</option>
            <option value="1">{t('common.yes')}</option>
            <option value="0">{t('common.no')}</option>
          </Select>
        </Field>
      </div>
      <div className="mt-4 rounded-xl border border-line bg-surface p-3">
        <p className="flex items-center gap-1.5 text-[11px] text-muted">
          <Star className="h-3.5 w-3.5" />I campi lasciati su “{t('common.change')}” restano invariati. Per spostare le
          magliette usa l'azione dedicata.
        </p>
      </div>
    </Modal>
  );
}
