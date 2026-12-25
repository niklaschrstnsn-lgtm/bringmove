/* Zwei Gestaltungen: Die ganze App sieht aus wie die Community (Wunsch Eigentümer, 25.12.2026). Nur Start, Anmeldung, Registrierung
 * und die Bestätigung danach behalten ihre bisherige: Diese Seiten stehen in <Classic> und nehmen ihre Farben aus CLASSIC. */
import { createContext, createElement, useContext, type ReactNode } from 'react';
import { C, CLASSIC, CLASSIC_R, R, easy } from './theme';

const ClassicLook = createContext(false);
export const Classic = ({ children }: { children: ReactNode }) => createElement(ClassicLook.Provider, { value: true }, children);
/** Farben und Rundungen für Bausteine, die auf beiden Arten von Seiten stehen. neo = Gestaltung der Community (nicht in „Einfach & groß“) */
export function useLook() {
  const classic = useContext(ClassicLook);
  return { classic, neo: !classic && !easy.on, C: classic ? CLASSIC : C, R: classic ? CLASSIC_R : R };
}
