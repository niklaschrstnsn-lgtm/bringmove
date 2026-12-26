/* Profilbild mit Kamera-Knopf und Auswahl (Aufnehmen, Mediathek, Entfernen) */
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Avatar, Button, Icon, PhotoBusy, Sheet, T } from '@/components/ui';
import { C } from '@/lib/theme';
import { pickAndUpload, useAction } from '@/lib/hooks';
import { del, post, type Me } from '@/lib/api';

export function AvatarEdit({ me, size = 92, link }: { me: Me; size?: number; /** zusätzlich als Text darunter */ link?: boolean }) {
  const { run } = useAction(), [sheet, setSheet] = useState(false), [photoBusy, setPhotoBusy] = useState(false), label = me.avatarUrl ? 'Profilbild ändern' : 'Profilbild hinzufügen';
  async function changePhoto(source: 'camera' | 'library') {
    setSheet(false);
    try {
      // Fehler beim Hochladen sichtbar machen (früher still verschluckt)
      const up = await run(() => pickAndUpload(source, true, true, false, () => setPhotoBusy(true)));
      if (up) await run(() => post('/me/avatar', { uploadId: up.id }));
    } finally { setPhotoBusy(false); }
  }
  async function removePhoto() {
    setSheet(false); setPhotoBusy(true);
    try { await run(() => del('/me/avatar')); } finally { setPhotoBusy(false); }
  }
  return <View style={{ alignItems: 'center', gap: 6 }}>
    <Pressable disabled={photoBusy} onPress={() => setSheet(true)} accessibilityRole="button" accessibilityLabel={label} style={{ width: size, height: size }}>
      {photoBusy ? <PhotoBusy small={size < 80} style={{ width: size, height: size, borderRadius: size / 2 }} /> : <Avatar initials={me.initials} size={size} uri={me.avatarUrl} />}
      <View style={{ position: 'absolute', right: -2, bottom: -2, width: 34, height: 34, borderRadius: 17, backgroundColor: C.fill, borderWidth: 3, borderColor: C.card, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="camera" size={17} color="#fff" />
      </View>
    </Pressable>
    {link && <Pressable accessibilityRole="button" onPress={() => setSheet(true)} hitSlop={8}><T w="semibold" size={14} color={C.blue}>{label}</T></Pressable>}
    <Sheet visible={sheet} onClose={() => setSheet(false)} title="Profilbild" actions={<>
      <Button label="Foto aufnehmen" disabled={photoBusy} onPress={() => changePhoto('camera')} />
      <Button label="Aus Mediathek wählen" kind="outline" disabled={photoBusy} onPress={() => changePhoto('library')} />
      {me.avatarUrl ? <Button label="Profilbild entfernen" kind="link" disabled={photoBusy} onPress={removePhoto} /> : null}
      <Button label="Abbrechen" kind="link" onPress={() => setSheet(false)} />
    </>}><T>Das Bild erscheint in deinem Profil in der App. Bitte lade nur ein Foto von dir hoch – keine Fotos anderer Personen.</T></Sheet>
  </View>;
}
