/* Vorschau der eigenen Webseite: genau das HTML, das auch Besucher bekommen, in einem Rahmen ohne Skripte (nur im Browser).
 * Der Rahmen ist so hoch wie die Seite, gescrollt wird außen: So bleibt die Stelle beim Tippen stehen. Ein Tipp auf die Seite öffnet den passenden Bereich. */
import { createElement, useEffect, useRef, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, View } from 'react-native';
import { Button, T } from '@/components/ui';
import { C } from '@/lib/theme';
import type { Part } from '@/lib/local';

export function LocalPreview({ html, url, device, part, onPart, height, scrollKey }: { html: string; url: string; device: 'phone' | 'desktop'; part?: Part | null; onPart?: (p: Part) => void; /** feste Höhe = Ausschnitt ohne Scrollen */ height?: number; scrollKey?: string }) {
  const frame = useRef<any>(null), scroll = useRef<any>(null), [first] = useState(html), [box, setBox] = useState(0), [h, setH] = useState(900), [ready, setReady] = useState(false);
  const fw = device === 'phone' ? 390 : 1200, scale = box ? Math.min(1, box / fw) : 1, doc = () => { try { return frame.current?.contentDocument ?? null; } catch { return null; } };
  const measure = () => { const b = doc()?.body; if (b) setH(Math.max(200, b.scrollHeight)); };
  const mark = () => { const d = doc(); d?.querySelectorAll('[data-part]').forEach((e: any) => { const on = !!part && e.dataset.part === part; e.style.outline = on ? '2px solid #0346AE' : ''; e.style.outlineOffset = on ? (part === 'top' ? '-2px' : '6px') : ''; }); };
  const show = () => { const d = doc(); if (!d?.body) return;
    const n = new (globalThis as any).DOMParser().parseFromString(html, 'text/html');
    if (d.head.innerHTML !== n.head.innerHTML) d.head.innerHTML = n.head.innerHTML; d.body.innerHTML = n.body.innerHTML; mark(); setTimeout(measure, 0);
    d.querySelectorAll('img').forEach((i: any) => { i.loading = 'eager'; i.decode?.().then(measure, () => {}); }); };
  useEffect(() => { if (ready) show(); }, [html, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!ready) return; const t = [60, 400, 1200].map(ms => setTimeout(measure, ms)); return () => t.forEach(clearTimeout); }, [ready, device, box, html]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!ready) return; mark(); const e = part && doc()?.querySelector(`[data-part="${part}"]`); if (e && !height) scroll.current?.scrollTo({ y: Math.max(0, e.getBoundingClientRect().top * scale - 24), animated: true }); }, [part, ready, scrollKey]); // eslint-disable-line react-hooks/exhaustive-deps
  if (Platform.OS !== 'web') return <View style={{ gap: 10, padding: 20 }}><T color={C.muted}>Die Vorschau öffnet sich im Browser.</T><Button label="Vorschau öffnen" kind="outline" icon="eye" onPress={() => void Linking.openURL(url)} /></View>;
  const tap = (e: any) => { const f = frame.current?.getBoundingClientRect?.(), n = e.nativeEvent; if (!f) return;
    const hit = doc()?.elementFromPoint((n.pageX - f.left) / scale, (n.pageY - f.top) / scale)?.closest?.('[data-part]')?.dataset.part; if (hit) onPart?.(hit); };
  const page = <View style={{ width: fw * scale, height: h * scale, alignSelf: 'center', overflow: 'hidden', backgroundColor: C.white }}>
    {createElement('iframe', { ref: frame, title: 'Vorschau deiner Webseite', srcDoc: first, sandbox: 'allow-same-origin', tabIndex: -1, onLoad: () => setReady(true), style: { border: 0, width: fw, height: h, transform: `scale(${scale})`, transformOrigin: '0 0', display: 'block' } })}
    <Pressable onPress={onPart ? tap : undefined} accessible={false} testID="vorschau-flaeche" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, cursor: onPart ? 'pointer' : 'auto' } as any} />
  </View>;
  return <View style={height ? { height, overflow: 'hidden' } : { flex: 1 }} onLayout={e => setBox(e.nativeEvent.layout.width)}>{height ? page : <ScrollView ref={scroll} style={{ flex: 1 }}>{page}</ScrollView>}</View>;
}
