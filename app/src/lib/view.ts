/* Anzeigemodus „Klar & groß“ (Beschluss Eigentümer 22.12.2026, docs/DECISIONS.md; Beschreibung docs/KLAR_UND_GROSS.md).
 * Optional, nur für Kunden: größere Schrift, große Knöpfe mit Text, einfache Startseite, große Codes, Hilfe unten.
 * Ohne KI, ohne eigene Bildschirme. Der Schalter liegt nur auf dem Gerät (bringmove.view.clear = 1),
 * wie der Ort des Marktplatzes – kein Server, keine Datenbank. */
import { createContext, createElement, useContext, useSyncExternalStore, type ReactNode } from 'react';
import { storage } from '@/lib/api';
import { useSession } from '@/lib/session';

const KEY = 'bringmove.view.clear';
/** Schriftfaktor im Modus „Klar & groß“; kleinste Schrift 18 px (siehe T in ui.tsx) */
export const CLEAR_SCALE = 1.2;
export const CLEAR_MIN_SIZE = 18;
/** Mindesthöhe der Knöpfe im Modus */
export const CLEAR_BUTTON_H = 64;

let stored = false;
let loaded = false;
const listeners = new Set<() => void>();
function load() {
  if (loaded) return;
  loaded = true;
  void storage.get(KEY).then(v => { if (v === '1' && !stored) { stored = true; listeners.forEach(l => l()); } });
}
export function setClearView(on: boolean) {
  stored = on;
  void (on ? storage.set(KEY, '1') : storage.del(KEY));
  listeners.forEach(l => l());
}
function useStored() {
  load();
  return useSyncExternalStore(l => { listeners.add(l); return () => { listeners.delete(l); }; }, () => stored, () => stored);
}

type ClearView = { on: boolean; set: (on: boolean) => void };
const ClearCtx = createContext<ClearView>({ on: false, set: setClearView });
/** Schriftfaktor für T – eigener Kontext, damit z. B. die Tab-Leiste ihn abschalten kann, ohne den Modus zu verlassen */
export const TextScaleCtx = createContext(1);

/** Im Wurzel-Layout (innerhalb von SessionProvider). Der Modus gilt nur für angemeldete Kunden. */
export function ClearViewProvider({ children }: { children: ReactNode }) {
  const { me } = useSession();
  const on = useStored() && me?.role === 'customer';
  return createElement(ClearCtx.Provider, { value: { on, set: setClearView } },
    createElement(TextScaleCtx.Provider, { value: on ? CLEAR_SCALE : 1 }, children));
}
/** { on, set }: on = Modus „Klar & groß“ aktiv (nur Kunden), set = Schalter auf dem Gerät setzen */
export const useClearView = () => useContext(ClearCtx);
/** Bereich ohne größere Schrift (Tab-Leiste, kleine Zahlen-Badges), damit nichts überläuft */
export const NoTextScale = ({ children }: { children: ReactNode }) => createElement(TextScaleCtx.Provider, { value: 1 }, children);
/** Schriftgröße im aktuellen Modus */
export const scaledSize = (size: number, k: number) => (k === 1 ? size : Math.max(CLEAR_MIN_SIZE, Math.round(size * k)));
