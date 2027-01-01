/* Icons im Lucide-Stil (gleiches Set wie im Prototyp), gerendert mit react-native-svg */
import Svg, { Path, Circle, Rect } from 'react-native-svg';
import { C, inkArt, look } from '@/lib/theme';
import { useLook } from '@/lib/look';

const P: Record<string, string> = {
  mic: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><path d="M12 19v3"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  keyboard: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M6 8h.01M10 8h.01M14 8h.01M18 8h.01M8 12h.01M12 12h.01M16 12h.01M7 16h10"/>',
  flower: '<circle cx="12" cy="12" r="3"/><path d="M12 16.5A4.5 4.5 0 1 1 7.5 12 4.5 4.5 0 1 1 12 7.5a4.5 4.5 0 1 1 4.5 4.5 4.5 4.5 0 1 1-4.5 4.5"/>',
  basket: '<path d="m15 11-1 9M19 11l-4-7M2 11h20M3.5 11l1.6 7.4a2 2 0 0 0 2 1.6h9.8a2 2 0 0 0 2-1.6l1.7-7.4M4.5 15.5h15M5 11l4-7M9 11l1 9"/>',
  wallet: '<path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
  help: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22z"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
  clip: '<path d="m21.4 11-8.8 8.8a6 6 0 0 1-8.5-8.5l8.8-8.8a4 4 0 0 1 5.7 5.7l-8.8 8.8a2 2 0 0 1-2.8-2.8l8.1-8.1"/>',
  handshake: '<path d="m11 17 2 2a1 1 0 1 0 3-3"/><path d="m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.9-3.9a3 3 0 0 0-4.2 0l-.9.9a1 1 0 1 1-3-3l2.8-2.8a5.8 5.8 0 0 1 7.1-.9l.5.3a2 2 0 0 0 1.4.2L21 3"/><path d="m21 3 1 11h-2"/><path d="M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3"/><path d="M3 4h8"/>',
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5"/><path d="M12 13v8"/><path d="m7.5 5.5 9 5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  msg: '<path d="M6 3.5h12a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-5.5L8 21.5v-4H6a3 3 0 0 1-3-3v-8a3 3 0 0 1 3-3z"/><path d="M8.5 10.5h7"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  pin: '<path d="M12 22s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/>',
  pinOff: '<path d="M12 22s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/><path d="M3 3l18 18"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  gear: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  smile: '<circle cx="12" cy="12" r="9"/><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9.5h.01M15 9.5h.01"/>',
  target: '<circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="1.6"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/>',
  checks: '<path d="M1.5 12.8 6 17.3 16 7.3M11.5 16.3l1 1 10-10"/>',
  block: '<circle cx="12" cy="12" r="9"/><path d="m5.7 5.7 12.6 12.6"/>',
  team: '<circle cx="12" cy="7.8" r="3.1"/><path d="M6.4 19.2c0-3.4 2.4-5.7 5.6-5.7s5.6 2.3 5.6 5.7z"/><circle cx="4.7" cy="9.3" r="2"/><circle cx="19.3" cy="9.3" r="2"/><path d="M1.3 17c0-2.3 1.3-3.9 3.4-3.9.5 0 1 .1 1.4.3M22.7 17c0-2.3-1.3-3.9-3.4-3.9-.5 0-1 .1-1.4.3"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  up: '<path d="m18 15-6-6-6 6"/>',
  back: '<path d="M19 12H5M12 19l-7-7 7-7"/>',
  arrow: '<path d="M5 12h14M12 5l7 7-7 7"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5.3l3.8 1.1"/>',
  stairs: '<path d="M3 20h5v-4h4v-4h4V8h5"/><path d="M3 20h18"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  truck: '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62L18.3 9.38a1 1 0 0 0-.78-.38H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
  car: '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>',
  wheel: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.4"/><path d="M12 14.4V21M9.7 11.3 3.4 9.6M14.3 11.3l6.3-1.7"/>',
  cal: '<rect x="3" y="4" width="18" height="17.5" rx="2"/><path d="M16.5 2v4M7.5 2v4M3 9.5h18M7 14h1.5M7 17.5h1.5"/>',
  camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
  shieldFace: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9.5 13.5a3.5 3.5 0 0 0 5 0"/><path d="M9.5 9.5h.01M14.5 9.5h.01"/>',
  headset: '<path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  wifiOff: '<path d="M2 2l20 20"/><path d="M8.5 16.5a5 5 0 0 1 7 0"/><path d="M2 8.82a15 15 0 0 1 4.17-2.65"/><path d="M10.66 5c4.01-.36 8.14.9 11.34 3.76"/><path d="M16.85 11.25a10 10 0 0 1 2.22 1.68"/><path d="M5 13a10 10 0 0 1 5.24-2.76"/><path d="M12 20h.01"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M10 11v6M14 11v6"/>',
  euro: '<path d="M4 10h12M4 14h9"/><path d="M19 6a7.7 7.7 0 0 0-5.2-2A7.9 7.9 0 0 0 6 12c0 4.4 3.5 8 7.8 8 2 0 3.8-.8 5.2-2"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  expand: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
  route: '<circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/>',
  flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
  mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
  userPlus: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/>',
  pencil: '<path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z"/>',
  card: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>',
  warn: '<path d="m21.7 18-8-14a2 2 0 0 0-3.5 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3"/><path d="M12 9v4M12 17h.01"/>',
  task: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 9h8M8 13h8M8 17h5"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
  send: '<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>',
  nav: '<path d="m3 11 19-9-9 19-2-8z"/>',
  volume: '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.6 5.4a9.5 9.5 0 0 1 0 13.2"/>',
  id: '<rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="8" cy="12" r="2"/><path d="M14 10h4M14 14h4"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  doc: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>',
  chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 10h.01M12 10h.01M16 10h.01"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M3 3l18 18"/><path d="M10.6 5.1A10.8 10.8 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.2M6.6 6.6C3.9 8.4 2 12 2 12s3.5 7 10 7c1.9 0 3.6-.6 5-1.4"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  boxes: '<path d="M2.97 12.92A2 2 0 0 0 2 14.63v3.24a2 2 0 0 0 .97 1.71l3 1.8a2 2 0 0 0 2.06 0L12 19v-5.5l-5-3z"/><path d="m7 16.5-4.74-2.85"/><path d="m7 16.5 5-3"/><path d="M7 16.5v5.17"/><path d="M12 13.5V19l3.97 2.38a2 2 0 0 0 2.06 0l3-1.8a2 2 0 0 0 .97-1.71v-3.24a2 2 0 0 0-.97-1.71L17 10.5z"/><path d="m17 16.5-5-3"/><path d="m17 16.5 4.74-2.85"/><path d="M17 16.5v5.17"/><path d="M7.97 4.42A2 2 0 0 0 7 6.13v4.37l5 3 5-3V6.13a2 2 0 0 0-.97-1.71l-3-1.8a2 2 0 0 0-2.06 0z"/><path d="M12 8 7.26 5.15"/><path d="m12 8 4.74-2.85"/><path d="M12 13.5V8"/>',
  plusCircle: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  cart: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>',
  login: '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><path d="m10 17 5-5-5-5"/><path d="M15 12H3"/>',
  chart: '<path d="M4 20V14M9.3 20V9M14.6 20v-8M20 20V4"/>',
  heart: '<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7Z"/>',
  tag: '<path d="M12.6 2.6A2 2 0 0 0 11.2 2H4a2 2 0 0 0-2 2v7.2a2 2 0 0 0 .6 1.4l8.7 8.7a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4z"/><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"/>',
  star: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
  store: '<path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4"/><path d="M2 7h20"/><path d="M22 7v3a2 2 0 0 1-2 2a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 16 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 12 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 8 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 4 12a2 2 0 0 1-2-2V7"/>',
  inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
  sofa: '<path d="M20 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v3"/><path d="M2 16a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v2H6v-2a2 2 0 0 0-4 0z"/><path d="M4 18v2M20 18v2"/>',
  washer: '<rect x="3" y="2" width="18" height="20" rx="2"/><circle cx="12" cy="13" r="5"/><path d="M7 6h.01M10 6h.01"/>',
  monitor: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
  sprout: '<path d="M7 20h10M10 20c5.5-2.5.8-6.4 3-10"/><path d="M9.5 9.4c1.1.8 1.8 2.2 2.3 3.7-2 .4-3.5.4-4.8-.3-1.2-.6-2.3-1.9-3-4.2 2.8-.5 4.4 0 5.5.8z"/><path d="M14.1 6a7 7 0 0 0-1.1 4c1.9-.1 3.3-.6 4.3-1.4 1-1 1.6-2.3 1.7-4.6-2.7.1-4 1-4.9 2z"/>',
  walk: '<circle cx="13" cy="4" r="2"/><path d="m9 20 3-6 3 2v5"/><path d="m6 12 2-4 4-1 3 4 3 1"/><path d="m12 14-1-4"/>',
  cargobike: '<circle cx="5" cy="18" r="3"/><circle cx="19" cy="18" r="3"/><path d="M5 18h6l3-7h3"/><path d="M8 18 6 11h5"/><rect x="13" y="13" width="7" height="2"/><path d="M14 4h4v5h-4z"/>',
  bike: '<circle cx="5.5" cy="17.5" r="3.5"/><circle cx="18.5" cy="17.5" r="3.5"/><circle cx="15" cy="5" r="1"/><path d="M12 17.5V14l-3-3 4-3 2 3h2"/>',
  dumbbell: '<path d="m6.5 6.5 11 11M21 21l-1-1M3 3l1 1M18 22l4-4M2 6l4-4M3 10l7-7M14 21l7-7"/>',
  baby: '<path d="M9 12h.01M15 12h.01M10 16c.5.3 1.2.5 2 .5s1.5-.2 2-.5"/><path d="M19 6.3a9 9 0 0 1 1.8 3.9 2 2 0 0 1 0 3.6 9 9 0 0 1-17.6 0 2 2 0 0 1 0-3.6A9 9 0 0 1 12 3c2 0 3.5 1.1 3.5 2.5s-.9 2.5-2 2.5c-.8 0-1.5-.4-1.5-1"/>',
  shirt: '<path d="M20.4 3.5 16 2a4 4 0 0 1-8 0L3.6 3.5a2 2 0 0 0-1.3 2.2l.6 3.5a1 1 0 0 0 1 .8H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.2a1 1 0 0 0 1-.8l.6-3.5a2 2 0 0 0-1.4-2.2z"/>',
  book: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>',
  gamepad: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 12h4M8 10v4M15 13h.01M18 11h.01"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
  briefcase: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
  music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m8 12.3 2.7 2.7L16 9.5"/>',
  megaphone: '<path d="m3 11 18-6v14L3 14z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
  news: '<rect x="3" y="4.5" width="18" height="15" rx="2"/><rect x="6.5" y="8.5" width="5" height="4.5" rx="0.5"/><path d="M14.5 8.8h3M14.5 12.5h3M6.5 16h11"/>',
  upload: '<path d="M7 18.5a5 5 0 0 1-.6-9.9 6 6 0 0 1 11.5 1.2A4.4 4.4 0 0 1 17.5 18.5"/><path d="M12 21v-8.5M8.8 15.4 12 12.2l3.2 3.2"/>',
  sliders: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/>',
  qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3M21 14v.01M14 21v-.01M17.5 21H21v-3.5"/>',
  wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9z"/>',
};
export type IconName = keyof typeof P;

/* einmaliges Parsen der Markup-Strings in Elemente */
type El = { tag: string; attrs: Record<string, string> };
const cache: Record<string, El[]> = {};
function parse(name: string, src: string = P[name] || ''): El[] {
  if (cache[name]) return cache[name];
  const out: El[] = [];
  const re = /<(path|circle|rect)\s([^>]*?)\/>/g; let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    const attrs: Record<string, string> = {};
    m[2].replace(/([\w-]+)="([^"]*)"/g, (_, k, v) => { attrs[k] = v; return ''; });
    out.push({ tag: m[1], attrs });
  }
  return (cache[name] = out);
}

export function Icon({ name, size = 22, color = C.navy, strokeWidth = 2 }: { name: IconName; size?: number; color?: string; strokeWidth?: number }) {
  return (
    <Svg width={size} height={size} style={{ flexShrink: 0 }} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      {parse(name).map((e, i) => e.tag === 'path' ? <Path key={i} d={e.attrs.d} /> : e.tag === 'circle'
        ? <Circle key={i} cx={e.attrs.cx} cy={e.attrs.cy} r={e.attrs.r} />
        : <Rect key={i} x={e.attrs.x} y={e.attrs.y} width={e.attrs.width} height={e.attrs.height} rx={e.attrs.rx} />)}
    </Svg>
  );
}

/** Symbol, dessen Formen vom Server kommen (Symbole der Geschäftsseiten, backend/src/localicons.ts) */
export function ServerIcon({ name, src, size = 22, color = C.navy }: { name: string; src?: string; size?: number; color?: string }) {
  if (!src) return <Icon name="star" size={size} color={color} />;
  return <Svg width={size} height={size} style={{ flexShrink: 0 }} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    {parse(`server-${name}`, src).map((e, i) => { const a = camel(e.attrs) as any; return e.tag === 'path' ? <Path key={i} {...a} /> : e.tag === 'circle' ? <Circle key={i} {...a} /> : <Rect key={i} {...a} />; })}</Svg>;
}

/* Gefüllte Varianten aus den Screens */
export function IconFill({ name, size = 22, color: own }: { name: 'info' | 'ok' | 'alert' | 'pending' | 'pin' | 'user' | 'star' | 'shield'; size?: number; color?: string }) {
  const kit = useLook(), color = own ?? kit.C.blue;
  const s = { width: size, height: size, viewBox: '0 0 24 24' };
  switch (name) {
    case 'info': return <Svg {...s}><Circle cx="12" cy="12" r="11" fill={color} /><Path d="M12 11v6M12 7.2v.1" stroke="#fff" strokeWidth={2.4} strokeLinecap="round" /></Svg>;
    case 'ok': return <Svg {...s}><Circle cx="12" cy="12" r="11" fill={color} /><Path d="m7 12.5 3.2 3L17 9" fill="none" stroke="#fff" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" /></Svg>;
    case 'alert': return <Svg {...s}><Circle cx="12" cy="12" r="11" fill={color} /><Path d="M12 6.5v7M12 17.3v.1" stroke="#fff" strokeWidth={2.6} strokeLinecap="round" /></Svg>;
    case 'pending': return <Svg {...s}><Circle cx="12" cy="12" r="11" fill={color} /><Path d="M12 6.5V12l3.5 2" fill="none" stroke="#fff" strokeWidth={2.2} strokeLinecap="round" /></Svg>;
    case 'pin': return <Svg {...s}><Path d="M12 23s8-7 8-13.2A8 8 0 0 0 4 9.8C4 16 12 23 12 23z" fill={color} /><Circle cx="12" cy="9.8" r="3" fill="#fff" /></Svg>;
    case 'user': return <Svg {...s}><Circle cx="12" cy="7.5" r="4.5" fill={color} /><Path d="M3.5 21.5a8.5 8.5 0 0 1 17 0z" fill={color} /></Svg>;
    case 'shield': return <Svg {...s}><Path d="M12 1.6 3.2 4.8v7c0 6.4 8.8 10.6 8.8 10.6s8.8-4.2 8.8-10.6v-7z" fill={color} /><Path d="m8 12 2.8 2.8L16.2 9" fill="none" stroke="#fff" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" /></Svg>;
    case 'star': return <Svg {...s}><Path d="m12 1.8 3.1 6.4 7 1-5.1 5 1.2 7L12 17.9 5.8 21.2l1.2-7-5.1-5 7-1z" fill={color} /></Svg>;
  }
}

/* Icons des Eigentümers (Bild „Original-Icons“, 23.12.2026), als Vektor nachgezeichnet: [viewBox, Breite im Verhältnis zur Höhe, Formen]. „@“ = Farbe änderbar */
const ART = {
  truck: ['10 10 380 230', 1.4, '<path d="M48 76H72M30 107H62M24 143H62" stroke="#0452D2" stroke-width="17" stroke-linecap="round" stroke-linejoin="round"/><path d="M258 45h47q22 0 34 18l33 53q10 14 10 28v36q0 16-16 16H258z" fill="#0452D2"/><rect x="68" y="30" width="190" height="156" rx="8" fill="#B5D1FC" stroke="#0452D2" stroke-width="21"/><path d="M76 76H142" stroke="#0452D2" stroke-width="17" stroke-linecap="round" stroke-linejoin="round"/><path d="M271 65h30q11 0 17 9l24 38h-71z" fill="#fff"/><path d="M357 131q8 0 8 10t-8 10q-6-3-6-10t6-10z" fill="#B5D1FC"/><circle cx="309" cy="195" r="46" fill="#fff"/><circle cx="309" cy="195" r="28" fill="#fff" stroke="#042E84" stroke-width="20"/><circle cx="130" cy="193" r="28" fill="#fff" stroke="#042E84" stroke-width="20"/>'],
  box: ['17 0 320 320', 1, '<path d="M177 31 307 86V228L177 289 47 228V86z" fill="#fff" stroke="#F07A1B" stroke-width="23" stroke-linecap="round" stroke-linejoin="round"/><path d="M47 86 177 142 307 86M177 142V289" fill="none" stroke="#F07A1B" stroke-width="23" stroke-linecap="round" stroke-linejoin="round"/><path d="M117 122V157" stroke="#F07A1B" stroke-width="23" stroke-linecap="round" stroke-linejoin="round"/><path d="M237 122V157" stroke="#F07A1B" stroke-width="23" stroke-linecap="round" stroke-linejoin="round"/><path d="M182 88 226 68" stroke="#F7A55F" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/>'],
  // aus dem zweiten Icon-Bild des Eigentümers („Mehrere Gegenstände“): großer und kleiner Karton
  boxes: ['55 45 1055 840', 1.25, '<path d="M418 85 750 207V640L426 767 96 640V215z" fill="#fff" stroke="#002168" stroke-width="48" stroke-linecap="round" stroke-linejoin="round"/><path d="M512 141 583 170 330 296 262 270z" fill="#FD8204"/><path d="M96 215 426 362 750 207M426 362V767" fill="none" stroke="#002168" stroke-width="48" stroke-linecap="round" stroke-linejoin="round"/><path d="M277 318V390" stroke="#FD8204" stroke-width="60" stroke-linecap="round" stroke-linejoin="round"/><path d="M828 367 1068 447V738L868 846 604 750V456z" fill="#fff" stroke="#002168" stroke-width="44" stroke-linecap="round" stroke-linejoin="round"/><path d="M884 405 946 428 790 508 728 486z" fill="#FD8204"/><path d="M604 456 868 552 1068 447M868 552V846" fill="none" stroke="#002168" stroke-width="44" stroke-linecap="round" stroke-linejoin="round"/><path d="M745 508V580" stroke="#FD8204" stroke-width="54" stroke-linecap="round" stroke-linejoin="round"/>'],
  sofa: ['10 10 380 215', 1.4, '<path d="M64 188V207M336 188V207" stroke="#D67620" stroke-width="25" stroke-linecap="round" stroke-linejoin="round"/><path d="M77 135V48q0-18 18-18H304q18 0 18 18v87z" fill="#FDC592" stroke="#D67620" stroke-width="20" stroke-linecap="round" stroke-linejoin="round"/><path d="M201 30V130" stroke="#D67620" stroke-width="20"/><path d="M92 130H308V102q0-15 15-15h26q23 0 23 20 0 13-14 17v42q0 14-14 14H56q-14 0-14-14v-42q-14-4-14-17 0-20 23-20h26q15 0 15 15z" fill="#FDC592" stroke="#D67620" stroke-width="20" stroke-linecap="round" stroke-linejoin="round"/>'],
  store: ['14 6 366 298', 1.15, '<path d="M64 120H330V275H64z" fill="#fff"/><rect x="113" y="180" width="58" height="56" rx="6" fill="#FCCF95"/><rect x="236" y="178" width="44" height="56" rx="6" fill="#FDE2BF"/><path d="M195 272V188q0-12 12-12t12 12v84z" fill="#8C9CBE" stroke="#4A5F8C" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/><path d="M64 130V275M330 130V275" stroke="#042E84" stroke-width="24"/><path d="M85 31H310q8 0 11 7l36 70q6 14-10 16H46q-15-2-9-16L74 38q3-7 11-7z" fill="#93ABD5" stroke="#042E84" stroke-width="24" stroke-linecap="round" stroke-linejoin="round"/><path d="M124 112V124M266 108V124" stroke="#042E84" stroke-width="22" stroke-linecap="round" stroke-linejoin="round"/><path d="M44 279H349" stroke="#042E84" stroke-width="26" stroke-linecap="round" stroke-linejoin="round"/>'],
  users: ['13 10 375 245', 1.25, '<circle cx="118" cy="72" r="55" fill="@"/><path d="M23 206c0-40 29-68 65-68h62q28 0 43 20c-21 12-35 37-37 56q-1 10-8 10H38q-15 0-15-18z" fill="@"/><circle cx="279" cy="88" r="56" fill="@"/><path d="M178 226c0-38 30-68 68-68h66c38 0 65 32 66 70q0 18-16 18H194q-16 0-16-20z" fill="@"/>'],
  // Community (Vorlage des Eigentümers, 25.12.2026): gefüllte Symbole in einer Farbe
  heartFill: ['0 0 24 24', 1, '<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7Z" fill="@"/>'],
  teamFill: ['0 0 32 22', 1.45, '<circle cx="16" cy="5.6" r="4.6" fill="@"/><path d="M7.6 21c0-5.2 3.6-8.8 8.4-8.8s8.4 3.6 8.4 8.8z" fill="@"/><circle cx="5.8" cy="7.8" r="3.3" fill="@"/><path d="M0 19c0-3.9 2.4-6.5 5.8-6.5 1.1 0 2 .2 2.8.6C6.7 14.7 5.8 16.7 5.6 19z" fill="@"/><circle cx="26.2" cy="7.8" r="3.3" fill="@"/><path d="M32 19c0-3.9-2.4-6.5-5.8-6.5-1.1 0-2 .2-2.8.6 1.9 1.6 2.8 3.6 3 5.9z" fill="@"/>'],
  giftFill: ['0 0 24 24', 1, '<path d="M12 6.4C10.6 1.9 4.9 1.6 5.2 4.7 5.4 6.4 8.4 6.8 12 6.4zM12 6.4C13.4 1.9 19.1 1.6 18.8 4.7 18.6 6.4 15.6 6.8 12 6.4z" stroke="@" stroke-width="2"/><rect x="1.8" y="6.6" width="9.2" height="4.8" rx="1.1" fill="@"/><rect x="13" y="6.6" width="9.2" height="4.8" rx="1.1" fill="@"/><rect x="3.2" y="12.7" width="7.8" height="9.6" rx="1.2" fill="@"/><rect x="13" y="12.7" width="7.8" height="9.6" rx="1.2" fill="@"/>'],
  bagFill: ['0 0 24 24', 1, '<path d="M4.7 7.8h14.6a1 1 0 0 1 1 .9l1 11.4a2.1 2.1 0 0 1-2.1 2.3H4.8a2.1 2.1 0 0 1-2.1-2.3l1-11.4a1 1 0 0 1 1-.9z" fill="@"/><path d="M8 9V6.2a4 4 0 0 1 8 0V9" stroke="@" stroke-width="2.1" stroke-linecap="round"/><path d="M8 10.5V12M16 10.5V12" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>'],
  handsFill: ['8 18 384 256', 1.45, '<path d="M108 44 168 57Q205 38 262 58L292 44 352 122 314 164 232 252Q206 268 178 250L88 160 48 122z" fill="@"/><path d="M84 30 22 112" stroke="@" stroke-width="30" stroke-linecap="round"/><path d="M316 30 378 112" stroke="@" stroke-width="30" stroke-linecap="round"/><path d="M196 52Q160 70 150 98 148 124 178 114L216 94Q262 120 306 162M244 172 278 202M216 204 246 230" stroke="#fff" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>'],
  gearFill: ['0 0 24 24', 1, '<path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4" stroke="@" stroke-width="4.4" stroke-linecap="round"/><circle cx="12" cy="12" r="7.4" fill="@"/><circle cx="12" cy="12" r="3.1" fill="#fff"/>'],
  postFill: ['0 0 24 24', 1, '<rect x="2.5" y="2.5" width="19" height="19" rx="4" fill="@"/><path d="M7.4 8.2h9.2M7.4 12h9.2M7.4 15.8h5.4" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/>'],
  chatFill: ['0 0 24 24', 1, '<path d="M5.5 3h13A3.5 3.5 0 0 1 22 6.5v8a3.5 3.5 0 0 1-3.5 3.5H12l-5 4v-4H5.5A3.5 3.5 0 0 1 2 14.5v-8A3.5 3.5 0 0 1 5.5 3z" fill="@"/><circle cx="7.6" cy="10.5" r="1.3" fill="#fff"/><circle cx="12" cy="10.5" r="1.3" fill="#fff"/><circle cx="16.4" cy="10.5" r="1.3" fill="#fff"/>'],
  helpFill: ['0 0 24 24', 1, '<circle cx="12" cy="12" r="10.5" fill="@"/><path d="M9.2 9.3a2.9 2.9 0 0 1 5.6 1c0 1.9-2.8 2.5-2.8 4M12 17.5v.1" stroke="#fff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>'],
  boxFill: ['0 0 24 24', 1, '<path d="M12 1.8 21.2 6 12 10.3 2.8 6z" fill="@"/><path d="M2.3 7.8 11.1 12v10.2l-8-3.8a1.4 1.4 0 0 1-.8-1.3zM21.7 7.8 12.9 12v10.2l8-3.8a1.4 1.4 0 0 0 .8-1.3z" fill="@"/>'],
  pencilFill: ['0 0 24 24', 1, '<path d="M16 3.1a2.3 2.3 0 0 1 3.2 0l1.7 1.7a2.3 2.3 0 0 1 0 3.2l-1.7 1.7L14.3 4.8zM13 6.1l4.9 4.9L8 20.9l-5.7.8.8-5.7z" fill="@"/>'],
  sendFill: ['0 0 24 24', 1, '<path d="M3.5 3.3 22 12 3.5 20.7 5.5 13.3 14 12 5.5 10.7z" fill="@" stroke="@" stroke-width="1.2" stroke-linejoin="round"/>'],
  more: ['0 0 24 24', 1, '<circle cx="4" cy="12" r="2.3" fill="@"/><circle cx="12" cy="12" r="2.3" fill="@"/><circle cx="20" cy="12" r="2.3" fill="@"/>'],
  home: ['8 0 320 320', 1, '<path d="M157 26q11-8 22 0L298 112q8 7 8 18V284q0 18-18 18H220q-17 0-17-18V215q0-17-17-17H146q-17 0-17 17V284q0 18-18 18H47q-17 0-17-18V130q0-11 8-18z" fill="@"/>'],
  clock: ['0 0 338 320', 1, '<circle cx="168" cy="161" r="127" fill="none" stroke="@" stroke-width="27"/><path d="M168 90V166L222 182" fill="none" stroke="@" stroke-width="28" stroke-linecap="round" stroke-linejoin="round"/>'],
  bolt: ['0 0 258 320', 1, '<path d="M183 24 146 136H224L69 298 107 184H33z" fill="#FEB108" stroke="#FEB108" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>'],
  cal: ['5 5 325 325', 1, '<rect x="37" y="72" width="261" height="236" rx="18" fill="#fff"/><path d="M37 142V90q0-18 18-18H280q18 0 18 18v52z" fill="#EDF4FE"/><rect x="37" y="72" width="261" height="236" rx="18" fill="none" stroke="#042E84" stroke-width="25"/><path d="M37 142H298" stroke="#042E84" stroke-width="25"/><path d="M100 40V94M236 40V94" stroke="#042E84" stroke-width="28" stroke-linecap="round" stroke-linejoin="round"/><rect x="82" y="183" width="43" height="33" rx="12" fill="#042E84"/><rect x="82" y="237" width="43" height="31" rx="12" fill="#042E84"/><circle cx="160" cy="195" r="12" fill="#B4C6EA"/>'],
  handshake: ['8 8 384 284', 1.25, '<path d="M97 32 28 118 88 160 168 255 215 256 314 160 370 118 306 32 262 58Q205 32 168 57z" fill="#EDF4FE"/><path d="M168 57Q130 50 97 32L28 118 84 158" fill="none" stroke="#042E84" stroke-width="24" stroke-linecap="round" stroke-linejoin="round"/><path d="M168 57Q205 32 262 58L306 32 370 118 316 156" fill="none" stroke="#042E84" stroke-width="24" stroke-linecap="round" stroke-linejoin="round"/><path d="M192 46Q160 66 148 94 146 122 178 112L214 92Q262 118 312 164 318 196 286 200 284 226 252 232 244 262 212 254L200 244" fill="none" stroke="#042E84" stroke-width="24" stroke-linecap="round" stroke-linejoin="round"/><path d="M243 170 282 204M216 206 248 234" stroke="#042E84" stroke-width="22" stroke-linecap="round" stroke-linejoin="round"/><path d="M96 188 112 170M126 216 142 198M158 246 174 228" stroke="#042E84" stroke-width="44" stroke-linecap="round" stroke-linejoin="round"/><path d="M98 186 110 172M128 214 140 200M160 244 172 230" stroke="#EDF4FE" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>'],
  // ebenfalls aus dem zweiten Icon-Bild, ohne das kleine Paket davor (in der Kachel zu klein)
  washer: ['-20 36 820 820', 1, '<rect x="82" y="70" width="617" height="752" rx="45" fill="#fff" stroke="#002168" stroke-width="50"/><path d="M82 195H699" stroke="#002168" stroke-width="46"/><circle cx="515" cy="138" r="26" fill="#002168"/><circle cx="602" cy="138" r="27" fill="#002168"/><circle cx="388" cy="490" r="177" fill="#6B93CC" stroke="#002168" stroke-width="50"/><circle cx="388" cy="490" r="117" fill="#124992"/>'],
  bike: ['36 40 1080 740', 1.4, '<circle cx="264" cy="547" r="190" fill="#E1EEFD" stroke="#002168" stroke-width="54"/><circle cx="895" cy="513" r="184" fill="#E1EEFD" stroke="#002168" stroke-width="54"/><path d="M385 190 425 272 264 552 548 580 425 272 745 228 555 562M725 150 895 513" fill="none" stroke="#002168" stroke-width="50" stroke-linecap="round" stroke-linejoin="round"/><path d="M308 164 442 156" stroke="#002168" stroke-width="66" stroke-linecap="round" stroke-linejoin="round"/><path d="M666 93H778q36 0 36 38 0 36-38 38H738L716 100" fill="#7F9FD6" stroke="#002168" stroke-width="46" stroke-linecap="round" stroke-linejoin="round"/>'],
} as const;
export type ArtName = keyof typeof ART;
const camel = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k.replace(/-(\w)/g, (_, c) => c.toUpperCase()), v]));

/** Icon aus dem Satz des Eigentümers; was es dort nicht gibt, als Linie im selben Dunkelblau. Breite Icons ragen links und rechts etwas über `size` hinaus, damit alle gleich hoch wirken. */
export function Glyph({ name, size = 24, color }: { name: IconName | ArtName; size?: number; color?: string }) {
  if (name === 'pin') return <IconFill name="pin" size={size} color={color ?? C.iconBlue} />;
  if (!(name in ART)) return <Icon name={name} size={size} color={color ?? C.iconNavy} strokeWidth={1.9} />;
  const [viewBox, w, src] = ART[name as ArtName], c = color ?? C.iconNavy;
  return (
    <Svg width={size * w} height={size} viewBox={viewBox} fill="none" style={{ flexShrink: 0, marginHorizontal: (size - size * w) / 2 }}>
      {parse(`art-${name}-${look()}`, inkArt(src)).map((e, i) => { const a = camel(e.attrs) as any; if (a.fill === '@') a.fill = c; if (a.stroke === '@') a.stroke = c;
        return e.tag === 'path' ? <Path key={i} {...a} /> : e.tag === 'circle' ? <Circle key={i} {...a} /> : <Rect key={i} {...a} />; })}
    </Svg>
  );
}
