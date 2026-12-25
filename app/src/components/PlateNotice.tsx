/* Kurierkonto mit einem Kennzeichen, das es so nicht gibt (vor der Prüfung gespeichert, Nachtest 25.12.2026): zur Korrektur auffordern.
 * Es wird nichts von selbst geändert; Speichern unter „Fahrzeug“ löst wie immer eine Neuprüfung aus. */
import { router } from 'expo-router';
import { Button, Task } from './ui';
import type { Me } from '@/lib/api';
import { plateFormat } from '@/lib/regeln';

export const plateOpen = (me: Me) => !!me.driver && !!me.driver.modes?.includes('car') && me.driver.verification !== 'incomplete' && !!me.driver.vehicle.plate && !plateFormat(me.driver.vehicle.plate);
export function PlateNotice({ me }: { me: Me }) {
  if (!plateOpen(me)) return null;
  return <Task icon="id" title="Bitte prüfe dein Kennzeichen" text={`„${me.driver!.vehicle.plate}“ ist kein vollständiges Kennzeichen. Bitte trage es so ein, wie es am Auto steht, z. B. DA-AB 123.`}>
    <Button label="Kennzeichen korrigieren" onPress={() => router.push('/driver/vehicle')} style={{ marginTop: 8 }} /></Task>;
}
