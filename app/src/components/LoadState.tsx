import { Button, Empty, Loading } from './ui';

/** Liste lädt noch oder ließ sich nicht laden (kein Internet) – sobald Daten da sind, zeigt die Seite selbst den Inhalt */
export function LoadState({ q, what }: { q: { data?: unknown; isError: boolean; isFetching: boolean; refetch: () => unknown }; what: string }) {
  if (q.data) return null;
  if (!q.isError) return <Loading />;
  return <Empty icon="wifiOff" title={`${what} nicht geladen`} text="Prüfe deine Internetverbindung. Wir versuchen es automatisch weiter.">
    <Button small kind="outline" label="Erneut versuchen" loading={q.isFetching} onPress={() => void q.refetch()} style={{ marginTop: 6 }} /></Empty>;
}
