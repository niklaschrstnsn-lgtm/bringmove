/** Hilfe → „Häufige Fragen“. */
import { useState } from 'react';
import { T } from '@/components/ui';
import { HelpScreen, HelpSearch, MoreQuestions } from '@/components/Help';
import { FaqItem } from '@/lib/faq';
import { C } from '@/lib/theme';
import { TOP_FAQ } from '@/lib/help';

export default function HelpFaq() {
  const [q, setQ] = useState('');
  const s = q.trim().toLowerCase();
  const list = s ? TOP_FAQ.filter(([a, b]) => (a + ' ' + b).toLowerCase().includes(s)) : TOP_FAQ;
  return (
    <HelpScreen title="Häufige Fragen" sub="Hier findest du die wichtigsten Antworten auf deine Fragen.">
      <HelpSearch value={q} onChange={setQ} placeholder="Frage suchen …" />
      {list.length ? list.map(([a, b]) => <FaqItem key={a} q={a} a={b} />) : <T size={14} color={C.muted} center>Keine Treffer.</T>}
      <MoreQuestions icon="shield" />
    </HelpScreen>
  );
}
