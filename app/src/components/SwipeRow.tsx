/* Zeilen im Postfach: nach links wischen zum Löschen, mehrere auswählen und zusammen löschen */
import { useEffect, useState, type ReactNode } from 'react';
import { Animated, PanResponder, Platform, Pressable, View } from 'react-native';
import { Button, Icon, LinkBtn, say, Sheet, T } from '@/components/ui';
import { C } from '@/lib/theme';
import { useAction } from '@/lib/hooks';

const OPEN = 96;
/** Bewegung einer Zeile. Eigene Klasse, damit eine laufende Geste neue Daten (Liste lädt alle paar Sekunden) übersteht. */
class Swipe {
  x = new Animated.Value(0);
  private width = 0; private base = 0; private last = 0; private far = false; private enabled = true;
  private act: () => void = () => {}; private show: (v: boolean) => void = () => {};
  set(enabled: boolean, far: boolean, act: () => void, show: (v: boolean) => void) { this.enabled = enabled; this.far = far; this.act = act; this.show = show; }
  measure(w: number) { this.width = w; }
  /** Direkt nach dem Wischen zählt ein Tipp nicht (der Browser schickt noch einen Klick) */
  justMoved() { return Date.now() - this.last < 350; }
  isOpen() { return this.base !== 0; }
  to(v: number, done?: () => void) {
    this.base = v; if (v) this.show(true);
    Animated.timing(this.x, { toValue: v, duration: 160, useNativeDriver: false }).start(() => { if (!this.base) this.show(false); done?.(); });
  }
  pan = PanResponder.create({
    // Nur klar seitliches Wischen; senkrecht scrollt weiter die Seite
    onMoveShouldSetPanResponderCapture: (_e, g) => this.enabled && Math.abs(g.dx) > 10 && Math.abs(g.dx) > 1.5 * Math.abs(g.dy) && (g.dx < 0 || this.base !== 0),
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => { this.last = Date.now(); this.show(true); },
    onPanResponderMove: (_e, g) => { this.last = Date.now(); this.x.setValue(Math.min(0, this.base + g.dx)); },
    onPanResponderRelease: (_e, g) => {
      this.last = Date.now(); const at = this.base + g.dx;
      if (this.far && this.width && at < -0.55 * this.width) { this.to(-this.width, this.act); return; }
      this.to(at < -OPEN / 2 ? -OPEN : 0);
    },
    onPanResponderTerminate: () => this.to(0),
  });
}

/** Auswahl mehrerer Einträge einer Liste */
export function usePick() {
  const [ids, setIds] = useState<string[] | null>(null); // null = Auswahl ist aus
  return {
    on: ids !== null, ids: ids ?? [],
    start: (id?: string) => setIds(id ? [id] : []), stop: () => setIds(null), all: (v: string[]) => setIds(v),
    toggle: (id: string) => setIds(l => l && (l.includes(id) ? l.filter(x => x !== id) : [...l, id])),
  };
}
export type Pick = ReturnType<typeof usePick>;

/** Papierkorb am Ende einer Zeile: für Maus, Vorlesehilfe und alle, die nicht wischen */
const TrashBtn = ({ label, onPress }: { label: string; onPress: () => void }) => <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => ({ width: 52, minHeight: 48, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.5 : 1 })}><Icon name="trash" size={20} color={C.muted} /></Pressable>;

export function SwipeRow({ id, name, pick, onPress, trash, onTrash, onSwipe, far = false, fixed = false, children }: {
  id: string; /** Name für die Vorlesehilfe beim Auswählen */ name: string; pick: Pick; onPress: () => void;
  /** Beschriftung des Papierkorbs; ohne lässt sich die Zeile nicht löschen */ trash?: string; onTrash: () => void;
  /** Antippen von „Löschen“ nach dem Wischen */ onSwipe: () => void; /** Ganz nach links wischen löscht sofort */ far?: boolean; /** Angeheftet: kein Wischen, nicht auswählbar, nur der Papierkorb */ fixed?: boolean; children: ReactNode;
}) {
  const [swipe] = useState(() => new Swipe()), [shown, setShown] = useState(false);
  const can = !!trash && !fixed, selecting = pick.on, on = pick.ids.includes(id);
  useEffect(() => { swipe.set(can && !selecting, far, onSwipe, setShown); }, [swipe, can, selecting, far, onSwipe]);
  // Gibt es nichts mehr zu löschen, geht die aufgewischte Zeile wieder zu
  useEffect(() => { if ((selecting || !can) && swipe.isOpen()) swipe.to(0); }, [selecting, can, swipe]);
  const press = () => {
    if (swipe.justMoved()) return;
    if (swipe.isOpen()) { swipe.to(0); return; }
    if (!selecting) onPress(); else if (can) pick.toggle(id);
  };
  const role = selecting ? { accessibilityRole: 'checkbox' as const, accessibilityLabel: say(`Auswählen: ${name}`), accessibilityState: { checked: on, disabled: !can }, 'aria-checked': on } : { accessibilityRole: 'button' as const };
  return (
    <View onLayout={e => swipe.measure(e.nativeEvent.layout.width)} style={{ overflow: 'hidden', borderBottomWidth: 1, borderBottomColor: C.line }}>
      {shown && <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: C.redFill, alignItems: 'flex-end' }}>
        <Pressable onPress={onSwipe} accessibilityRole="button" accessibilityLabel={say('Löschen')} style={{ width: OPEN, flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 }}><Icon name="trash" size={22} color="#fff" /><T w="semibold" size={14} color="#fff">Löschen</T></Pressable>
      </View>}
      <Animated.View {...swipe.pan.panHandlers} style={[{ flexDirection: 'row', alignItems: 'center', backgroundColor: on ? C.soft : C.page, transform: [{ translateX: swipe.x }] }, Platform.OS === 'web' && ({ touchAction: 'pan-y' } as object)]}>
        <Pressable {...role} disabled={selecting && !can} onPress={press} onLongPress={can && !selecting ? () => { if (!swipe.justMoved()) pick.start(id); } : undefined}
          style={{ flex: 1, flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 14, paddingLeft: 20, paddingRight: selecting || !trash ? 20 : 0, opacity: selecting && !can ? 0.45 : 1 }}>
          {selecting && <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: on ? C.blue : C.lineStrong, backgroundColor: on ? C.fill : C.card, alignItems: 'center', justifyContent: 'center' }}>{on && <Icon name="check" size={16} color="#fff" strokeWidth={3} />}</View>}
          {children}
        </Pressable>
        {!!trash && !selecting && <TrashBtn label={trash} onPress={onTrash} />}
      </Animated.View>
    </View>
  );
}

/** Zeile über der Liste: „Auswählen“ bzw. „Alle auswählen“ und „Fertig“ */
export function PickBar({ pick, ids }: { pick: Pick; ids: string[] }) {
  if (!ids.length) return null;
  const full = ids.every(i => pick.ids.includes(i));
  return <View style={{ flexDirection: 'row', justifyContent: pick.on ? 'space-between' : 'flex-end', paddingHorizontal: 12 }}>
    {pick.on && <LinkBtn size={15} label={full ? 'Auswahl aufheben' : 'Alle auswählen'} onPress={() => pick.all(full ? [] : ids)} />}
    <LinkBtn size={15} label={pick.on ? 'Fertig' : 'Auswählen'} onPress={() => (pick.on ? pick.stop() : pick.start())} />
  </View>;
}

/** Knopf unten auf der Seite, solange ausgewählt wird. `one`/`many` = „Chat“/„Chats“ */
export function PickFooter({ pick, one, many, text, remove }: { pick: Pick; one: string; many: string; text: string; remove: (ids: string[]) => Promise<unknown> }) {
  const { run, busy } = useAction(), [ask, setAsk] = useState(false), n = pick.ids.length, what = `${n} ${n === 1 ? one : many}`;
  const go = async () => { if (await run(() => remove(pick.ids), { title: `${what} gelöscht` })) { setAsk(false); pick.stop(); } };
  return <>
    <Button label={n ? `${what} löschen` : 'Nichts ausgewählt'} kind="danger" disabled={!n} onPress={() => setAsk(true)} />
    <Sheet visible={ask} onClose={() => setAsk(false)} title={`${what} löschen?`} actions={<><Button label="Ja, löschen" kind="danger" loading={busy} onPress={go} /><Button label="Abbrechen" kind="link" onPress={() => setAsk(false)} /></>}><T>{text}</T></Sheet>
  </>;
}
