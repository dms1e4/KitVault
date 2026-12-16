import { useEffect, useState } from 'react';
import type { LocationDto } from '@kitvault/shared';
import { LOCATION_TYPE_LABELS } from '@kitvault/shared';
import { api } from '@/lib/api';
import { useToast } from '@/components/ui/Toast';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { t } from '@/i18n/it';
import { useQueryClient } from '@tanstack/react-query';

export function LocationFormModal({
  open,
  onClose,
  flat,
  editing,
  defaultParentId,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  flat: LocationDto[];
  editing?: LocationDto | null;
  defaultParentId?: number | null;
  onSaved?: (location: LocationDto) => void;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [parentId, setParentId] = useState('');
  const [type, setType] = useState('other');
  const [description, setDescription] = useState('');
  const [capacity, setCapacity] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(editing?.name ?? '');
    setCode(editing?.code ?? '');
    setParentId(String(editing?.parentId ?? defaultParentId ?? ''));
    setType(editing?.type ?? 'other');
    setDescription(editing?.description ?? '');
    setCapacity(editing?.capacity !== null && editing?.capacity !== undefined ? String(editing.capacity) : '');
    setError(null);
  }, [open, editing, defaultParentId]);

  const excluded = new Set<number>();
  if (editing) {
    excluded.add(editing.id);
    const walk = (parentId: number) => {
      for (const child of flat.filter((item) => item.parentId === parentId)) {
        excluded.add(child.id);
        walk(child.id);
      }
    };
    walk(editing.id);
  }
  const options = flat.filter((item) => !excluded.has(item.id));

  const submit = async () => {
    if (!name.trim()) {
      setError('Il nome è obbligatorio.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const body = {
        name: name.trim(),
        code: code.trim() || undefined,
        parentId: parentId ? Number(parentId) : null,
        type,
        description: description.trim() || null,
        capacity: capacity.trim() ? Number(capacity) : null,
      };
      const saved = editing
        ? await api<LocationDto>(`/locations/${editing.id}`, { method: 'PATCH', body })
        : await api<LocationDto>('/locations', { method: 'POST', body });
      await queryClient.invalidateQueries();
      toast.success(editing ? t('locations.updated') : t('locations.created'));
      onSaved?.(saved);
      onClose();
    } catch (submitError) {
      setError((submitError as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? t('locations.edit') : t('locations.add')}
      description="Rappresenta un mobile o una sua parte. Puoi annidare ripiani, cassetti e contenitori."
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
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('locations.name')} htmlFor="loc-name">
            <Input
              id="loc-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t('locations.namePlaceholder')}
              maxLength={120}
              autoFocus
            />
          </Field>
          <Field label={t('locations.type')} htmlFor="loc-type">
            <Select id="loc-type" value={type} onChange={(event) => setType(event.target.value)}>
              {Object.entries(LOCATION_TYPE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field
          label={t('locations.parent')}
          htmlFor="loc-parent"
          hint="La gerarchia può essere profonda quanto vuoi. I cicli sono bloccati."
        >
          <Select id="loc-parent" value={parentId} onChange={(event) => setParentId(event.target.value)}>
            <option value="">{t('locations.noParent')}</option>
            {options.map((item) => (
              <option key={item.id} value={item.id}>
                {'— '.repeat(Math.min(item.depth, 4))}
                {item.name} ({item.code})
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('locations.code')} htmlFor="loc-code" hint={t('locations.codeHint')}>
            <Input
              id="loc-code"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              placeholder="CASSETTO-01"
              maxLength={40}
            />
          </Field>
          <Field label={t('locations.capacity')} htmlFor="loc-capacity" hint={t('locations.capacityHint')}>
            <Input
              id="loc-capacity"
              inputMode="numeric"
              value={capacity}
              onChange={(event) => setCapacity(event.target.value.replace(/\D/g, ''))}
              placeholder="20"
            />
          </Field>
        </div>
        <Field label={t('locations.description')} htmlFor="loc-description" optional>
          <Textarea
            id="loc-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            rows={3}
            maxLength={1000}
          />
        </Field>
        {error ? (
          <p className="rounded-xl border border-danger/20 bg-danger/5 px-3 py-2 text-xs text-danger" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
