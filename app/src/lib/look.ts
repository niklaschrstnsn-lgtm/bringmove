/* Farben und Rundungen für die Bausteine. neo = Gestaltung der Community, die seit 26.12.2026 überall gilt, auch bei Start, Anmeldung und
 * Registrierung (Wunsch Eigentümer). Nur „Einfach & groß“ hat eigene Formen. */
import { C, R, easy } from './theme';

export const useLook = () => ({ neo: !easy.on, C, R });
