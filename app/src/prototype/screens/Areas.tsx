/* Bereichsseiten „Lieferungen“ und „Dienstleistungen“: Kategorien als Einstieg in den Assistenten + Beispiel-Anbieter. */
import { View } from 'react-native';
import { Card, Chip, Info, SectionHeader, T } from '@/prototype/kit/ui';
import { C } from '@/lib/theme';
import { money } from '@/lib/format';
import { areaOf, categoriesOf, SKILL_LABEL, type AreaId } from '../data/categories';
import { MODES } from '../data/providers';
import { IconBubble, ProtoScreen, SubHeader } from '../components/Proto';
import { ProviderRow } from '../components/Cards';
import { PIcon } from '../components/ProtoIcon';
import { ask } from './Home';
import { useProto } from '../store';

function AreaScreen({ id }: { id: AreaId }) {
  const area = areaOf(id);
  const { providers } = useProto();
  const kind = id === 'deliveries' ? 'driver' : 'service';
  const list = providers.filter(x => x.kind === kind);
  return (
    <ProtoScreen header={<SubHeader title={area.short} sub={area.text} />}>
      <T size={14.5} color={C.muted}>Tippe auf eine Kategorie – der Assistent fragt nach, was fehlt, und sucht passende Anbieter.</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {categoriesOf(id).map(c => (
          <Card key={c.id} onPress={() => ask(c.seed)} accessibilityLabel={c.label} style={{ flexBasis: '47%', flexGrow: 1, padding: 14, gap: 8 }}>
            <IconBubble name={c.icon} />
            <T w="bold" size={15.5} color={C.navy}>{c.label}</T>
            <T size={13} color={C.muted} numberOfLines={2}>{c.text}</T>
          </Card>
        ))}
      </View>

      <SectionHeader title={id === 'deliveries' ? 'Fahrer in deiner Nähe' : 'Anbieter in deiner Nähe'} />
      {list.map(pr => (
        <Card key={pr.id} padded style={{ gap: 8 }}>
          <ProviderRow pr={pr} right={pr.isPrivate ? <Chip label="Privat" tone="grey" /> : <Chip label={id === 'deliveries' ? 'Geprüft' : 'Betrieb'} tone="blue" />} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {(pr.modes ?? []).map(m => <Chip key={m} label={MODES[m].label} tone="grey" />)}
            {pr.skills.slice(0, 3).map(s => <Chip key={s} label={SKILL_LABEL[s]} tone="grey" />)}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <PIcon name="clock" size={15} color={C.muted} />
            <T size={13} color={C.muted}>{pr.slots.join(' · ')}</T>
          </View>
          {pr.hourly ? <T size={13.5} color={C.navy}>Eigener Stundensatz: {money(pr.hourly)}</T> : pr.base ? <T size={13.5} color={C.navy}>Eigene Preisregel: {money(pr.base)} + {money(pr.perKm ?? 0)}/km</T> : null}
        </Card>
      ))}
      <Info tone="grey">Beispiel-Anbieter mit erfundenen Namen. Preise stammen nur aus den hinterlegten Preisregeln der Anbieter.</Info>
    </ProtoScreen>
  );
}

export const Deliveries = () => <AreaScreen id="deliveries" />;
export const Services = () => <AreaScreen id="services" />;
