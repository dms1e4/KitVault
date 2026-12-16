import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Download,
  ImagePlus,
  Loader2,
  Maximize,
  RotateCw,
  Star,
  Trash2,
  UploadCloud,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { PhotoDto, PhotoKind, ShirtDetail } from '@kitvault/shared';
import { PHOTO_KIND_LABELS } from '@kitvault/shared';
import { api } from '@/lib/api';
import { useToast } from '@/components/ui/Toast';
import { Button, IconButton } from '@/components/ui/Button';
import { Select } from '@/components/ui/Field';
import { ConfirmDialog } from '@/components/ui/Modal';
import { SmartImage } from '@/components/ui/SmartImage';
import { cn } from '@/lib/utils';
import { t } from '@/i18n/it';
import { useQueryClient } from '@tanstack/react-query';

export function PhotoLightbox({
  photos,
  initialIndex = 0,
  onClose,
  onRotate,
  onDelete,
  onSetPrimary,
  onUpdateKind,
}: {
  photos: PhotoDto[];
  initialIndex?: number;
  onClose: () => void;
  onRotate?: (photo: PhotoDto) => Promise<void> | void;
  onDelete?: (photo: PhotoDto) => void;
  onSetPrimary?: (photo: PhotoDto) => void;
  onUpdateKind?: (photo: PhotoDto, kind: PhotoKind) => void;
}) {
  const [index, setIndex] = useState(Math.min(initialIndex, Math.max(photos.length - 1, 0)));
  const [zoom, setZoom] = useState(1);
  const [rotating, setRotating] = useState(false);
  const photo = photos[index];
  const hasControls = Boolean(onRotate || onDelete || onSetPrimary || onUpdateKind);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowRight') setIndex((current) => Math.min(current + 1, photos.length - 1));
      if (event.key === 'ArrowLeft') setIndex((current) => Math.max(current - 1, 0));
      if (event.key === '+' || event.key === '=') setZoom((current) => Math.min(current + 0.5, 4));
      if (event.key === '-') setZoom((current) => Math.max(current - 0.5, 1));
    };
    document.addEventListener('keydown', handler);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener('keydown', handler);
    };
  }, [onClose, photos.length]);

  useEffect(() => {
    setZoom(1);
  }, [index]);

  if (!photo) return null;

  return createPortal(
    <div className="fixed inset-0 z-[90] flex flex-col bg-black/92 text-white animate-fade-in">
      <div className="flex items-center justify-between gap-3 border-b border-white/10 px-3 py-2.5 safe-top sm:px-5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="rounded-lg bg-white/10 px-2 py-1 font-mono text-[10px]">
            {index + 1} / {photos.length}
          </span>
          <span className="hidden truncate text-xs text-white/60 sm:inline">
            {photo.originalFilename ?? PHOTO_KIND_LABELS[photo.kind]}
          </span>
          {photo.isPrimary ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-300/15 px-2 py-1 text-[10px] text-amber-300">
              <Star className="h-2.5 w-2.5 fill-amber-300" /> {t('photos.primaryBadge')}
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-0.5">
          {hasControls && onRotate ? (
            <IconButton
              label={t('photos.rotate')}
              variant="ghost"
              className="text-white hover:bg-white/10"
              onClick={async () => {
                setRotating(true);
                try {
                  await onRotate(photo);
                } finally {
                  setRotating(false);
                }
              }}
            >
              {rotating ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCw className="h-4 w-4" />}
            </IconButton>
          ) : null}
          {photo.originalUrl ? (
            <a
              href={photo.originalUrl}
              target="_blank"
              rel="noreferrer"
              className="flex h-9 w-9 items-center justify-center rounded-xl text-white hover:bg-white/10"
              title="Apri originale"
              download
            >
              <Download className="h-4 w-4" />
            </a>
          ) : null}
          <IconButton
            label={t('common.close')}
            variant="ghost"
            onClick={onClose}
            className="text-white hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </IconButton>
        </div>
      </div>
      <div className="relative min-h-0 flex-1 overflow-auto">
        <div className="flex min-h-full min-w-full items-center justify-center p-3 sm:p-8">
          <img
            key={photo.displayUrl}
            src={photo.displayUrl}
            alt={photo.originalFilename ?? 'Fotografia maglietta'}
            className="max-h-[calc(100dvh-140px)] max-w-full origin-center object-contain transition-transform duration-200"
            style={{ transform: `scale(${zoom})` }}
          />
        </div>
        {photos.length > 1 ? (
          <>
            <button
              type="button"
              aria-label={t('common.previous')}
              disabled={index === 0}
              onClick={() => setIndex((current) => Math.max(current - 1, 0))}
              className="absolute left-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur transition hover:bg-black/60 disabled:opacity-25 sm:left-4"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              aria-label={t('common.next')}
              disabled={index === photos.length - 1}
              onClick={() => setIndex((current) => Math.min(current + 1, photos.length - 1))}
              className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur transition hover:bg-black/60 disabled:opacity-25 sm:right-4"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-black/50 px-3 py-2.5 safe-bottom sm:px-5">
        <div className="flex items-center gap-1 rounded-xl bg-white/10 p-1">
          <IconButton
            label={t('photos.zoomOut')}
            variant="ghost"
            className="h-8 w-8 text-white hover:bg-white/10"
            onClick={() => setZoom((value) => Math.max(1, value - 0.5))}
            disabled={zoom <= 1}
          >
            <ZoomOut className="h-4 w-4" />
          </IconButton>
          <span className="w-10 text-center text-[11px] tabular-nums text-white/70">{Math.round(zoom * 100)}%</span>
          <IconButton
            label={t('photos.zoomIn')}
            variant="ghost"
            className="h-8 w-8 text-white hover:bg-white/10"
            onClick={() => setZoom((value) => Math.min(4, value + 0.5))}
          >
            <ZoomIn className="h-4 w-4" />
          </IconButton>
          <IconButton
            label={t('photos.resetZoom')}
            variant="ghost"
            className="h-8 w-8 text-white hover:bg-white/10"
            onClick={() => setZoom(1)}
          >
            <Maximize className="h-3.5 w-3.5" />
          </IconButton>
        </div>
        {hasControls ? (
          <div className="flex flex-wrap items-center gap-2">
            {onUpdateKind ? (
              <select
                value={photo.kind}
                onChange={(event) => onUpdateKind(photo, event.target.value as PhotoKind)}
                className="h-8 rounded-lg border border-white/15 bg-white/10 px-2 text-[11px] text-white focus:outline-none"
                aria-label={t('photos.type')}
              >
                {Object.entries(PHOTO_KIND_LABELS).map(([value, label]) => (
                  <option key={value} value={value} className="bg-neutral-900">
                    {label}
                  </option>
                ))}
              </select>
            ) : null}
            {onSetPrimary && !photo.isPrimary ? (
              <Button
                size="xs"
                variant="ghost"
                className="text-white hover:bg-white/10"
                onClick={() => onSetPrimary(photo)}
                icon={<Star className="h-3.5 w-3.5" />}
              >
                {t('photos.setPrimary')}
              </Button>
            ) : null}
            {onDelete ? (
              <Button
                size="xs"
                variant="ghost"
                className="text-red-300 hover:bg-red-500/15"
                onClick={() => onDelete(photo)}
                icon={<Trash2 className="h-3.5 w-3.5" />}
              >
                {t('common.delete')}
              </Button>
            ) : null}
          </div>
        ) : (
          <span className="text-[11px] text-white/40">Scorri o usa le frecce · + / − per lo zoom</span>
        )}
      </div>
    </div>,
    document.body,
  );
}

export function PhotoManager({
  shirt,
  readOnly,
  maxUploadMb = 25,
}: {
  shirt: ShirtDetail;
  readOnly?: boolean;
  maxUploadMb?: number;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [kind, setKind] = useState<PhotoKind>('front');
  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [viewer, setViewer] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PhotoDto | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const photos = shirt.photos;
  const atLimit = photos.length >= 20;

  const invalidate = async () => {
    await queryClient.invalidateQueries();
  };

  const upload = async (files: FileList | File[]) => {
    const list = Array.from(files);
    if (list.length === 0) return;
    if (photos.length + list.length > 20) {
      toast.error(t('photos.limit'));
      return;
    }
    setUploading(list.length);
    let index = 0;
    try {
      for (const file of list) {
        setUploading(list.length - index);
        const formData = new FormData();
        formData.append('file', file);
        formData.append('kind', kind);
        try {
          await api(`/shirts/${shirt.id}/photos`, { method: 'POST', formData });
        } catch (error) {
          toast.error(t('photos.uploadError', { error: (error as Error).message }));
        }
        index += 1;
      }
      await invalidate();
      toast.success(list.length === 1 ? t('photos.uploaded') : `${list.length} fotografie caricate.`);
      if (fileInput.current) fileInput.current.value = '';
      if (cameraInput.current) cameraInput.current.value = '';
    } finally {
      setUploading(0);
    }
  };

  const onFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) void upload(event.target.files);
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragOver(false);
    if (event.dataTransfer.files.length > 0) void upload(event.dataTransfer.files);
  };

  const setPrimary = async (photo: PhotoDto) => {
    try {
      await api(`/photos/${photo.id}`, { method: 'PATCH', body: { isPrimary: true } });
      await invalidate();
      toast.success(t('photos.setPrimary'));
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const rotate = async (photo: PhotoDto) => {
    try {
      await api(`/photos/${photo.id}/rotate`, { method: 'POST' });
      await invalidate();
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const updateKind = async (photo: PhotoDto, nextKind: PhotoKind) => {
    try {
      await api(`/photos/${photo.id}`, { method: 'PATCH', body: { kind: nextKind } });
      await invalidate();
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await api(`/photos/${deleteTarget.id}`, { method: 'DELETE' });
      await invalidate();
      toast.success('Fotografia eliminata.');
      setDeleteTarget(null);
      setViewer(null);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const reorder = async (photo: PhotoDto, direction: -1 | 1) => {
    const index = photos.findIndex((item) => item.id === photo.id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= photos.length) return;
    const ids = photos.map((item) => item.id);
    const moved = ids.splice(index, 1)[0];
    if (!moved) return;
    ids.splice(target, 0, moved);
    try {
      await api(`/shirts/${shirt.id}/photos/reorder`, { method: 'POST', body: { ids } });
      await invalidate();
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="section-title">{t('detail.photos')}</h2>
          <p className="mt-0.5 text-[11px] text-muted">
            {photos.length} {photos.length === 1 ? 'fotografia' : 'fotografie'} ·{' '}
            {t('photos.formats', { size: maxUploadMb })}
          </p>
        </div>
        {!readOnly ? (
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-40">
              <Select
                value={kind}
                onChange={(event) => setKind(event.target.value as PhotoKind)}
                aria-label={t('photos.type')}
                className="h-9 py-1.5 text-xs"
              >
                {Object.entries(PHOTO_KIND_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => cameraInput.current?.click()}
              icon={<Camera className="h-3.5 w-3.5" />}
            >
              {t('photos.camera')}
            </Button>
            <Button size="sm" onClick={() => fileInput.current?.click()} icon={<ImagePlus className="h-3.5 w-3.5" />}>
              {t('photos.upload')}
            </Button>
            <input
              ref={fileInput}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
              multiple
              hidden
              onChange={onFileChange}
            />
            <input
              ref={cameraInput}
              type="file"
              accept="image/*"
              capture="environment"
              hidden
              onChange={onFileChange}
            />
          </div>
        ) : null}
      </div>

      {!readOnly ? (
        <div
          onDragOver={(event) => {
            event.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
          className={cn(
            'mb-4 flex flex-col items-center justify-center rounded-2xl border border-dashed px-5 py-8 text-center transition',
            dragOver ? 'border-accent bg-accent-soft/50' : 'border-line bg-surface/40 hover:border-accent/40',
            atLimit && 'pointer-events-none opacity-50',
          )}
        >
          {uploading > 0 ? (
            <>
              <Loader2 className="h-6 w-6 animate-spin text-accent" />
              <p className="mt-2 text-xs font-medium text-ink">
                {t('photos.saving')} ({uploading})
              </p>
            </>
          ) : (
            <>
              <UploadCloud className="h-6 w-6 text-muted/60" />
              <p className="mt-2 text-xs text-muted">
                {t('photos.drop')}{' '}
                <button
                  type="button"
                  className="font-semibold text-accent underline-offset-2 hover:underline"
                  onClick={() => fileInput.current?.click()}
                >
                  {t('photos.browse')}
                </button>
              </p>
              <p className="mt-1 text-[10px] text-muted/60">
                {atLimit ? t('photos.limit') : 'EXIF, HEIC e orientamento gestiti automaticamente'}
              </p>
            </>
          )}
        </div>
      ) : null}

      {photos.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line px-6 py-8 text-center">
          <ImagePlus className="mx-auto h-6 w-6 text-muted/40" />
          <p className="mt-2 text-sm text-muted">{t('detail.noPhotosText')}</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
          {photos.map((photo, index) => (
            <div key={photo.id} className="group relative overflow-hidden rounded-xl border border-line bg-surface">
              <button
                type="button"
                className="block w-full"
                onClick={() => setViewer(index)}
                aria-label={`${t('photos.viewFull')} ${index + 1}`}
              >
                <SmartImage
                  src={photo.thumbUrl}
                  alt={photo.originalFilename ?? PHOTO_KIND_LABELS[photo.kind]}
                  className="aspect-[4/5] w-full"
                />
              </button>
              <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between p-1.5">
                <span className="rounded bg-black/45 px-1.5 py-0.5 text-[9px] font-medium text-white backdrop-blur-sm">
                  {PHOTO_KIND_LABELS[photo.kind]}
                </span>
                {photo.isPrimary ? (
                  <span className="flex h-5 w-5 items-center justify-center rounded bg-amber-300 text-amber-900">
                    <Star className="h-3 w-3 fill-current" />
                  </span>
                ) : null}
              </div>
              {!readOnly ? (
                <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-0.5 bg-gradient-to-t from-black/70 to-transparent p-1.5 pt-5 opacity-100 sm:opacity-0 sm:transition sm:group-hover:opacity-100">
                  <button
                    type="button"
                    onClick={() => void reorder(photo, -1)}
                    disabled={index === 0}
                    className="flex h-7 w-7 items-center justify-center rounded-md bg-white/15 text-white backdrop-blur hover:bg-white/25 disabled:opacity-30"
                    aria-label={t('photos.moveUp')}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  {!photo.isPrimary ? (
                    <button
                      type="button"
                      onClick={() => void setPrimary(photo)}
                      className="flex h-7 w-7 items-center justify-center rounded-md bg-white/15 text-white backdrop-blur hover:bg-white/25"
                      aria-label={t('photos.setPrimary')}
                    >
                      <Star className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void rotate(photo)}
                    className="flex h-7 w-7 items-center justify-center rounded-md bg-white/15 text-white backdrop-blur hover:bg-white/25"
                    aria-label={t('photos.rotate')}
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(photo)}
                    className="flex h-7 w-7 items-center justify-center rounded-md bg-white/15 text-white backdrop-blur hover:bg-red-500/80"
                    aria-label={t('photos.delete')}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void reorder(photo, 1)}
                    disabled={index === photos.length - 1}
                    className="flex h-7 w-7 items-center justify-center rounded-md bg-white/15 text-white backdrop-blur hover:bg-white/25 disabled:opacity-30"
                    aria-label={t('photos.moveDown')}
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}

      {viewer !== null && photos[viewer] ? (
        <PhotoLightbox
          photos={photos}
          initialIndex={viewer}
          onClose={() => setViewer(null)}
          onRotate={readOnly ? undefined : rotate}
          onDelete={readOnly ? undefined : setDeleteTarget}
          onSetPrimary={readOnly ? undefined : setPrimary}
          onUpdateKind={readOnly ? undefined : updateKind}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
        title={t('photos.delete')}
        description={t('photos.deleteConfirm')}
        confirmLabel={t('common.delete')}
        danger
        loading={busy}
      />
    </div>
  );
}
