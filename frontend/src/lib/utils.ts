import clsx, { type ClassValue } from 'clsx';
import { t } from '@/i18n/it';

export function cn(...inputs: ClassValue[]): string {
  return clsx(inputs);
}

const euroFormatter = new Intl.NumberFormat('it-IT', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const compactEuroFormatter = new Intl.NumberFormat('it-IT', {
  style: 'currency',
  currency: 'EUR',
  notation: 'compact',
  maximumFractionDigits: 1,
});

export function formatMoney(cents: number | null | undefined, options?: { compact?: boolean }): string {
  if (cents === null || cents === undefined) return '—';
  const value = cents / 100;
  return options?.compact ? compactEuroFormatter.format(value) : euroFormatter.format(value);
}

export function formatMoneyOrMissing(cents: number | null | undefined): string {
  return cents === null || cents === undefined ? t('common.noValue') : formatMoney(cents);
}

export function formatMoneyInput(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return '';
  return (cents / 100).toFixed(2).replace('.', ',');
}

export function parseMoneyInput(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  let raw = trimmed.replace(/\s/g, '').replace('€', '');
  if (!raw) return null;
  const lastComma = raw.lastIndexOf(',');
  const lastDot = raw.lastIndexOf('.');
  if (lastComma >= 0 && lastDot >= 0) {
    if (lastComma > lastDot) raw = raw.replace(/\./g, '').replace(',', '.');
    else raw = raw.replace(/,/g, '');
  } else if (lastComma >= 0) {
    raw = raw.replace(/\./g, '').replace(/,/g, '.');
    const parts = raw.split('.');
    if (parts.length > 2) raw = `${parts.slice(0, -1).join('')}.${parts[parts.length - 1]}`;
  } else if ((raw.match(/\./g) ?? []).length > 1) {
    const parts = raw.split('.');
    raw = `${parts.slice(0, -1).join('')}.${parts[parts.length - 1]}`;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.round(parsed * 100);
}

const dateFormatter = new Intl.DateTimeFormat('it-IT', { day: '2-digit', month: 'short', year: 'numeric' });
const dateLongFormatter = new Intl.DateTimeFormat('it-IT', { day: '2-digit', month: 'long', year: 'numeric' });
const dateTimeFormatter = new Intl.DateTimeFormat('it-IT', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});
const monthFormatter = new Intl.DateTimeFormat('it-IT', { month: 'short', year: '2-digit' });
const monthLongFormatter = new Intl.DateTimeFormat('it-IT', { month: 'long', year: 'numeric' });

function toDate(value: string): Date | null {
  if (!value) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split('-').map(Number);
    return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = toDate(value);
  return date ? dateFormatter.format(date) : '—';
}

export function formatDateLong(value: string | null | undefined): string {
  if (!value) return '—';
  const date = toDate(value);
  return date ? dateLongFormatter.format(date) : '—';
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const date = toDate(value);
  return date ? dateTimeFormatter.format(date) : '—';
}

export function formatMonth(value: string): string {
  const [y, m] = value.split('-').map(Number);
  if (!y || !m) return value;
  return monthFormatter.format(new Date(y, m - 1, 1));
}

export function formatMonthLong(value: string): string {
  const [y, m] = value.split('-').map(Number);
  if (!y || !m) return value;
  return monthLongFormatter.format(new Date(y, m - 1, 1));
}

export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return `${new Intl.NumberFormat('it-IT', { maximumFractionDigits: 1 }).format(value)}%`;
}

export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return new Intl.NumberFormat('it-IT').format(value);
}

export function formatMeasure(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return `${new Intl.NumberFormat('it-IT', { maximumFractionDigits: 1 }).format(value)} cm`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

export function pluralize(count: number, singular: string, plural: string): string {
  return count === 1 ? singular : plural;
}

export function initials(value: string | null | undefined): string {
  if (!value) return '?';
  return value
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function scoreTeam(team: string | null | undefined): string {
  return team?.trim() || t('collection.unknownTeam');
}

export function imageUrl(url: string | null | undefined): string | undefined {
  return url || undefined;
}

export function downloadByAnchor(url: string): void {
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function slugifyName(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}
