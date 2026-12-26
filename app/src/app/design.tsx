/* Profil → Einstellungen → Design: antippen ändert die App sofort, „Übernehmen“ speichert. Beim Verlassen gilt wieder das gespeicherte Design (lib/design.ts). */
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { Button, Card, HeaderSub, Icon, List, Row, Screen, T, say } from '@/components/ui';
import { Glyph, type ArtName, type IconName } from '@/components/Icon';
import { patch } from '@/lib/api';
import { tryDesign, useDraft } from '@/lib/design';
import { useAction } from '@/lib/hooks';
import { useMe } from '@/lib/session';
import { C, DESIGNS, PALETTES, isDesign, swatch, type Design } from '@/lib/theme';

/** Kleine Startseite in den Farben des Designs, unabhängig vom gerade gewählten */
function Mini({ d }: { d: Design }) {
  const p = PALETTES[d], bar = (w: number | `${number}%`, c: string, h = 5) => <View style={{ width: w, height: h, borderRadius: 3, backgroundColor: c }} />;
  return <View aria-hidden style={[{ height: 104, borderRadius: 12, padding: 9, gap: 6, overflow: 'hidden', borderWidth: 1, borderColor: C.lineStrong }, swatch(d)]}>
    {bar('58%', p.navy, 6)}
    <View style={{ flexDirection: 'row', gap: 6 }}>{[0, 1].map(i => <View key={i} style={{ flex: 1, height: 34, borderRadius: 7, borderWidth: 1, borderColor: p.line, backgroundColor: p.card, alignItems: 'center', justifyContent: 'center', gap: 4 }}><View style={{ width: 11, height: 11, borderRadius: 3, backgroundColor: i ? p.accent : p.blue }} />{bar(24, p.muted, 3)}</View>)}</View>
    <View style={{ height: 17, borderRadius: 6, backgroundColor: p.fill, alignItems: 'center', justifyContent: 'center' }}>{bar(30, '#fff', 3)}</View>
    {bar('75%', p.muted, 3)}
  </View>;
}
function Tile({ icon, label }: { icon: IconName | ArtName; label: string }) {
  return <Card style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 14, paddingHorizontal: 8 }}><Glyph name={icon} size={30} /><T w="semibold" size={14} color={C.navy} center>{label}</T></Card>;
}

export default function DesignPage() {
  const me = useMe(), draft = useDraft(), { run, busy } = useAction();
  const saved: Design = isDesign(me.settings.design) ? me.settings.design : 'blau', now = draft ?? saved, name = DESIGNS.find(d => d.value === now)!.label;
  const save = async () => { if (await run(() => patch('/me', { settings: { design: now } }), { title: `Design „${name}“ übernommen` })) { if (router.canGoBack()) router.back(); else router.replace('/'); } };
  return <Screen header={<HeaderSub title="Design" />} footer={<><Button label={now === saved ? `„${name}“ ist eingestellt` : `„${name}“ übernehmen`} disabled={now === saved} loading={busy} onPress={save} />
    {now !== saved && <Button label="Zurück zu meinem Design" kind="link" onPress={() => tryDesign(null)} />}</>}>
    <T color={C.muted}>Tippe auf ein Design, dann siehst du es sofort. Es bleibt erst, wenn du es übernimmst.</T>
    <View accessibilityRole="radiogroup" accessibilityLabel={say('Design')} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>{DESIGNS.map(d => { const on = d.value === now;
      return <Pressable key={d.value} onPress={() => tryDesign(d.value)} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={d.label}
        style={{ flexGrow: 1, flexBasis: '45%', gap: 8, padding: 8, borderRadius: 18, borderWidth: 2, borderColor: on ? C.blue : 'transparent', backgroundColor: on ? C.soft : 'transparent' }}>
        <Mini d={d.value} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 2 }}><View style={{ flex: 1 }}><T w="bold" size={15.5} color={C.navy}>{d.label}</T><T size={12.5} color={C.muted}>{d.text}</T></View>{on && <Icon name="check" size={20} color={C.blue} strokeWidth={3} />}</View>
      </Pressable>; })}</View>
    <T accessibilityRole="header" w="bold" size={17} color={C.navy} style={{ marginTop: 4 }}>So sieht es aus</T>
    <View aria-hidden pointerEvents="none" style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', gap: 12 }}><Tile icon="sofa" label="Möbel" /><Tile icon="boxes" label="Mehrere Gegenstände" /></View>
      <List><Row icon="truck" label="Transport anfragen" /><Row icon="msg" label="Nachrichten" /></List>
      <View style={{ alignSelf: 'flex-end', maxWidth: '80%', backgroundColor: C.fill, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10 }}><T color="#fff">Passt dir morgen Vormittag?</T></View>
      <View style={{ alignSelf: 'flex-start', maxWidth: '80%', backgroundColor: C.pill, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10 }}><T color={C.navy}>Ja, das passt gut.</T></View>
    </View>
  </Screen>;
}
