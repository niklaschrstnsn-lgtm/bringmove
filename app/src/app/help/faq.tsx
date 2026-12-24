/** Hilfe → „Häufige Fragen“. */
import { useState } from 'react';
import { T } from '@/components/ui';
import { HelpScreen, HelpSearch, MoreQuestions } from '@/components/Help';
import { FaqItem } from '@/lib/faq';
import { C } from '@/lib/theme';
import { useFees } from '@/lib/fees';
import { topFaq } from '@/lib/help';

export default function HelpFaq() {
  const [q, setQ] = useState('');
  const s = q.trim().toLowerCase();
  const { direct } = useFees(), all = topFaq(direct);
  const list = s ? all.filter(([a, b]) => (a + ' ' + b).toLowerCase().includes(s)) : all;
  return (
    <HelpScreen title="Häufige Fragen" sub="Hier findest du die wichtigsten Antworten auf deine Fragen.">
      <HelpSearch value={q} onChange={setQ} placeholder="Frage suchen …" />
      {list.length ? list.map(([a, b]) => <FaqItem key={a} q={a} a={b} />) : <T size={14} color={C.muted} center>Keine Treffer.</T>}
      <MoreQuestions icon="shield" />
    </HelpScreen>
  );
}
