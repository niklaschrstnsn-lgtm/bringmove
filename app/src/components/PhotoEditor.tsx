/* Foto eines Inserats bearbeiten: drehen, zuschneiden (Seitenverhältnis + Ausschnitt), als Titelbild, verschieben, entfernen */
import { useRef, useState } from 'react';
import { ActivityIndicator, Image, View } from 'react-native';
import { Button, ChoiceChips, Sheet, T } from '@/components/ui';
import { C } from '@/lib/theme';
import { ASPECTS, NO_EDIT, renderPhoto, type Edit } from '@/lib/photos';

export type EditablePhoto = { id?: string; uri: string; src: string; edit: Edit };

const SHIFT_LABEL: Record<string, [string, string, string]> = {
  wide: ['Links', 'Mitte', 'Rechts'], tall: ['Oben', 'Mitte', 'Unten'],
};

export function PhotoEditor({ photo, index, count, onClose, onApply, onCover, onMove, onRemove }: {
  photo: EditablePhoto | null; index: number; count: number; onClose: () => void;
  onApply: (edit: Edit, previewUri: string) => Promise<void>; onCover: () => void; onMove: (dir: -1 | 1) => void; onRemove: () => void;
}) {
  const [edit, setEdit] = useState<Edit>(photo?.edit ?? NO_EDIT);
  const [preview, setPreview] = useState<string | null>(photo?.uri ?? null);
  const [working, setWorking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const latest = useRef(0);
  const changed = !!photo && JSON.stringify(edit) !== JSON.stringify(photo.edit);

  if (!photo) return null;
  // Vorschau neu berechnen, sobald sich die Bearbeitung ändert (nur das Ergebnis der letzten Änderung zählt)
  const set = (p: Partial<Edit>) => {
    const next = { ...edit, ...p }, n = ++latest.current;
    setEdit(next); setWorking(true); setFailed(false);
    const same = JSON.stringify(next) === JSON.stringify(photo.edit);
    (same ? Promise.resolve(photo.uri) : renderPhoto(photo.src, next))
      .then(u => { if (n === latest.current) setPreview(u); })
      .catch(() => { if (n === latest.current) setFailed(true); })
      .finally(() => { if (n === latest.current) setWorking(false); });
  };
  // Ausschnitt: bei Hochformat-Zuschnitt aus Querformat links/rechts, sonst oben/unten (grobe Annahme reicht für die Beschriftung)
  const labels = edit.aspect === '3:4' || edit.aspect === '1:1' ? SHIFT_LABEL.wide : SHIFT_LABEL.tall;
  async function apply() {
    if (!changed) { onClose(); return; }
    setSaving(true);
    try { await onApply(edit, preview ?? photo!.uri); onClose(); } finally { setSaving(false); }
  }
  return (
    <Sheet visible onClose={onClose} title={`Foto ${index + 1} von ${count}`}
      actions={<>
        <Button label={changed ? 'Übernehmen' : 'Fertig'} onPress={apply} loading={saving} disabled={working || failed} />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button small kind="outline" label="← Nach vorne" onPress={() => onMove(-1)} disabled={index === 0} style={{ flex: 1 }} />
          <Button small kind="outline" label="Nach hinten →" onPress={() => onMove(1)} disabled={index === count - 1} style={{ flex: 1 }} />
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button small kind="outline" label="Als Titelbild" onPress={onCover} disabled={index === 0} style={{ flex: 1 }} />
          <Button small kind="outline" label="Foto entfernen" onPress={onRemove} style={{ flex: 1 }} />
        </View>
      </>}>
      <View style={{ height: 240, borderRadius: 14, overflow: 'hidden', backgroundColor: C.soft2, alignItems: 'center', justifyContent: 'center' }}>
        {preview && <Image source={{ uri: preview }} style={{ width: '100%', height: '100%' }} resizeMode="contain" accessibilityLabel="Vorschau" />}
        {working && <View style={{ position: 'absolute' }}><ActivityIndicator color={C.blue} /></View>}
      </View>
      {failed && <T size={13} color={C.red}>Dieses Foto lässt sich hier nicht bearbeiten. Du kannst es trotzdem verwenden.</T>}
      <Button kind="outline" label="Drehen ↻" onPress={() => set({ rotate: (edit.rotate + 90) % 360 })} />
      <T w="bold" size={15} color={C.navy}>Zuschneiden</T>
      <ChoiceChips options={ASPECTS} value={edit.aspect} onChange={aspect => set({ aspect, shift: 0 })} />
      {edit.aspect !== 'original' && <>
        <T size={13} color={C.muted}>Ausschnitt</T>
        <ChoiceChips options={[{ value: -1, label: labels[0] }, { value: 0, label: labels[1] }, { value: 1, label: labels[2] }]} value={edit.shift} onChange={v => set({ shift: v as -1 | 0 | 1 })} />
      </>}
    </Sheet>
  );
}
