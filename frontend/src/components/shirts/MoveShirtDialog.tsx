import { useEffect, useState } from 'react';
import { MapPin } from 'lucide-react';
import type { LocationDto } from '@kitvault/shared';
import { api } from '@/lib/api';
import { useLocations } from '@/lib/queries';
import { t } from '@/i18n/it';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Field, Select } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toast';
import { useQueryClient } from '@tanstack/react-query';

function optionLabel(location: LocationDto): string {
  return `${'— '.repeat(Math.min(location.depth, 4))}${location.name} (${location.code})`;
}

export function MoveShirtDialog({
  open,
  onClose,
  shirtIds,
  onMoved,
  currentLocationId,
}: {
  open: boolean;
  onClose: () => void;
  shirtIds: number[];
  onMoved?: () => void;
  currentLocationId?: number | null;
}) {
  const { data } = useLocations();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [locationId, setLocationId] = useState<string>('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setLocationId(currentLocationId ? String(currentLocationId) : '');
  }, [open, currentLocationId]);

  const submit = async () => {
    setSaving(true);
    try {
      await api('/locations/move-shirts', {
        method: 'POST',
        body: {
          shirtIds,
          locationId: locationId ? Number(locationId) : null,
          note: shirtIds.length > 1 ? 'Spostamento massivo' : 'Spostamento',
        },
      });
      await queryClient.invalidateQueries();
      toast.success(
        shirtIds.length > 1 ? t('collection.bulkMoved', { count: shirtIds.length }) : t('collection.movedSuccess'),
      );
      onMoved?.();
      onClose();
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
      title={t('collection.moveTitle')}
      description={t('collection.moveText')}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button onClick={() => void submit()} loading={saving} icon={<MapPin className="h-4 w-4" />}>
            {t('common.move')}
          </Button>
        </>
      }
    >
      <Field label={t('collection.selectLocation')} htmlFor="move-location">
        <Select id="move-location" value={locationId} onChange={(event) => setLocationId(event.target.value)}>
          <option value="">{t('collection.noLocation')}</option>
          {(data?.flat ?? []).map((location) => (
            <option key={location.id} value={location.id}>
              {optionLabel(location)}
            </option>
          ))}
        </Select>
      </Field>
      {shirtIds.length === 1 ? (
        <p className="mt-3 text-xs text-muted">
          La maglietta sarà spostata alla nuova posizione e lo storico verrà aggiornato.
        </p>
      ) : null}
      {shirtIds.length > 1 ? (
        <p className="mt-3 text-xs text-muted">
          {shirtIds.length} magliette saranno spostate nella posizione selezionata.
        </p>
      ) : null}
    </Modal>
  );
}
