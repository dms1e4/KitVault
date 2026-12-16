import { Link } from 'react-router-dom';
import { ArrowLeft, Shirt } from 'lucide-react';
import { useDocumentTitle } from '@/lib/queries';
import { t } from '@/i18n/it';
import { Brand } from '@/components/layout/Brand';

export default function NotFoundPage() {
  useDocumentTitle(t('error.notFoundTitle'));
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-accent-soft text-accent">
        <Shirt className="h-7 w-7" />
      </div>
      <p className="font-display text-[64px] font-semibold leading-none tracking-[-0.06em] text-line">404</p>
      <h1 className="mt-3 font-display text-2xl font-semibold tracking-tight text-ink">{t('error.notFoundTitle')}</h1>
      <p className="mt-2 max-w-sm text-sm leading-6 text-muted">{t('error.notFoundText')}</p>
      <Link
        to="/"
        className="mt-6 inline-flex h-10 items-center gap-2 rounded-xl bg-accent px-4 text-sm font-medium text-accent-ink"
      >
        <ArrowLeft className="h-4 w-4" /> {t('error.backHome')}
      </Link>
      <div className="mt-10 opacity-40">
        <Brand />
      </div>
    </div>
  );
}
