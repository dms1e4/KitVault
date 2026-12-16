import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  BadgeCheck,
  MapPin,
  Plus,
  Ruler,
  Save,
  Shirt,
  Sparkles,
  StickyNote,
  Wallet,
  Zap,
} from 'lucide-react';
import type { DuplicateWarning, ShirtDetail, ShirtWriteInput } from '@kitvault/shared';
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
import { Button } from '@/components/ui/Button';
import { Field, Input, Select, Textarea, Toggle, Checkbox } from '@/components/ui/Field';
import { TagInput, SuggestInput } from '@/components/ui/TagInput';
import { useToast } from '@/components/ui/Toast';
import { DetailSkeleton, ErrorState } from '@/components/ui/Feedback';
import { useDocumentTitle, useLocations, useOptions, useShirt } from '@/lib/queries';
import { api, apiErrorMessage } from '@/lib/api';
import { parseMoneyInput } from '@/lib/utils';
import { t } from '@/i18n/it';
import { useQueryClient } from '@tanstack/react-query';

interface FormState {
  team: string;
  category: string;
  country: string;
  league: string;
  season: string;
  kitType: string;
  brand: string;
  size: string;
  sizeCustom: string;
  modelFit: string;
  personalFit: string;
  chestWidthCm: string;
  lengthCm: string;
  customized: string;
  playerName: string;
  number: string;
  sponsor: string;
  authenticity: string;
  version: string;
  productCode: string;
  condition: string;
  tagsPresent: string;
  purchasePrice: string;
  estimatedValue: string;
  purchaseDate: string;
  source: string;
  usage: string;
  favorite: boolean;
  status: string;
  locationId: string;
  tags: string[];
  patches: string[];
  notes: string;
}

const initialState: FormState = {
  team: '',
  category: '',
  country: '',
  league: '',
  season: '',
  kitType: '',
  brand: '',
  size: '',
  sizeCustom: '',
  modelFit: '',
  personalFit: '',
  chestWidthCm: '',
  lengthCm: '',
  customized: '',
  playerName: '',
  number: '',
  sponsor: '',
  authenticity: '',
  version: '',
  productCode: '',
  condition: '',
  tagsPresent: '',
  purchasePrice: '',
  estimatedValue: '',
  purchaseDate: '',
  source: '',
  usage: '',
  favorite: false,
  status: 'in_collection',
  locationId: '',
  tags: [],
  patches: [],
  notes: '',
};

const COMMON_FIELDS: (keyof FormState)[] = [
  'team',
  'category',
  'country',
  'league',
  'brand',
  'size',
  'sizeCustom',
  'modelFit',
  'locationId',
  'authenticity',
  'condition',
  'source',
  'usage',
  'status',
];

function triState(value: boolean | null | undefined): string {
  if (value === true) return '1';
  if (value === false) return '0';
  return '';
}

function triBool(value: string): boolean | null {
  if (value === '1') return true;
  if (value === '0') return false;
  return null;
}

function numberValue(value: number | null | undefined): string {
  if (value === null || value === undefined) return '';
  return String(value).replace('.', ',');
}

function parseMeasure(value: string): { value: number | null; error?: string } {
  const trimmed = value.trim();
  if (!trimmed) return { value: null };
  const parsed = Number(trimmed.replace(',', '.'));
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 300) {
    return { value: null, error: 'Inserisci una misura valida in centimetri.' };
  }
  return { value: parsed };
}

function formFromShirt(shirt: ShirtDetail): FormState {
  return {
    team: shirt.team ?? '',
    category: shirt.category ?? '',
    country: shirt.country ?? '',
    league: shirt.league ?? '',
    season: shirt.season ?? '',
    kitType: shirt.kitType ?? '',
    brand: shirt.brand ?? '',
    size: shirt.size ?? '',
    sizeCustom: shirt.sizeCustom ?? '',
    modelFit: shirt.modelFit ?? '',
    personalFit: shirt.personalFit ?? '',
    chestWidthCm: numberValue(shirt.chestWidthCm),
    lengthCm: numberValue(shirt.lengthCm),
    customized: triState(shirt.customized),
    playerName: shirt.playerName ?? '',
    number: shirt.number ?? '',
    sponsor: shirt.sponsor ?? '',
    authenticity: shirt.authenticity ?? '',
    version: shirt.version ?? '',
    productCode: shirt.productCode ?? '',
    condition: shirt.condition ?? '',
    tagsPresent: triState(shirt.tagsPresent),
    purchasePrice:
      shirt.purchasePriceCents !== null ? (shirt.purchasePriceCents / 100).toFixed(2).replace('.', ',') : '',
    estimatedValue:
      shirt.estimatedValueCents !== null ? (shirt.estimatedValueCents / 100).toFixed(2).replace('.', ',') : '',
    purchaseDate: shirt.purchaseDate ?? '',
    source: shirt.source ?? '',
    usage: shirt.usage ?? '',
    favorite: shirt.favorite,
    status: shirt.status,
    locationId: shirt.location?.id ? String(shirt.location.id) : '',
    tags: shirt.tags,
    patches: shirt.patches,
    notes: shirt.notes ?? '',
  };
}

function buildPayload(form: FormState): { payload: ShirtWriteInput; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const chest = parseMeasure(form.chestWidthCm);
  const length = parseMeasure(form.lengthCm);
  if (chest.error) errors.chestWidthCm = chest.error;
  if (length.error) errors.lengthCm = length.error;
  const price = form.purchasePrice.trim() ? parseMoneyInput(form.purchasePrice) : null;
  if (form.purchasePrice.trim() && price === null) errors.purchasePrice = 'Inserisci un importo valido.';
  const value = form.estimatedValue.trim() ? parseMoneyInput(form.estimatedValue) : null;
  if (form.estimatedValue.trim() && value === null) errors.estimatedValue = 'Inserisci un importo valido.';

  const payload: ShirtWriteInput = {
    team: form.team.trim() || null,
    category: (form.category || null) as ShirtWriteInput['category'],
    country: form.country.trim() || null,
    league: form.league.trim() || null,
    season: form.season.trim() || null,
    kitType: (form.kitType || null) as ShirtWriteInput['kitType'],
    brand: form.brand.trim() || null,
    size: (form.size || null) as ShirtWriteInput['size'],
    sizeCustom: form.size === 'custom' ? form.sizeCustom.trim() || null : null,
    modelFit: (form.modelFit || null) as ShirtWriteInput['modelFit'],
    personalFit: (form.personalFit || null) as ShirtWriteInput['personalFit'],
    chestWidthCm: chest.value,
    lengthCm: length.value,
    customized: triBool(form.customized),
    playerName: form.playerName.trim() || null,
    number: form.number.trim() || null,
    sponsor: form.sponsor.trim() || null,
    patches: form.patches,
    authenticity: (form.authenticity || null) as ShirtWriteInput['authenticity'],
    version: (form.version || null) as ShirtWriteInput['version'],
    productCode: form.productCode.trim() || null,
    condition: (form.condition || null) as ShirtWriteInput['condition'],
    tagsPresent: triBool(form.tagsPresent),
    purchasePriceCents: price,
    estimatedValueCents: value,
    purchaseDate: form.purchaseDate || null,
    source: form.source.trim() || null,
    usage: (form.usage || null) as ShirtWriteInput['usage'],
    favorite: form.favorite,
    status: (form.status || 'in_collection') as ShirtWriteInput['status'],
    locationId: form.locationId ? Number(form.locationId) : null,
    tags: form.tags,
    notes: form.notes.trim() || null,
  };
  return { payload, errors };
}

function Section({
  title,
  description,
  icon,
  children,
  id,
}: {
  title: string;
  description?: string;
  icon: ReactNode;
  children: ReactNode;
  id: string;
}) {
  return (
    <section id={id} className="card p-5 sm:p-6">
      <div className="mb-5 flex items-start gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
          {icon}
        </span>
        <div>
          <h2 className="section-title">{title}</h2>
          {description ? <p className="mt-0.5 text-xs leading-5 text-muted">{description}</p> : null}
        </div>
      </div>
      {children}
    </section>
  );
}

function TriSelect({
  label,
  htmlFor,
  value,
  onChange,
  yesLabel = t('common.yes'),
  noLabel = t('common.no'),
}: {
  label: string;
  htmlFor: string;
  value: string;
  onChange: (value: string) => void;
  yesLabel?: string;
  noLabel?: string;
}) {
  return (
    <Field label={label} htmlFor={htmlFor}>
      <Select id={htmlFor} value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">{t('common.yesNoUnknown')}</option>
        <option value="1">{yesLabel}</option>
        <option value="0">{noLabel}</option>
      </Select>
    </Field>
  );
}

export function ShirtFormPage({ mode }: { mode: 'create' | 'edit' }) {
  const params = useParams();
  const shirtId = mode === 'edit' ? params.id : undefined;
  const shirt = useShirt(shirtId);
  const options = useOptions();
  const locations = useLocations();
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<FormState>(initialState);
  const [quick, setQuick] = useState(mode === 'create');
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [duplicates, setDuplicates] = useState<DuplicateWarning[]>([]);
  const [lastSaved, setLastSaved] = useState<string | null>(null);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [keepCommon, setKeepCommon] = useState(true);
  const initializedShirt = useRef<string | null>(null);

  useDocumentTitle(mode === 'edit' ? t('form.editTitle') : t('form.newTitle'));

  useEffect(() => {
    if (mode !== 'edit' || !shirt.data) return;
    if (initializedShirt.current === String(shirt.data.id)) return;
    initializedShirt.current = String(shirt.data.id);
    setForm(formFromShirt(shirt.data));
  }, [mode, shirt.data]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const datalists = useMemo(
    () => ({
      teams: (options.data?.teams ?? []).map((item) => item.name),
      countries: (options.data?.countries ?? []).map((item) => item.name),
      leagues: (options.data?.leagues ?? []).map((item) => item.name),
      brands: (options.data?.brands ?? []).map((item) => item.name),
      seasons: options.data?.seasons ?? [],
      tags: (options.data?.tags ?? []).map((item) => item.name),
      patches: (options.data?.patches ?? []).map((item) => item.name),
    }),
    [options.data],
  );

  const resetForNext = () => {
    setForm((current) => {
      const next: FormState = { ...initialState };
      if (keepCommon) {
        for (const key of COMMON_FIELDS) {
          // @ts-expect-error chiavi omogenee del form
          next[key] = current[key];
        }
      }
      return next;
    });
    setDuplicates([]);
    setErrors({});
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const submit = async (stay: boolean) => {
    setGlobalError(null);
    const { payload, errors: validationErrors } = buildPayload(form);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      setGlobalError(t('form.validationError'));
      return;
    }
    setSaving(true);
    try {
      if (mode === 'edit' && shirtId) {
        const response = await api<{ shirt: ShirtDetail; duplicates: DuplicateWarning[] }>(`/shirts/${shirtId}`, {
          method: 'PATCH',
          body: payload,
        });
        toast.success(t('form.saved'));
        await queryClient.invalidateQueries();
        if (response.duplicates.length > 0) {
          toast.toast(
            `Possibili duplicati: ${response.duplicates.map((item) => item.shirt.code).join(', ')}`,
            'warning',
          );
        }
        navigate(`/collezione/${shirtId}`);
      } else {
        const response = await api<{ shirt: ShirtDetail; duplicates: DuplicateWarning[] }>('/shirts', {
          method: 'POST',
          body: payload,
        });
        await queryClient.invalidateQueries();
        setLastSaved(response.shirt.code);
        if (stay) {
          toast.success(t('form.savedNext'));
          resetForNext();
          setDuplicates(response.duplicates);
        } else {
          toast.success(`${t('form.saved')} ${response.shirt.code}`);
          navigate(`/collezione/${response.shirt.id}`);
        }
      }
    } catch (error) {
      setGlobalError(apiErrorMessage(error));
      toast.error(apiErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  if (mode === 'edit' && shirt.isLoading) return <DetailSkeleton />;
  if (mode === 'edit' && (shirt.isError || !shirt.data)) {
    return <ErrorState message={(shirt.error as Error | null)?.message} onRetry={() => void shirt.refetch()} />;
  }

  const formTitle = mode === 'edit' ? t('form.editTitle') : t('form.newTitle');
  const canKeep = mode === 'create';

  return (
    <div className="animate-fade-in">
      <PageHeader
        title={formTitle}
        subtitle={
          mode === 'edit' && shirt.data ? t('form.editSubtitle', { code: shirt.data.code }) : t('form.newSubtitle')
        }
        backTo={mode === 'edit' && shirtId ? `/collezione/${shirtId}` : '/collezione'}
        backLabel={mode === 'edit' ? 'Scheda maglietta' : 'Collezione'}
        actions={
          mode === 'create' ? (
            <Button
              variant={quick ? 'subtle' : 'secondary'}
              onClick={() => setQuick((value) => !value)}
              aria-pressed={quick}
              icon={<Zap className="h-4 w-4" />}
            >
              {quick ? 'Mostra tutti i campi' : t('form.quickMode')}
            </Button>
          ) : undefined
        }
      />

      {quick ? (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-accent/20 bg-accent-soft/50 px-4 py-3 text-xs leading-5 text-accent">
          <Zap className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {t('form.quickModeHint')}
        </div>
      ) : null}

      {lastSaved ? (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-accent/20 bg-accent-soft/40 px-4 py-3 text-xs text-accent">
          <span>
            Ultima scheda salvata: <strong className="font-mono">{lastSaved}</strong>. {t('form.consecutiveHint')}
          </span>
          <button type="button" onClick={() => setLastSaved(null)} className="text-[10px] underline">
            {t('common.close')}
          </button>
        </div>
      ) : null}

      {duplicates.length > 0 ? (
        <div className="mb-4 rounded-xl border border-warning/25 bg-warning/5 p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-warning">
            <AlertTriangle className="h-4 w-4" />
            {t('form.duplicatesTitle')}
          </div>
          <p className="mt-1 text-[11px] leading-5 text-muted">{t('form.duplicatesText')}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {duplicates.map((duplicate) => (
              <Link
                key={duplicate.shirt.id}
                to={`/collezione/${duplicate.shirt.id}`}
                className="rounded-lg border border-line bg-card px-2 py-1 text-[10px] font-medium text-ink hover:border-accent/40"
              >
                {duplicate.shirt.code} · {duplicate.shirt.team ?? t('collection.unknownTeam')} ·{' '}
                {duplicate.reasons.join(', ')}
              </Link>
            ))}
          </div>
        </div>
      ) : null}

      {globalError ? (
        <div
          className="mb-4 rounded-xl border border-danger/20 bg-danger/5 px-4 py-3 text-xs leading-5 text-danger"
          role="alert"
        >
          {globalError}
        </div>
      ) : null}

      <form
        id="shirt-form"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          void submit(false);
        }}
        className="space-y-4"
      >
        <Section
          id="sport"
          title={t('form.personalInfo')}
          description="Squadra, stagione e maglia. Anche solo il nome della squadra è sufficiente per iniziare."
          icon={<Shirt className="h-4 w-4" />}
        >
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label={t('form.team')} htmlFor="form-team">
              <SuggestInput
                id="form-team"
                value={form.team}
                onChange={(value) => set('team', value)}
                suggestions={datalists.teams}
                placeholder={t('form.teamPlaceholder')}
              />
            </Field>
            <Field label={t('filter.category')} htmlFor="form-category">
              <Select
                id="form-category"
                value={form.category}
                onChange={(event) => set('category', event.target.value)}
              >
                <option value="">{t('common.yesNoUnknown')}</option>
                {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t('filter.season')} htmlFor="form-season">
              <SuggestInput
                id="form-season"
                value={form.season}
                onChange={(value) => set('season', value)}
                suggestions={datalists.seasons}
                placeholder={t('form.seasonPlaceholder')}
              />
            </Field>
            {!quick ? (
              <>
                <Field label={t('filter.country')} htmlFor="form-country">
                  <SuggestInput
                    id="form-country"
                    value={form.country}
                    onChange={(value) => set('country', value)}
                    suggestions={datalists.countries}
                    placeholder="Italia"
                  />
                </Field>
                <Field label={t('filter.league')} htmlFor="form-league">
                  <SuggestInput
                    id="form-league"
                    value={form.league}
                    onChange={(value) => set('league', value)}
                    suggestions={datalists.leagues}
                    placeholder="Serie A"
                  />
                </Field>
              </>
            ) : null}
            <Field label={t('filter.kitType')} htmlFor="form-kittype">
              <Select id="form-kittype" value={form.kitType} onChange={(event) => set('kitType', event.target.value)}>
                <option value="">{t('common.yesNoUnknown')}</option>
                {Object.entries(KIT_TYPE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t('filter.brand')} htmlFor="form-brand">
              <SuggestInput
                id="form-brand"
                value={form.brand}
                onChange={(value) => set('brand', value)}
                suggestions={datalists.brands}
                placeholder="Nike"
              />
            </Field>
            <Field label={t('filter.size')} htmlFor="form-size">
              <Select id="form-size" value={form.size} onChange={(event) => set('size', event.target.value)}>
                <option value="">{t('common.yesNoUnknown')}</option>
                {Object.entries(SIZE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
            {form.size === 'custom' ? (
              <Field label={t('form.sizeCustom')} htmlFor="form-sizecustom">
                <Input
                  id="form-sizecustom"
                  value={form.sizeCustom}
                  onChange={(event) => set('sizeCustom', event.target.value)}
                  maxLength={40}
                />
              </Field>
            ) : null}
            <Field label={t('form.playerName')} htmlFor="form-player" optional>
              <Input
                id="form-player"
                value={form.playerName}
                onChange={(event) => set('playerName', event.target.value)}
                maxLength={120}
              />
            </Field>
            <Field label={t('form.number')} htmlFor="form-number" optional>
              <Input
                id="form-number"
                inputMode="numeric"
                value={form.number}
                onChange={(event) => set('number', event.target.value)}
                maxLength={10}
              />
            </Field>
            {!quick ? (
              <>
                <div className="sm:col-span-2 lg:col-span-3">
                  <Field label={t('form.patches')} htmlFor="form-patches" hint={t('form.patchesHint')}>
                    <TagInput
                      id="form-patches"
                      value={form.patches}
                      onChange={(value) => set('patches', value)}
                      suggestions={datalists.patches}
                      placeholder="Champions League, Scudetto…"
                      max={20}
                    />
                  </Field>
                </div>
              </>
            ) : null}
            {!quick ? (
              <Field label={t('form.sponsor')} htmlFor="form-sponsor" optional>
                <Input
                  id="form-sponsor"
                  value={form.sponsor}
                  onChange={(event) => set('sponsor', event.target.value)}
                  maxLength={120}
                />
              </Field>
            ) : null}
          </div>
        </Section>

        <Section
          id="authenticity"
          title={t('form.authenticityInfo')}
          description={t('form.authenticityNote')}
          icon={<BadgeCheck className="h-4 w-4" />}
        >
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label={t('form.authenticity')} htmlFor="form-auth">
              <Select
                id="form-auth"
                value={form.authenticity}
                onChange={(event) => set('authenticity', event.target.value)}
              >
                <option value="">{t('common.yesNoUnknown')}</option>
                {Object.entries(AUTHENTICITY_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
            {!quick ? (
              <Field label={t('form.version')} htmlFor="form-version">
                <Select id="form-version" value={form.version} onChange={(event) => set('version', event.target.value)}>
                  <option value="">{t('common.yesNoUnknown')}</option>
                  {Object.entries(VERSION_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </Select>
              </Field>
            ) : null}
            <Field label={t('form.condition')} htmlFor="form-condition">
              <Select
                id="form-condition"
                value={form.condition}
                onChange={(event) => set('condition', event.target.value)}
              >
                <option value="">{t('common.yesNoUnknown')}</option>
                {Object.entries(CONDITION_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
            {!quick ? (
              <>
                <Field label={t('form.productCode')} htmlFor="form-product" optional>
                  <Input
                    id="form-product"
                    value={form.productCode}
                    onChange={(event) => set('productCode', event.target.value)}
                    maxLength={80}
                  />
                </Field>
                <TriSelect
                  label={t('form.tagsPresent')}
                  htmlFor="form-tagspresent"
                  value={form.tagsPresent}
                  onChange={(value) => set('tagsPresent', value)}
                />
              </>
            ) : null}
          </div>
        </Section>

        {!quick ? (
          <Section
            id="fit"
            title={t('form.fitInfo')}
            icon={<Ruler className="h-4 w-4" />}
            description="Le misure reali aiutano a confrontare maglie di stagioni diverse."
          >
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field label={t('filter.modelFit')} htmlFor="form-modelfit">
                <Select
                  id="form-modelfit"
                  value={form.modelFit}
                  onChange={(event) => set('modelFit', event.target.value)}
                >
                  <option value="">{t('common.yesNoUnknown')}</option>
                  {Object.entries(MODEL_FIT_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t('filter.personalFit')} htmlFor="form-personalfit">
                <Select
                  id="form-personalfit"
                  value={form.personalFit}
                  onChange={(event) => set('personalFit', event.target.value)}
                >
                  <option value="">{t('common.yesNoUnknown')}</option>
                  {Object.entries(PERSONAL_FIT_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </Select>
              </Field>
              <TriSelect
                label={t('form.customized')}
                htmlFor="form-customized"
                value={form.customized}
                onChange={(value) => set('customized', value)}
              />
              <Field label={t('form.chestWidth')} htmlFor="form-chest" error={errors.chestWidthCm} optional>
                <Input
                  id="form-chest"
                  inputMode="decimal"
                  value={form.chestWidthCm}
                  onChange={(event) => set('chestWidthCm', event.target.value)}
                  placeholder="55,5"
                />
              </Field>
              <Field label={t('form.length')} htmlFor="form-length" error={errors.lengthCm} optional>
                <Input
                  id="form-length"
                  inputMode="decimal"
                  value={form.lengthCm}
                  onChange={(event) => set('lengthCm', event.target.value)}
                  placeholder="72"
                />
              </Field>
            </div>
          </Section>
        ) : null}

        {!quick ? (
          <Section id="purchase" title={t('form.purchaseInfo')} icon={<Wallet className="h-4 w-4" />}>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field
                label={t('form.purchasePrice')}
                htmlFor="form-price"
                error={errors.purchasePrice}
                hint={t('form.priceHint')}
                optional
              >
                <Input
                  id="form-price"
                  inputMode="decimal"
                  value={form.purchasePrice}
                  onChange={(event) => set('purchasePrice', event.target.value)}
                  placeholder="89,90"
                />
              </Field>
              <Field label={t('form.estimatedValue')} htmlFor="form-value" error={errors.estimatedValue} optional>
                <Input
                  id="form-value"
                  inputMode="decimal"
                  value={form.estimatedValue}
                  onChange={(event) => set('estimatedValue', event.target.value)}
                  placeholder="120,00"
                />
              </Field>
              <Field label={t('form.purchaseDate')} htmlFor="form-purchasedate" optional>
                <Input
                  id="form-purchasedate"
                  type="date"
                  value={form.purchaseDate}
                  onChange={(event) => set('purchaseDate', event.target.value)}
                />
              </Field>
              <Field label={t('form.source')} htmlFor="form-source" optional>
                <Input
                  id="form-source"
                  value={form.source}
                  onChange={(event) => set('source', event.target.value)}
                  placeholder={t('form.sourcePlaceholder')}
                  maxLength={200}
                />
              </Field>
              <Field label={t('form.usage')} htmlFor="form-usage">
                <Select id="form-usage" value={form.usage} onChange={(event) => set('usage', event.target.value)}>
                  <option value="">{t('common.yesNoUnknown')}</option>
                  {Object.entries(USAGE_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          </Section>
        ) : null}

        <Section id="organization" title={t('form.organizationInfo')} icon={<MapPin className="h-4 w-4" />}>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label={t('form.status')} htmlFor="form-status">
              <Select id="form-status" value={form.status} onChange={(event) => set('status', event.target.value)}>
                {Object.entries(STATUS_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t('form.location')} htmlFor="form-location">
              <Select
                id="form-location"
                value={form.locationId}
                onChange={(event) => set('locationId', event.target.value)}
              >
                <option value="">{t('form.noLocation')}</option>
                {(locations.data?.flat ?? []).map((location) => (
                  <option key={location.id} value={location.id}>
                    {'— '.repeat(Math.min(location.depth, 3))}
                    {location.name}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="flex items-end pb-2">
              <Toggle checked={form.favorite} onChange={(value) => set('favorite', value)} label={t('form.favorite')} />
            </div>
          </div>
        </Section>

        {!quick ? (
          <Section id="extra" title={t('form.extraInfo')} icon={<StickyNote className="h-4 w-4" />}>
            <div className="space-y-4">
              <Field label={t('form.tags')} htmlFor="form-tags" hint={t('form.tagsHint')}>
                <TagInput
                  id="form-tags"
                  value={form.tags}
                  onChange={(value) => set('tags', value)}
                  suggestions={datalists.tags}
                  placeholder="Vintage, Serie A, Maradona…"
                  max={40}
                />
              </Field>
              <Field label={t('form.notes')} htmlFor="form-notes">
                <Textarea
                  id="form-notes"
                  value={form.notes}
                  onChange={(event) => set('notes', event.target.value)}
                  rows={5}
                  maxLength={5000}
                  placeholder={t('form.notesPlaceholder')}
                />
              </Field>
            </div>
          </Section>
        ) : null}

        {mode === 'create' ? (
          <div className="rounded-xl border border-line bg-card px-4 py-3 text-xs leading-5 text-muted">
            <Sparkles className="mr-1 inline h-3.5 w-3.5 text-accent" />
            {t('form.photosAfterSave')} {t('form.requiredTeamHint')}
          </div>
        ) : null}

        <div className="sticky bottom-[calc(68px+env(safe-area-inset-bottom))] z-20 rounded-2xl border border-line bg-card/95 p-3 shadow-lift backdrop-blur lg:bottom-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2 text-[11px] text-muted">
              {canKeep ? (
                <Checkbox label={t('form.keepFields')} checked={keepCommon} onChange={setKeepCommon} />
              ) : (
                <span>{t('form.editSubtitle', { code: shirt.data?.code ?? '' })}</span>
              )}
            </div>
            <div className="flex items-center justify-end gap-2">
              <Button variant="secondary" onClick={() => navigate(-1)}>
                {t('common.cancel')}
              </Button>
              {mode === 'create' ? (
                <Button
                  variant="secondary"
                  onClick={() => void submit(true)}
                  loading={saving}
                  icon={<Plus className="h-4 w-4" />}
                >
                  {t('common.saveAndAdd')}
                </Button>
              ) : null}
              <Button type="submit" loading={saving} icon={<Save className="h-4 w-4" />}>
                {mode === 'create' ? t('form.saveShirt') : t('common.save')}
              </Button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}

export default function ShirtCreatePage() {
  return <ShirtFormPage mode="create" />;
}

export function ShirtEditPage() {
  return <ShirtFormPage mode="edit" />;
}
