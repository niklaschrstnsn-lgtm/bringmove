/* Zustimmung zu KI und Sprache – in einfacher Sprache, mit gleichwertigem „Ohne KI“-Weg. Widerruf im Menü „Datenschutz & KI“. */
import { View } from 'react-native';
import { Button, Card, Sheet, T, Toggle } from '@/prototype/kit/ui';
import { C } from '@/lib/theme';
import { claudePresent, setConsent, useConsent } from '../ai/consent';
import { RETENTION_DAYS } from '../persist';
import { useProto } from '../store';
import { PIcon } from './ProtoIcon';

export const AI_TEXT = 'Wenn du zustimmst, schickt der Prototyp deine frei geschriebenen oder gesprochenen Sätze zum Einordnen an Claude – im Claude-Konto der Person, die den Prototyp geöffnet hat. Adressen und Grußkartentexte werden dabei nicht übertragen. Läden, Preise und Anbieter kommen weiter nur aus den Beispieldaten.';
export const NO_AI_TEXT = 'Ohne KI verstehen feste Regeln deine Eingaben. Alles funktioniert weiter, nur etwas einfacher.';
export const VOICE_TEXT = 'Gesprochenes geht zum Erkennen an einen Sprachdienst: im Claude-Artifact an die Diktierfunktion von Claude, im normalen Browser an dessen Spracherkennung (Chrome: Google, Edge: Microsoft). Wer die Aufnahme dort verarbeitet und ob sie gespeichert wird, ist für die Diktierfunktion noch nicht geklärt. Vorgelesene Antworten gehen an Claude, ohne Adressen. Der Prototyp selbst speichert keine Aufnahmen.';

/** Karte im Assistenten, solange über Claude noch nicht entschieden ist */
export function AiConsentCard() {
  return (
    <Card padded style={{ gap: 10, borderColor: C.blue, borderWidth: 1.5 }}>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <PIcon name="brain" size={24} color={C.blue} />
        <T w="bold" size={17} color={C.navy} style={{ flex: 1 }}>Darf Claude deine Sätze verstehen?</T>
      </View>
      <T size={15}>{AI_TEXT}</T>
      <T size={15} color={C.muted}>{NO_AI_TEXT}</T>
      <Button label="Ja, Claude verwenden" onPress={() => setConsent('ai', true)} />
      <Button label="Ohne KI weitermachen" kind="outline" onPress={() => setConsent('ai', false)} />
      <T size={13.5} color={C.muted}>Bis du entscheidest, geht nichts an Claude. Ändern kannst du das jederzeit im Menü unter „Datenschutz & KI“.</T>
    </Card>
  );
}

/** Abfrage beim ersten Tipp aufs Mikrofon */
export function VoiceConsentSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <Sheet visible={visible} onClose={onClose} title="Spracheingabe nutzen?"
      actions={<><Button label="Ja, Spracheingabe nutzen" onPress={() => { setConsent('voice', true); onClose(); }} /><Button label="Nein, lieber tippen" kind="outline" onPress={() => { setConsent('voice', false); onClose(); }} /></>}>
      <T size={15}>{VOICE_TEXT}</T>
      <T size={14} color={C.muted}>Nach dem Ja tippst du noch einmal auf das Mikrofon und sprichst. Ändern kannst du das jederzeit im Menü unter „Datenschutz & KI“.</T>
    </Sheet>
  );
}

/** Einstellungen „Datenschutz & KI“: Zustimmungen widerrufen, Speicherfrist sehen */
export function PrivacySettings() {
  const c = useConsent();
  const { createdAt } = useProto();
  const until = new Date(createdAt + RETENTION_DAYS * 86400000).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' });
  return (
    <Card padded style={{ gap: 12 }}>
      <T w="bold" size={16} color={C.navy}>Datenschutz & KI</T>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <T w="semibold" size={15}>Claude darf meine Sätze verstehen</T>
          <T size={13.5} color={C.muted}>{claudePresent() ? (c.ai ? 'An. Adressen und Grußkartentexte gehen nicht an Claude.' : 'Aus. Feste Regeln verstehen deine Eingaben.') : 'Hier nicht verfügbar (nur im Claude-Artifact).'}</T>
        </View>
        <Toggle value={c.ai === true} onChange={v => setConsent('ai', v)} label="Claude darf meine Sätze verstehen" />
      </View>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <T w="semibold" size={15}>Spracheingabe und Vorlesen</T>
          <T size={13.5} color={C.muted}>{c.voice ? 'An. Gesprochenes geht an einen Sprachdienst.' : 'Aus. Die Mikrofone sind ausgeblendet.'}</T>
        </View>
        <Toggle value={c.voice === true} onChange={v => setConsent('voice', v)} label="Spracheingabe und Vorlesen" />
      </View>
      <T size={13.5} color={C.muted}>{`Deine Demo-Daten liegen nur in diesem Browser und werden am ${until} automatisch gelöscht. Hausnummern und Grußkartentexte werden gar nicht gespeichert. „Demo zurücksetzen“ löscht alles sofort, auch diese Einstellungen.`}</T>
    </Card>
  );
}
