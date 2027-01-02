/**
 * MinNabo design tokens – design 2027, final («ny retning», design/final-2027).
 * Source of truth: design/final-2027/DESIGN_SYSTEM.md + source/mnx.css (the `:root` block and the `.x*` components).
 * The export shape is the one the app grew up with, so every screen keeps compiling; shared keys carry the final
 * values (white page, ink, warm/sand, lime accent). Board-specific keys further down keep their earlier value until
 * the screen that uses them is rebuilt by its group.
 * Rule: NO gradients anywhere in the app. Flat colours only.
 */
import type { TextStyle, ViewStyle } from 'react-native';

// ---------------------------------------------------------------- colours
export const colors = {
  ink: '#0A1740',        // primary text, dark buttons, active chips
  ink2: '#3A4262',       // --ink2: secondary text
  mute: '#61667A',       // --mute: meta text, captions (never lighter for text)
  faint: '#9095A3',      // icons in meta rows, chevrons (not for text)
  line: '#EBEAE6',       // --line: borders, dividers
  line2: '#F2F1EE',      // --line2: inner row dividers, filled fields, soft buttons
  bg: '#FFFFFF',         // --bg: screen background (final 2027: white pages)
  surface: '#FFFFFF',    // cards, sheets, nav
  surface2: '#F2F1EE',   // quiet info boxes (line2)
  warm: '#FBF7F0',       // --warm: icon tiles, soft cards, empty-state circles
  sand: '#F4EDE1',       // --sand: avatars without photo, pills, warm card rings
  sand2: '#EADFCC',      // --sand2: deeper sand (rings on sand)

  lime: '#B8EE3C',       // primary action (btn-lime, FAB, progress), navy text on top
  lime2: '#9BDD2C',
  limeDeep: '#4A7406',   // --lime-d: lime as text/icon on white
  limeTint: '#F1FAD9',   // --lime-t: lime tint backgrounds
  limeDot: '#66A80F',    // dot inside need-pill

  cyan: '#19B8EE',       // avatar ring, accent dots
  cyan2: '#0A74B4',      // btn-cyan bg (white text), focus ring border
  cyanDeep: '#065C8F',   // links
  cyanTint: '#E6F1F8',

  star: '#0A1740',       // 2027: stars are ink
  danger: '#C8302A', dangerTint: '#FCECEA', // --danger / --danger-t
  warn: '#8F5400', warnTint: '#FFF3DC', // --warn / --warn-t
  ok: '#187A42', okText: '#187A42', okTint: '#E6F4EC', // --ok / --ok-t
  toggleOn: '#0A1740', toggleOff: '#8E93A2', // .xtgl off / on
  notifDot: '#C8302A',   // unread badge / bell dot (danger)
  online: '#2FBF62',
  scrim: 'rgba(10,23,64,0.42)', // .xscrim
  viewerBg: 'rgba(5,10,28,0.97)', // fullscreen photo
  viewerSolid: '#050A1C',  // fullscreen photo viewer: solid, so the screen behind never shows through
  vipps: '#FF5B24',      // ONLY the login button

  // component colours (also from mn.css)
  softBg: '#F2F1EE',       // .xbtn.soft (line2), "+4" avatar stack
  dangerBorder: '#F1CFCB', // btn-dangerghost border
  neutralPill: '#F4EDE1',  // .xpill.sand
  savedBg: '#FCECEA',      // .save.on
  heart: '#C8302A',        // .xheart.on (danger)
  control: '#8E93A2',      // .xchk .b / .xopt .rd ring (2 px)
  track: '#F2F1EE',        // bars, tracks (line2)
  progressTrack: '#E8E8E3',// wizard progress / steps
  rangeTrack: '#E8E8E3',
  grabber: '#EBEAE6',      // .xsheet .gr (line)
  headBg: '#FFFFFF', // StartSamtale / Chat header (white pages)
  // Kart 2027: an approximate area is a faint ink disc with a thin ring (.kt-area / .hl / .on)
  mapArea: 'rgba(10,23,64,0.035)', mapAreaRing: 'rgba(10,23,64,0.13)',
  mapAreaHl: 'rgba(10,23,64,0.08)', mapAreaHlRing: 'rgba(10,23,64,0.4)',
  mapAreaOn: 'rgba(10,23,64,0.10)',
  meHalo: 'rgba(10,116,180,0.16)', // .kt-me – my own spot
  openerBorder: '#BFE3F4',  // StartSamtale opener chips
  halo: 'rgba(184,238,60,0.18)', // avatar halo
  pulseCyan: 'rgba(25,184,238,0.45)',
  onInk75: 'rgba(255,255,255,0.75)',
  onInk08: 'rgba(255,255,255,0.08)', // Mottatte tilbud mini stats
  footTint: '#FBFCFA',
  barMute: '#9AA3B5',      // Sammenlign price bars (not lowest)
  bestTint: '#FFF2D9', bestText: '#8A5200', // "Best vurdert" marker      // group card footer (Mottatte tilbud)
  stampOkBorder: 'rgba(43,143,78,0.5)',  // Avtale "AVTALT" stamp
  stampOkText: 'rgba(29,110,58,0.72)',
  stampOkBg: 'rgba(227,245,232,0.35)',
  stampOffBorder: 'rgba(194,48,41,0.55)', // Avtale "AVLYST" stamp
  stampOffText: 'rgba(194,48,41,0.8)',
  stampOffBg: 'rgba(253,235,233,0.45)',
  edgeOff: '#D9DDE4',       // cancelled agreement edge
  warnDark: '#7A4800',      // "Endringer må avtales" note text
  dangerDark: '#8E2A24',    // cancelled banner sub text
  unreadConvBorder: '#D5EFA0', // Innboks unread card ring
  onlineDot: '#2FBF62',    // chat header "Aktiv nå"
  okBorder: '#8FD3A6',     // accepted time card / offer
  onInk62: 'rgba(255,255,255,0.62)', // Jobbdag hero labels
  onInk55: 'rgba(255,255,255,0.55)',
  onInk07: 'rgba(255,255,255,0.07)',
  onInk10: 'rgba(255,255,255,0.1)',
  onInk16b: 'rgba(255,255,255,0.16)',
  limeHalf: 'rgba(184,238,60,0.5)',
  liveGreen: '#4FA81C',      // Jobbdag "I gang" dot
  stopBg: 'rgba(242,84,45,0.16)', stopBorder: 'rgba(242,84,45,0.35)', stopText: '#FFB39F',
  afterTag: 'rgba(59,115,0,0.78)',
  vacBorder: '#F5DDAE',      // Profil feriemodus banner
  vacText: '#7A4700',
  vippsIdBg: '#FFE6DC',      // Profil "Vipps-ID" verification chip
  vippsIdFg: '#C2410C',
  starOff: '#D8DCE3',        // empty review star
  rateStarOff: '#C9CBD1',    // Vurdering 2027: an unpicked big star (.vu-star)
  rateStarDim: '#D5D6DA',    // Vurdering 2027: an empty star in «Slik vises den» (.vu-rs .off)
  dotIdle: '#C9CFD8',        // portfolio viewer dots
  lockChipText: '#B23A0E',
  dotMute: '#B4B8C3',        // Mine oppføringer: the grey status dot of a paused / ended row (.xlr .st .d)   // Rediger profil "Fra Vipps" chip (bg vippsIdBg)
  coverBg: '#E3F2D0',        // Nabolag cover art
  coverHillLime: 'rgba(155,221,44,0.35)',
  coverHillCyan: 'rgba(25,184,238,0.22)',
  coverRing: 'rgba(10,23,64,0.18)',
  coverDot: 'rgba(30,134,244,0.6)',
  strike: '#C3C9D4',          // done checklist line-through
  chipBorderSoft: 'rgba(10,23,64,0.12)', // Trygg tur time chips
  onInk86: 'rgba(255,255,255,0.86)',     // Trygg tur live details
  sosText: '#8E1F19',
  jurBorder: '#E0B35A',        // Vilkår lawyer placeholder (dev only)
  jurBg: '#FFF8EA',          // Sikkerhet "Er du i akutt fare?"
  bigOkRing: 'rgba(143,210,42,0.35)', // Fullføring check outline
  okBannerBorder: '#BFE5C9', // chat "Avtale inngått" banner
  okBannerText: '#2E5A3A',
  dateChipBg: 'rgba(10,23,64,0.06)', // chat day chip
  reactSel: 'rgba(25,184,238,0.35)', // selected bubble ring
  readTick: '#B8EE3C',     // read ticks on dark bubbles
  todayBg: '#F8FDEB',      // Mine avtaler week strip: today
  todayBorder: '#9BDD2C',
  dashedCardBg: 'rgba(255,255,255,0.6)',
  budgetBg: '#F2FBDF',     // Oppdragsdetaljer budget card
  mapBg: '#ECEDE7',        // approximate-area map
  mapZone: 'rgba(10,23,64,0.08)', // the approximate circle on a real map
  mapWater: '#DCE6EA',
  mapPark: '#E2E8D9',
  areaFill: 'rgba(10,23,64,0.08)',
  areaBorder: 'rgba(10,23,64,0.35)',
  galleryCap: 'rgba(10,23,64,0.62)', // gallery caption chip
  glassLight: 'rgba(255,255,255,0.85)', // gallery counter / save
  previewBorder: '#D5E9A8', // Gi tilbud preview card
  previewBg: '#F7FCEB',
  starTint: '#FFF4D6',     // Varsler review icon
  muteIcon: '#46506A',     // Varsler withdrawn icon / annet
  unreadBg: '#F1F9FE',     // Varsler unread row
  tagBg: '#F0F0EC',        // Varsler category tag
  barIdle: '#DADFE6',      // ForMeg counter bars
  barDone: '#B6BDCA',
  artDeco: 'rgba(255,255,255,0.35)', // decorative circles on big category art
  skillBg: 'rgba(255,255,255,0.8)',  // ForMeg skill chips
  stackBorder: 'rgba(10,23,64,0.05)', // ForMeg card border
  dashed: '#C9CFD9',       // photo-add / dash-card border, dots
  placeholder: '#8D92A0',  // input placeholder
  verified: '#0A1740',
  typingDot: '#9095A3',
  offerBorder: '#CDEB93',  // inline offer card in chat
  chipLimeBorder: '#BFE07F',
  chipCyanBorder: '#9FD5EF',
  white: '#FFFFFF',
  hairline: 'rgba(10,23,64,0.035)',
  navHairline: 'rgba(10,23,64,0.05)',
  iconBtnBg: 'rgba(255,255,255,0.9)',
  glassBg: 'rgba(255,255,255,0.82)',
  glassBorder: 'rgba(255,255,255,0.6)',
  // nav + chat header. Android has no blur behind it, so 93 % white left the content under the bar readable
  // through it (2026-11-18): solid there.
  navBg: '#FFFFFF', // `.xtab` – solid white bar with a notch round the raised + button
  footBg: '#FFFFFF',          // solid: content scrolling under a bar must not show through (asked 2026-11-17)
  onDark16: 'rgba(255,255,255,0.16)', // selected chip icon circle
  spinnerTrackDark: 'rgba(10,23,64,0.2)',
  spinnerTrackLight: 'rgba(255,255,255,0.3)',
  focusRing: 'rgba(10,23,64,0.08)',
  inkRing08: 'rgba(10,23,64,0.08)', // Husstand 2027: the code cell where the next letter goes (`.hs-cell.cur`)
  errorRing: 'rgba(194,48,41,0.1)',
  selectRing: 'rgba(10,23,64,0.08)',
  // chat offer card (Chat.dc.html .offer)
  offerCardBorder: '#C9E8F6',
  offerHeadBg: '#F1F8E3',
  offerAcceptedBorder: '#8FD3A6',
  offerDeclinedIcon: '#9AA2B3',
  caveatText: '#6E4300',
  // welcome (Main.dc.html)
  welcomeBlob: '#E6F4FB',
  accentBlue: '#1E86F4',
  // consent (Samtykke.dc.html)
  consentOnBorder: '#CDEBA0',
  consentOnBg: '#FBFEF4',
  limeSoft: '#EEF6E4',   // --grad-soft decorative circle
  limeBlob: 'rgba(255,255,255,0.3)',   // soft circle on a lime card (share card)
  onLime20: 'rgba(255,255,255,0.45)',  // chip on a lime card
  onLime35: 'rgba(10,23,64,0.2)',      // empty star on a lime card
  // setup (Oppsett.dc.html)
  radarFill: 'rgba(184,238,60,0.14)',
  radarRing: 'rgba(184,238,60,0.35)',
  radarSweep: 'rgba(184,238,60,0.55)',
  onInk72: 'rgba(255,255,255,0.72)',
  onInk90: 'rgba(255,255,255,0.9)',   // "Før" label on photos
  onInk12: 'rgba(255,255,255,0.12)',
  onInk25: 'rgba(255,255,255,0.25)',  // talemelding track on my own (dark) bubble
  confettiGreen: '#63E08A',
  confettiLime: '#C6F43C',
  // oppdrag home
  reachRingOn: 'rgba(184,238,60,0.28)',
  locButtonBg: 'rgba(255,255,255,0.85)',
  onInk78: 'rgba(255,255,255,0.78)',
  onInk14: 'rgba(255,255,255,0.14)',
  lavender: '#46379E',     // avatar d / Innboks + Personvern icon tiles
  lavenderTint: '#E8E3FB',
  // Vipps login sheet (LoggInn.dc.html)
  vippsTint: '#FFF1EB',
  vippsDeep: '#B53A0F',
  vippsRing: 'rgba(255,91,36,0.14)',
  vippsTrack: 'rgba(255,91,36,0.16)',
  // youth account (Ungdomskonto / OppdragUng)
  onInk82: 'rgba(255,255,255,0.82)',
  infoBorder: '#B6DFF2',
  // Legg ut wizard (LeggUt.dc.html)
  wizardHeaderBg: '#FFFFFF', // solid like footBg (2026-11-17); white pages in the final design
  suggestBorder: '#BFD6A0',
  photoClose: 'rgba(10,23,64,0.72)',
  mapGreen: '#E8F2E1',
  mapGrid: 'rgba(10,23,64,0.045)',
  mapLake: '#CFE8F6',
  mapZoneBorder: 'rgba(110,180,10,0.55)',
  dateErrBorder: '#E7A7A2',
  todOnBg: '#F6FCEA',
  offerInfoBorder: '#D3EE9C',
  wizardRing: 'rgba(184,238,60,0.3)',
  previewMap: '#EEF1EC',
  // Fellesskap
  heroBlobLime: 'rgba(184,238,60,0.35)',
  heroBlobCyan: 'rgba(25,184,238,0.18)',
  heroDash: 'rgba(10,23,64,0.16)',
  logoDash: '#BFC6D2',
  comingBg: 'rgba(255,255,255,0.5)',
  // Fellesskap final 2027 (Ny-Fellesskap `.fe-alert`, `.fe-tb.ht`, `.fe-imgs .cnt`)
  feAlertBg: '#FFF6D6',    // the farevarsel card
  feAlertTile: '#F7C948',  // its icon tile and the «Gult farevarsel» pill
  feAlertInk: '#4A3600',   // its title and icon
  feAlertSub: '#6B5410',   // its sub line and chevron
  feHeroBg: '#F6E7D3',     // «Lokale helter» tier pill and «Takket»
  feHeroInk: '#7A4A12',
  feHeroIcon: '#C26A12',
  fePhotoCount: 'rgba(10,23,64,0.62)', // «1/2» on a feed photo

  // ---- design 2027 «Stille» (design/2027/screens/mn27.css) ----
  card: '#FFFFFF',       // cards, groups, sheets, inputs
  fill: '#F2F1EE',       // --line2: soft buttons, search fields, neutral tiles
  fill2: '#EBEAE6',      // progress tracks (line)
  soft: '#9095A3',       // decoration only (dots, inactive tab icons) – never body text
  stagePaper: '#ECEDE7', // paper stage panel (LoggInn, Oppsett, Suspendert)
  // Logg inn stage (design/2027/screens/LoggInn.dc.html)
  onInk18: 'rgba(255,255,255,0.18)',
  onInk22: 'rgba(255,255,255,0.22)',
  onInk35: 'rgba(255,255,255,0.35)',
  onInk50: 'rgba(255,255,255,0.5)',
  vippsRingLine: 'rgba(255,91,36,0.55)', // the ring that pulses round the Vipps tile while we wait
  calmRing: 'rgba(10,23,64,0.08)',      // the two rings round the calm icon (avbrutt, feil, stengt)
  calmRingFar: 'rgba(10,23,64,0.05)',
  // Oppsett › Hvor bor du?: the three reach rings (kommune, nabokommuner, Innlandet) on the area map
  reachR1: 'rgba(184,238,60,0.4)',
  reachR1Line: 'rgba(10,23,64,0.3)',
  reachR2: 'rgba(10,23,64,0.04)',
  reachR2Line: 'rgba(10,23,64,0.1)',
  reachR3: 'rgba(10,23,64,0.035)',
  reachR3Line: 'rgba(10,23,64,0.08)',
  reachR2On: 'rgba(184,238,60,0.34)',
  reachR3On: 'rgba(184,238,60,0.26)',
  reachLineOn: 'rgba(10,23,64,0.28)',
  caseNowDot: '#E08A00', // Suspendert: the blinking dot on «Vi ser på saken»
  locPulse: 'rgba(10,23,64,0.4)', // the pulse round «Bruk posisjonen min» while it looks
  storyBarTrack: 'rgba(10,23,64,0.12)', // `.st-bar .trk` behind the story progress
  // Velkommen story stages (Main.dc.html)
  onInk05: 'rgba(255,255,255,0.05)',
  onInk66: 'rgba(255,255,255,0.66)',
  onInk70: 'rgba(255,255,255,0.7)',
  jdTrack: '#25305A', // Jobbdag 2027 status steps not reached yet (on the ink card)
  onInk60: 'rgba(255,255,255,0.6)',
  chipOnMap: 'rgba(255,255,255,0.92)',
  zoneLime: 'rgba(184,238,60,0.32)',
  zoneRing: 'rgba(10,23,64,0.28)',
  zonePulse: 'rgba(10,23,64,0.14)',
  limeD: '#4A7406', limeT: '#F1FAD9', // --lime-d / --lime-t
  limeInk: '#3D5A0A', // dark olive text on lime-t (Meg › Feriemodus «Du blir synlig igjen …», .mg-feb)
  blue: '#1F5FA8', blueD: '#18467E', blueT: '#E8F0FA', // --blue / --blue-t: official MinNabo account, proposals
  red: '#C8302A',        // unread badges, «Haster» dot, filled heart (danger)
  // Legg ut 2027 (LeggUt.dc.html)
  urgentT: '#FCEDE9',     // «Det haster» card when on (.lu-urg.on)
  urgentSub: '#6B4A44',   // its sub line when on
  zoneFill: 'rgba(184,238,60,0.34)',   // .lu-zone – the approximate area on the map
  zoneLine: 'rgba(59,115,0,0.55)',     // its ring
  zoneGhost: 'rgba(255,255,255,0.35)', // .lu-zone.ghost – no area chosen yet
  zoneGhostLine: 'rgba(10,23,64,0.35)',
  zoneOfferFill: 'rgba(10,116,180,0.15)', // .lt-zone – a «Tilbyr hjelp» reach circle, in the offer blue
  zoneOfferLine: 'rgba(6,92,143,0.5)',
  blueRing: '#8CC8EE',  // .lt-hero.on – the chosen hero tile's ring in «Tilbyr hjelp»
  dangerT: '#FCECEA', warnT: '#FFF3DC', okT: '#E6F4EC',
  tagNeed: '#66A80F', tagWarn: '#D08700',
  tabIcon: '#5F6476', tabLabel: '#5F6476', // .xtab inactive icon + label
  skeleton: '#F2F1EE',    // .xsk (line2)
  skeletonHi: '#F8F8F6',  // .xsk highlight band (a flat pulse in RN – no gradients)
  dotIdle27: '#CFCFC9',  // page dots
  online27: '#2FBF62',
  urgentOnInk: '#FF6B5E', // «Haster» dot on an ink card
  // the photo count on a thumb (`.hj-cnt`)
  photoCount: 'rgba(10,23,64,0.74)',
  pressTint: 'rgba(10,23,64,0.04)', // a pressed list row (Meldinger `.ml-cv:active`)
  searchMark: '#F4E9B8',            // the matched word in a search hit (Meldinger `.ml-mark`)
  chatBg: '#F2F1EC',                // the thread and composer behind the bubbles (Chat `.ch-sc`, `.ch-comp`)
  chatQuoteMine: 'rgba(255,255,255,0.12)', // a quoted message inside my ink bubble (`.bub.me .ch-q`)

  // ---- design 2027 final (source/mnx.css) – component rings and chrome ----
  ringIb: '#DCDDE3',     // .xib ring, .lu-opt ring, .hj-seg ring
  ringChip: '#CFD1D8',   // .xchip ring
  ringInput: '#C3C6CF',  // .xin ring, .xlink ring
  ringCard: '#E3E3E7',   // .xcard ring
  ringControl: '#8E93A2', // radio / checkbox ring, toggle off
  tabLine: '#E3E2DE',    // .xtab top line round the notch

  // ---- G3 listing detail (Ny-Oppdrag `.od-*`, Ny-TjenesteDetaljer `.xd-*`, Ny-MineTilbud) ----
  odNavBtn: 'rgba(255,255,255,0.95)', // .od-gal .xib – the round buttons on the photo
  odCount: 'rgba(10,23,64,0.62)',     // .od-gal .cnt – «1 / 3» on the photo
  odNoPhotoIcon: '#B9A98E',           // .od-gal.none .ph0 .i – the box icon when there are no photos
  odNoPhotoText: '#6F6044',           // .od-gal.none .ph0 – «Ingen bilder»
  odSentText: '#155E35',              // .od-state.sent – «Du har gitt tilbud» on okTint
  odPauseText: '#6B3F00',             // .od-state.pause – on warnTint
  odFreeText: '#3D5A0A',              // .od-state.free – «Ledig igjen» on limeTint
  odMapBg: '#E9EEE6',                 // .od-map – the drawn approximate-area map
  odMapZone: 'rgba(184,238,60,0.35)', // .od-map .zone
  odMapRing: 'rgba(92,138,12,0.5)',   // .od-map .zone ring
  odMapLabel: '#6B7A66',              // .od-bigmap .lb – street names on the big map
  odQaLine: '#B8EE3C',                // .td-qa p – the lime rule beside an answer
  tabHome: '#0A1740',    // .xtab::after – the home-indicator bar drawn in the design (iOS draws its own)
  mapLabel: '#46647A',   // map water and place labels
  // ---- final 2027, group G5 (Ny-Kart, Ny-Varsler) ----
  kmBase: '#E8EDE4',                    // .km – the land under the map tiles while they load
  kmDisc: 'rgba(10,23,64,0.08)',        // .km-ar .z – an area's faint disc
  kmDiscRing: 'rgba(10,23,64,0.18)',    // its 1.5 px ring
  kmDiscOn: 'rgba(184,238,60,0.3)',     // .km-ar.on .z – the chosen area (lime tint, lime-d ring)
  kmName: 'rgba(255,255,255,0.85)',     // .km-ar .n – the place name's backing
  vsUsers: '#8A6D3B',                   // .ic-users – a reply on an oppslag (Varsler badge)
  photoGlass: 'rgba(255,255,255,0.92)', // .xheart on photos
  ubHeart: 'rgba(255,255,255,0.95)',  // Ukas bilde: the heart button on a photo (.ub-ht)
  ubShade: 'rgba(10,23,64,0.38)',     // Ukas bilde: flat shade over the leading photo so the white title reads (the design's gradient, made flat)
  // G14 Ungdom: the white veil while a code or the account is being made (Ny-Ungdomskonto busy state), the ring
  // of the youth home search field (`.uh-s`), and the soft halo round the «På Trygg tur» dot (`.fs-tt .d`)
  busyVeil: 'rgba(255,255,255,0.92)',
  youthSearchRing: '#D4D6DD',
  tripDotHalo: 'rgba(43,180,92,0.2)',
  offlineBar: '#0A1740', // .ts-off offline banner (ink)
  emptyIcon: '#FBF7F0',  // .xempty .ei circle (warm)
  photoIcon: '#B9A98E',  // .xjob .ph – the category icon on a warm tile when there is no photo

  // ---- G10 Legg ut (Ny-LeggUt `.wz-*`, Ny-LeggUtValg `.lv-*`, Ny-Publisert `.pb-*`) ----
  wzMapLand: '#E8EDE4',               // .wz-map – the drawn approximate-area map
  wzMapLake: '#CFE0EA',               // .wz-map .lake
  wzMapZone: 'rgba(10,23,64,0.10)',   // .wz-map .z – the approximate circle
  wzMapZoneRing: 'rgba(10,23,64,0.3)', // its 2 px ring
  wzBlurPatch: 'rgba(255,255,255,0.15)', // .wz-ph .im .bl – a hidden part of a photo (thumb)
  wzBlurRing: 'rgba(255,255,255,0.8)',  // .lu-pv .bl ring in the photo sheet
  wzBlurHint: 'rgba(10,23,64,0.8)',     // .lu-pv .hint «Trykk der du vil skjule noe»
  wzBusyBg: 'rgba(255,255,255,0.92)',   // .lu-busy – «Publiserer …» over the wizard

  // ---- G7 Tilbud og avtale (Ny-MottatteTilbud, Ny-TilbudDetaljer, Ny-Sammenlign, Ny-Avtale, Ny-Jobbdag) ----
  xaStepDot: '#2A355A',               // .jd-tl .s .d – a Jobbdag step not reached yet (on the ink hero)
  xaStepLine: 'rgba(255,255,255,0.2)', // .jd-tl:before – the line between the steps
  xaStepTodo: 'rgba(255,255,255,0.55)', // .jd-tl .s – the label of a step not reached yet
  xaHeroSub: 'rgba(255,255,255,0.8)',  // .jd-hero p
  xaNowRing: 'rgba(184,238,60,0.5)',   // .jd-tl .s.now .d – the lime halo round the current step
  // ---- G8 Etter jobben (Ny-Vurdering, Ny-MineAvtaler, Ny-AretDitt) ----
  vuStarOff: '#D2D4DA',  // .vu-st button – an unpicked big star
  vuStarOn: '#F2B300',   // .vu-st button.on – a picked star (the only gold star in the app)
  liveHalo: 'rgba(184,238,60,0.25)', // .ma-live .d – the lime ring round the «Pågår» dot
  adTrack: 'rgba(127,127,127,0.35)', // .ad-prog i – an unseen page in Året ditt (on every page colour)
  onInk80: 'rgba(255,255,255,0.8)', // .ff-prev small – the line on the takkekort preview
  adCard: 'rgba(255,255,255,0.08)',  // .ad-card – the numbers card on the last Året ditt page
  adCardLine: 'rgba(255,255,255,0.12)', // .ad-card .row divider
  adGhostRing: 'rgba(255,255,255,0.5)', // «Spill av igjen» ring on navy

  // ---- G9 Chat (Ny-Chat, Ny-MinNabo, Ny-ArrangementChat) ----
  chatOnline: '#2BB45C',              // .xch-hd .xav .on – the «Aktiv nå» dot on the face in the header
  chatSpeed: 'rgba(255,255,255,0.2)',  // .xm .vo .sp – the speed pill inside a talemelding
  // ---- G13 Trygghet + Innstillinger og hjelp (values from each design/final-2027/source board) ----
  skLive: 'rgba(184,238,60,0.14)',  // .sk-live – the «vet hvor du er» strip on the Trygg tur card
  onInk85: 'rgba(255,255,255,0.85)', // .sk-who – «Ola og Nora får SMS»
  rpBusy: 'rgba(255,255,255,0.92)', // Rapporter «Sender …» cover (`.lu-busy`)
} as const;

/**
 * Partner monogram tiles on Fellesskap (`.t-g` … `.t-h` in Ny-Fellesskap): a soft tint and a deep text colour.
 * A partner without a logo gets one of these by its id, so the same business always has the same colour.
 */
export const partnerTints = [
  { bg: '#E3EAD9', fg: '#33461F' },
  { bg: '#DCE6EE', fg: '#1F3C55' },
  { bg: '#EDE7D6', fg: '#4F4320' },
  { bg: '#DBE8E4', fg: '#1E463D' },
  { bg: '#E6E2F0', fg: '#3B3160' },
  { bg: '#EEE3DA', fg: '#5A3A24' },
  { bg: '#F2DEDF', fg: '#6B2B31' },
] as const;

/** Category tiles (stand-in for listing photos). Design 2027: every tile is neutral – fill bg, ink icon (.th). */
export const categoryColors = {
  hage:        { bg: '#F0F0EC', fg: '#0A1740' },
  rengjoring:  { bg: '#F0F0EC', fg: '#0A1740' },
  flytting:    { bg: '#F0F0EC', fg: '#0A1740' },
  transport:   { bg: '#F0F0EC', fg: '#0A1740' },
  montering:   { bg: '#F0F0EC', fg: '#0A1740' },
  snomaking:   { bg: '#F0F0EC', fg: '#0A1740' },
  maling:      { bg: '#F0F0EC', fg: '#0A1740' },
  dyrepass:    { bg: '#F0F0EC', fg: '#0A1740' },
  data:        { bg: '#F0F0EC', fg: '#0A1740' },
  arrangement: { bg: '#F0F0EC', fg: '#0A1740' },
  annet:       { bg: '#F0F0EC', fg: '#0A1740' },
  snekring:    { bg: '#F0F0EC', fg: '#0A1740' },
  vinduspuss:  { bg: '#F0F0EC', fg: '#0A1740' },
  bilpleie:    { bg: '#F0F0EC', fg: '#0A1740' },
  handling:    { bg: '#F0F0EC', fg: '#0A1740' },
  leksehjelp:  { bg: '#F0F0EC', fg: '#0A1740' },
  husvakt:     { bg: '#F0F0EC', fg: '#0A1740' },
  ved:         { bg: '#F0F0EC', fg: '#0A1740' },
  bortkjoring: { bg: '#F0F0EC', fg: '#0A1740' },
  sykkel:      { bg: '#F0F0EC', fg: '#0A1740' },
  matlaging:   { bg: '#F0F0EC', fg: '#0A1740' },
  selskap:     { bg: '#F0F0EC', fg: '#0A1740' },
  barnevakt:   { bg: '#F0F0EC', fg: '#0A1740' },
} as const;
export type CategoryId = keyof typeof categoryColors;

export const categoryLabels: Record<CategoryId, string> = {
  hage: 'Hage', rengjoring: 'Rengjøring', flytting: 'Flytting/bæring',
  transport: 'Transport/levering', montering: 'Montering', snomaking: 'Snømåking',
  maling: 'Maling/vedlikehold', dyrepass: 'Dyrepass', data: 'Datahjelp',
  arrangement: 'Arrangementshjelp', annet: 'Annet',
  snekring: 'Snekring/småreparasjoner',
  vinduspuss: 'Vinduspuss',
  bilpleie: 'Bilpleie',
  handling: 'Handling og ærender',
  leksehjelp: 'Leksehjelp',
  husvakt: 'Hus- og plantevakt',
  ved: 'Ved og fyring',
  bortkjoring: 'Bortkjøring og rydding',
  sykkel: 'Sykkelreparasjon',
  matlaging: 'Matlaging og baking',
  selskap: 'Selskap og følge',
  barnevakt: 'Barnevakt',
};

/**
 * Avatar fallback colours (initials). Final 2027 (`.xav`): every avatar without a photo is ink2 initials on sand,
 * so the keys only stay for call sites that still pass one.
 */
const SAND_AVATAR = { bg: '#F4EDE1', fg: '#3A4262' } as const;
export const avatarColors = {
  a: SAND_AVATAR, b: SAND_AVATAR, c: SAND_AVATAR, d: SAND_AVATAR,
  e: SAND_AVATAR, f: SAND_AVATAR, g: SAND_AVATAR, me: SAND_AVATAR,
} as const;

// ---------------------------------------------------------------- type
// expo: @expo-google-fonts/bricolage-grotesque + @expo-google-fonts/figtree
export const fonts = {
  displayMedium: 'BricolageGrotesque_500Medium',
  displaySemi: 'BricolageGrotesque_600SemiBold',
  display: 'BricolageGrotesque_700Bold',
  displayHeavy: 'BricolageGrotesque_800ExtraBold',
  body: 'Figtree_400Regular',
  bodyMedium: 'Figtree_500Medium',
  bodySemi: 'Figtree_600SemiBold',
  bodyBold: 'Figtree_700Bold',
  bodyHeavy: 'Figtree_800ExtraBold',
} as const;

// letterSpacing in CSS was em; converted to px at that size.
export const text = {
  display42: { fontFamily: fonts.display, fontSize: 42, lineHeight: 43, letterSpacing: -1.47, color: colors.ink },
  h1: { fontFamily: fonts.display, fontSize: 30, lineHeight: 32.4, letterSpacing: -1.05, color: colors.ink }, // .xh1 tab-root page title
  h2:   { fontFamily: fonts.display, fontSize: 24, lineHeight: 27, letterSpacing: -0.6, color: colors.ink },
  h3: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 20, letterSpacing: -0.16, color: colors.ink }, // .xh3
  sectionTitle: { fontFamily: fonts.display, fontSize: 21, lineHeight: 24.15, letterSpacing: -0.525, color: colors.ink }, // .xh2 section heading
  h4: { fontFamily: fonts.bodySemi, fontSize: 16.5, lineHeight: 21, color: colors.ink },
  cardTitle: { fontFamily: fonts.bodySemi, fontSize: 15.5, lineHeight: 19.4, letterSpacing: -0.155, color: colors.ink }, // list/card row title (15.5/600)
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22.5, color: colors.ink }, // body 15/1.5
  bodySemi: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 20, color: colors.ink },
  meta: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18.9, color: colors.mute }, // .xsm
  eyebrow: { fontFamily: fonts.bodyBold, fontSize: 13, lineHeight: 13, letterSpacing: 0.78, textTransform: 'uppercase', color: colors.mute }, // .xseth
  price: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, color: colors.ink },
  button: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 16, letterSpacing: -0.16 },
  buttonSm: { fontFamily: fonts.bodySemi, fontSize: 14.5, lineHeight: 14.5 },
  pill: { fontFamily: fonts.bodySemi, fontSize: 12, lineHeight: 12 }, // .xpill
  chip: { fontFamily: fonts.bodyMedium, fontSize: 14, lineHeight: 14 },
  tabLabel: { fontFamily: fonts.bodyMedium, fontSize: 11, lineHeight: 11 },
  label: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 16.8, color: colors.ink }, // .xlab
  input: { fontFamily: fonts.body, fontSize: 16, color: colors.ink },
  amount: { fontFamily: fonts.display, fontSize: 34, letterSpacing: -0.68, color: colors.ink },
  display34: { fontFamily: fonts.display, fontSize: 34, lineHeight: 35, letterSpacing: -1.19, color: colors.ink },
  num: { fontFamily: fonts.display, fontSize: 22, lineHeight: 24, letterSpacing: -0.44, color: colors.ink },
  brand: { fontFamily: fonts.display, fontSize: 20, lineHeight: 20, letterSpacing: -0.6, color: colors.ink },
  buttonLg: { fontFamily: fonts.bodySemi, fontSize: 16.5, lineHeight: 16.5 },
  link: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 15, color: colors.ink, textDecorationLine: 'underline' },
  note: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18.85, color: colors.mute }, // .xnote
  subbarTitle: { fontFamily: fonts.bodyBold, fontSize: 17, lineHeight: 20.4, letterSpacing: -0.17, color: colors.ink }, // .xtop h1
  rowTitle: { fontFamily: fonts.bodyMedium, fontSize: 15.5, lineHeight: 19.4, color: colors.ink }, // .xset .tx b
  // Kart 2027: the count in an area (.kt-mk), its name (.kt-nm), the card rail (.kt-card) and the pills (.kt-pill)
  mapCount: { fontFamily: fonts.bodySemi, fontSize: 13.5, lineHeight: 16, color: colors.ink },
  mapName: { fontFamily: fonts.bodyMedium, fontSize: 12.5, lineHeight: 15, color: colors.ink2 },
  mapCardTitle: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 19.5, letterSpacing: -0.15, color: colors.ink },
  mapPill: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 17, color: colors.ink },
  pillTag: { fontFamily: fonts.bodySemi, fontSize: 12.5, lineHeight: 15, color: colors.ink2 },
  rowSub: { fontFamily: fonts.body, fontSize: 13, lineHeight: 16.9, color: colors.mute }, // .xset .tx small
  metaBold: { fontFamily: fonts.bodyBold, fontSize: 13, lineHeight: 17.5, color: colors.ink },
  hint: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.mute },
  help: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18.2, color: colors.mute },
  error: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 18, color: colors.danger },
  chipSm: { fontFamily: fonts.bodyMedium, fontSize: 13.5, lineHeight: 13.5 },
  segment: { fontFamily: fonts.bodyMedium, fontSize: 14.5, lineHeight: 14.5 },
  tab: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 15 }, // .xtabs button
  day: { fontFamily: fonts.bodyBold, fontSize: 13, lineHeight: 13 },
  kvLabel: { fontFamily: fonts.body, fontSize: 15, lineHeight: 20, color: colors.mute },
  kvValue: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 20, color: colors.ink },
  bubble: { fontFamily: fonts.body, fontSize: 15.5, lineHeight: 22 },
  time: { fontFamily: fonts.bodyMedium, fontSize: 12, lineHeight: 14, color: colors.mute },
  system: { fontFamily: fonts.bodySemi, fontSize: 13, lineHeight: 16, color: colors.ink2 },
  toast: { fontFamily: fonts.bodyMedium, fontSize: 14.5, lineHeight: 18.85, color: colors.white }, // .xtoast
  toastAction: { fontFamily: fonts.bodyBold, fontSize: 14, lineHeight: 14, color: colors.lime }, // .xtoast button
  count: { fontFamily: fonts.bodyBold, fontSize: 11, lineHeight: 18, color: colors.white }, // .xtab .bd
  pillLg: { fontFamily: fonts.bodySemi, fontSize: 13, lineHeight: 13 },
  verified: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 13 },
  tag: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 13, color: colors.mute },
  stars: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 14, color: colors.ink },
  statLabel: { fontFamily: fonts.body, fontSize: 13, lineHeight: 17, color: colors.mute },
  avatar: { fontFamily: fonts.display, letterSpacing: 0 }, // .xav initials: Bricolage 700
  dialogTitle: { fontFamily: fonts.display, fontSize: 20, lineHeight: 24, letterSpacing: -0.4, color: colors.ink }, // confirm sheets use the sheet title
  stateBody: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18.9, color: colors.mute }, // .xempty .xsm
  offerTitle: { fontFamily: fonts.display, fontSize: 16, lineHeight: 17.6, letterSpacing: -0.16, color: colors.ink },
  offerPrice: { fontFamily: fonts.display, fontSize: 38, lineHeight: 38, letterSpacing: -1.33, color: colors.ink },
  fact: { fontFamily: fonts.bodyBold, fontSize: 13, lineHeight: 13 },
  offerDesc: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20.3, color: colors.ink2 },
  small: { fontFamily: fonts.body, fontSize: 12, lineHeight: 15, color: colors.mute },
  stepLabel: { fontFamily: fonts.bodyBold, fontSize: 12.5, lineHeight: 12.5 },
  stepNum: { fontFamily: fonts.display, fontSize: 14, lineHeight: 14 },
  consent: { fontFamily: fonts.bodySemi, fontSize: 15.5, lineHeight: 21.7, color: colors.ink },
  more: { fontFamily: fonts.bodyMedium, fontSize: 14, lineHeight: 14, color: colors.mute },
  explain: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 20.25, color: colors.ink2 },
  infoBox: { fontFamily: fonts.bodyMedium, fontSize: 13.5, lineHeight: 19.6, color: colors.cyanDeep },
  stamp: { fontFamily: fonts.bodySemi, fontSize: 12, lineHeight: 15, color: colors.okText },
  wizardTop: { fontFamily: fonts.bodyBold, fontSize: 14, lineHeight: 14, color: colors.mute },
  roleTitle: { fontFamily: fonts.display, fontSize: 17.5, lineHeight: 21, letterSpacing: -0.26, color: colors.ink },
  roleDesc: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18.9, color: colors.mute },
  counter: { fontFamily: fonts.bodySemi, fontSize: 12.5, lineHeight: 15, color: colors.faint },
  lockedField: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 20, color: colors.ink2 },
  locTitle: { fontFamily: fonts.bodyBold, fontSize: 16.5, lineHeight: 19.8, color: colors.white },
  locSub: { fontFamily: fonts.body, fontSize: 13, lineHeight: 17.5, color: colors.onInk72 },
  okChip: { fontFamily: fonts.bodySemi, fontSize: 14.5, lineHeight: 18, color: colors.okText },
  optionName: { fontFamily: fonts.bodySemi, fontSize: 15.5, lineHeight: 20, color: colors.ink },
  orLine: { fontFamily: fonts.bodySemi, fontSize: 13, lineHeight: 13, color: colors.faint },
  tipBox: { fontFamily: fonts.bodySemi, fontSize: 13.5, lineHeight: 19.6, color: colors.limeDeep },
  celebrate: { fontFamily: fonts.display, fontSize: 38, lineHeight: 39, letterSpacing: -1.33, color: colors.ink },
  priceLabel: { fontFamily: fonts.bodySemi, fontSize: 12, lineHeight: 12, color: colors.mute },
  // ---- design 2027 final type scale (design/final-2027/DESIGN_SYSTEM.md › Type) ----
  pageTitle: { fontFamily: fonts.display, fontSize: 30, lineHeight: 32.4, letterSpacing: -1.05, color: colors.ink }, // tab-root titles (Hjem, Fellesskap, Meldinger, Meg)
  flowTitle: { fontFamily: fonts.display, fontSize: 26, lineHeight: 29.9, letterSpacing: -0.78, color: colors.ink }, // flow and detail titles
  startLead: { fontFamily: fonts.body, fontSize: 15.5, lineHeight: 22.5, color: colors.ink2 }, // Kom i gang: the line under a 26 title (`.li p`, `.su > p`, `.op-done p`)
  heroTitle: { fontFamily: fonts.display, fontSize: 24, lineHeight: 27.6, letterSpacing: -0.6, color: colors.ink }, // hero card titles
  sectionHead: { fontFamily: fonts.display, fontSize: 21, lineHeight: 24.15, letterSpacing: -0.525, color: colors.ink }, // .xh2 section headings
  cardHead: { fontFamily: fonts.display, fontSize: 19, lineHeight: 22.8, letterSpacing: -0.38, color: colors.ink }, // card titles (Bricolage 19)
  topTitle: { fontFamily: fonts.bodyBold, fontSize: 17, lineHeight: 20.4, letterSpacing: -0.17, color: colors.ink }, // .xtop h1
  bodyLg: { fontFamily: fonts.body, fontSize: 16, lineHeight: 24, color: colors.ink }, // body 16 (long reading text)
  noteSm: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18.85, color: colors.mute }, // notes 13
  labelSm: { fontFamily: fonts.bodySemi, fontSize: 11.5, lineHeight: 13.8, color: colors.mute }, // labels 11–12
  tabBarLabel: { fontFamily: fonts.bodyMedium, fontSize: 11, lineHeight: 13 }, // .xtab label (700 when active)
  optTitle: { fontFamily: fonts.bodySemi, fontSize: 15.5, lineHeight: 19.4, color: colors.ink }, // .xopt b
  optSub: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18.2, color: colors.mute }, // .xopt small
  emptyTitle: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 20, letterSpacing: -0.16, color: colors.ink }, // .xempty title
  tabCount: { fontFamily: fonts.bodyBold, fontSize: 11.5, lineHeight: 20, color: colors.ink2 }, // .xtabs .n
  // ---- design 2027 type scale (earlier round; kept for screens not rebuilt yet) ----
  hero: { fontFamily: fonts.display, fontSize: 35, lineHeight: 36, letterSpacing: -1.4, color: colors.ink },
  heroLg: { fontFamily: fonts.display, fontSize: 40, lineHeight: 41, letterSpacing: -1.6, color: colors.ink },
  title: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 21, letterSpacing: -0.16, color: colors.ink },
  tSmall: { fontFamily: fonts.body, fontSize: 14, lineHeight: 19.6, color: colors.mute },
  cap: { fontFamily: fonts.bodyMedium, fontSize: 12.5, lineHeight: 17, color: colors.mute },
  // ---- G3 listing detail (Ny-Oppdrag `.od-*`, Ny-TjenesteDetaljer `.xd-*`, Ny-MineTilbud `.um-*`) ----
  odTitle: { fontFamily: fonts.display, fontSize: 26, lineHeight: 28.6, letterSpacing: -0.78, color: colors.ink }, // .od-body h1
  odSub: { fontFamily: fonts.body, fontSize: 14.5, lineHeight: 18.85, color: colors.mute }, // .od-sub
  odStateB: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 19.5 }, // .od-state b
  odStateBody: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20.3 }, // .od-state
  odHostName: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 20, color: colors.ink }, // .od-host b
  odHostSmall: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 17.55, color: colors.mute }, // .od-host small
  odFactB: { fontFamily: fonts.bodySemi, fontSize: 15.5, lineHeight: 19.4, color: colors.ink }, // .od-facts b
  odFactSmall: { fontFamily: fonts.body, fontSize: 14, lineHeight: 18.9, color: colors.mute }, // .od-facts small
  odPara: { fontFamily: fonts.body, fontSize: 15.5, lineHeight: 24, color: colors.ink2 }, // .od-sec p
  odTodo: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21.75, color: colors.ink2 }, // .od-todo li
  odLink: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, color: colors.ink, textDecorationLine: 'underline' }, // .od-sec .lnk
  odSafeB: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 19.5, color: colors.ink }, // .od-safe b
  odSafeSmall: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 19.6, color: colors.ink2 }, // .od-safe small
  odSeen: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 17.55, color: colors.mute }, // .od-seen
  odBarB: { fontFamily: fonts.bodyBold, fontSize: 18, lineHeight: 21.6, color: colors.ink }, // .od-bar .pr b
  odBarSmall: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 16.2, color: colors.mute }, // .od-bar .pr small
  odSimB: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 18.2, color: colors.ink }, // .od-sim b
  odSimSmall: { fontFamily: fonts.body, fontSize: 13, lineHeight: 16.9, color: colors.mute }, // .od-sim small
  odCount: { fontFamily: fonts.bodySemi, fontSize: 12.5, lineHeight: 16, color: colors.white }, // .od-gal .cnt
  odTopTitle: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 19.2, color: colors.ink }, // .od-top b
  odNoPhoto: { fontFamily: fonts.bodySemi, fontSize: 13, lineHeight: 13, color: colors.odNoPhotoText }, // .od-gal .ph0
  odSec2: { fontFamily: fonts.bodyBold, fontSize: 16, lineHeight: 20, color: colors.ink }, // .xsec2 h3 (Gi tilbud)
  odSec2Help: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18.9, color: colors.mute }, // .xsec2 p
  odAmt: { fontFamily: fonts.display, fontSize: 34, lineHeight: 38, letterSpacing: -1.02, color: colors.ink }, // .od-amt input
  odAmtKr: { fontFamily: fonts.bodyMedium, fontSize: 16, lineHeight: 18, color: colors.mute }, // .od-amt small
  odQuick: { fontFamily: fonts.bodySemi, fontSize: 14.5, lineHeight: 16 }, // .od-quick button
  odQuickSub: { fontFamily: fonts.bodyMedium, fontSize: 11.5, lineHeight: 13 }, // .od-quick small
  odDaySub: { fontFamily: fonts.body, fontSize: 11.5, lineHeight: 13 }, // .od-days small
  odCtxB: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18.75, color: colors.ink }, // .xctx b
  odCtxSmall: { fontFamily: fonts.body, fontSize: 13, lineHeight: 16.9, color: colors.ink2 }, // .xctx small
  xdStatB: { fontFamily: fonts.bodyBold, fontSize: 19, lineHeight: 22, color: colors.ink }, // .xd-stats b
  xdStatSmall: { fontFamily: fonts.body, fontSize: 12, lineHeight: 14.4, color: colors.mute }, // .xd-stats small
  xdPrice: { fontFamily: fonts.body, fontSize: 15, lineHeight: 19.5, color: colors.ink }, // .xd-price
  xdPriceB: { fontFamily: fonts.bodyBold, fontSize: 15, lineHeight: 19.5, color: colors.ink }, // .xd-price b
  xdRevB: { fontFamily: fonts.bodySemi, fontSize: 14.5, lineHeight: 17.4, color: colors.ink }, // .xd-rev b
  xdRevSmall: { fontFamily: fonts.body, fontSize: 12.5, lineHeight: 15, color: colors.mute }, // .xd-rev small
  xdRevP: { fontFamily: fonts.body, fontSize: 14.5, lineHeight: 21, color: colors.ink2 }, // .xd-rev p
  xdQaB: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 20.25, color: colors.ink }, // .td-qa b
  xdQaP: { fontFamily: fonts.body, fontSize: 14.5, lineHeight: 21.75, color: colors.ink2 }, // .td-qa p
  umTitle: { fontFamily: fonts.bodySemi, fontSize: 15.5, lineHeight: 19.4, color: colors.ink }, // .um-r .tp b
  umSub: { fontFamily: fonts.body, fontSize: 13, lineHeight: 16.9, color: colors.mute }, // .um-r small
  // G11 Meg sub-screens (Ny-MineOppforinger, Ny-Lagrede, Ny-RedigerProfil, Ny-Husstand)
  lrTitle: { fontFamily: fonts.bodySemi, fontSize: 15.5, lineHeight: 19.4, color: colors.ink }, // .xlr .tx b
  lrSub: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 17.55, color: colors.mute }, // .xlr .tx small
  lrStatus: { fontFamily: fonts.bodySemi, fontSize: 13, lineHeight: 15.6, color: colors.ink2 }, // .xlr .tx .st
  lgPrice: { fontFamily: fonts.bodyBold, fontSize: 14, lineHeight: 16.8, color: colors.ink }, // .lg-pr
  lgKind: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 15.6, color: colors.mute }, // «· Trenger hjelp» after the price
  lgSub: { fontFamily: fonts.body, fontSize: 13, lineHeight: 16.9, color: colors.mute }, // .lg-ss small, .lg-h small
  lgNew: { fontFamily: fonts.bodyBold, fontSize: 11.5, lineHeight: 22, color: colors.ink }, // .lg-ss .new
  lgRate: { fontFamily: fonts.bodySemi, fontSize: 13, lineHeight: 13, color: colors.ink }, // .lg-h .r
  rpHead: { fontFamily: fonts.bodySemi, fontSize: 17, lineHeight: 17, color: colors.ink }, // .rp-hd h1
  rpSave: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 14 }, // .rp-hd .sv
  rpPct: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 14, color: colors.ink }, // .rp-pc .t
  rpMiss: { fontFamily: fonts.bodySemi, fontSize: 12.5, lineHeight: 12.5, color: colors.ink }, // .rp-pc .ms button
  rpLocked: { fontFamily: fonts.bodyMedium, fontSize: 16, lineHeight: 19, color: colors.ink2 }, // .rp-ro
  rpVerified: { fontFamily: fonts.bodySemi, fontSize: 12.5, lineHeight: 15, color: colors.ok }, // .rp-ro .v
  rpHint: { fontFamily: fonts.body, fontSize: 12.5, lineHeight: 16.9, color: colors.mute }, // .rp-ro + small
  rpCount: { fontFamily: fonts.bodyMedium, fontSize: 12.5, lineHeight: 15, color: colors.mute }, // the «98 / 400» next to a label
  rpSeg: { fontFamily: fonts.bodyMedium, fontSize: 15.5, lineHeight: 18.6, color: colors.ink }, // .rp-seg button
  rpLinkTitle: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, color: colors.ink }, // .rp-link b
  rpLinkSub: { fontFamily: fonts.body, fontSize: 13, lineHeight: 16.9, color: colors.mute }, // .rp-link small
  rpTag: { fontFamily: fonts.bodyBold, fontSize: 10, lineHeight: 18, color: colors.white }, // «Før» / «Etter» on a portfolio photo
  rpPfTitle: { fontFamily: fonts.bodySemi, fontSize: 13, lineHeight: 16.25, color: colors.ink }, // .rp-pf .it b, .rp-pf .add
  hsHeroTitle: { fontFamily: fonts.display, fontSize: 19, lineHeight: 22.8, color: colors.ink }, // .hs-hero b
  hsHeroSub: { fontFamily: fonts.body, fontSize: 14, lineHeight: 18.9, color: colors.ink2 }, // .hs-hero small
  hsDay: { fontFamily: fonts.bodyBold, fontSize: 11, lineHeight: 11, letterSpacing: 0.55, color: colors.danger }, // .hs-row .dt small
  hsDate: { fontFamily: fonts.display, fontSize: 19, lineHeight: 19, color: colors.ink }, // .hs-row .dt b
  hsWho: { fontFamily: fonts.bodySemi, fontSize: 11.5, lineHeight: 22, color: colors.ink }, // .hs-who
  hsCode: { fontFamily: fonts.display, fontSize: 26, lineHeight: 26, color: colors.ink }, // .hs-code span
  hsCodeInput: { fontFamily: fonts.display, fontSize: 22, lineHeight: 26, letterSpacing: 6.6, color: colors.ink }, // the join field
  umMsg: { fontFamily: fonts.body, fontSize: 14, lineHeight: 19.6, color: colors.ink2 }, // .um-r p
  tLabel: { fontFamily: fonts.bodySemi, fontSize: 13, lineHeight: 13, color: colors.mute },
  sheetTitle: { fontFamily: fonts.display, fontSize: 20, lineHeight: 24, letterSpacing: -0.4, color: colors.ink }, // .xsheet .hd h2
  listTitle: { fontFamily: fonts.bodySemi, fontSize: 15.5, lineHeight: 19.4, letterSpacing: -0.155, color: colors.ink }, // list titles 15.5/1.25
  listMeta: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 17.55, color: colors.mute }, // .xjob small
  stat: { fontFamily: fonts.display, fontSize: 28, lineHeight: 28, letterSpacing: -1.12, color: colors.ink },
  // `.td-stats b` – the helper's three numbers on TjenesteDetaljer
  statSm: { fontFamily: fonts.display, fontSize: 22, lineHeight: 22, letterSpacing: -0.66, color: colors.ink },
  // `.pf-stats b` – the three numbers under a profile's name
  statMd: { fontFamily: fonts.display, fontSize: 24, lineHeight: 24, letterSpacing: -0.84, color: colors.ink },
  // `.t-num` at 44px – the average in the Vurderinger sheet
  numXl: { fontFamily: fonts.display, fontSize: 44, lineHeight: 44, letterSpacing: -1.54, color: colors.ink },
  navTitle: { fontFamily: fonts.bodyBold, fontSize: 17, lineHeight: 20.4, letterSpacing: -0.17, color: colors.ink }, // .xtop h1 – top-bar title
  payNote: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18.85, color: colors.mute }, // .xnote
  noteText: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20.3, color: colors.ink2 },
  glabel: { fontFamily: fonts.bodySemi, fontSize: 13, lineHeight: 13, color: colors.mute },
  // Legg ut 2027 «Hva vil du legge ut?» (.lv-t, .lv-m, .lv-st, .lv-n)
  choiceTitle: { fontFamily: fonts.display, fontSize: 24, lineHeight: 26.9, letterSpacing: -0.72 },
  choiceSub: { fontFamily: fonts.body, fontSize: 14.5, lineHeight: 19.6 },
  howStep: { fontFamily: fonts.bodyMedium, fontSize: 15.5, lineHeight: 20.9, color: colors.ink },
  howNum: { fontFamily: fonts.bodySemi, fontSize: 13.5, lineHeight: 13.5, color: colors.ink },
  // Legg ut 2027 wizard (LeggUt.dc.html)
  luCheer: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 17, color: colors.ink },
  luSave: { fontFamily: fonts.bodySemi, fontSize: 14.5, lineHeight: 17, color: colors.ink },
  pvCap: { fontFamily: fonts.bodyMedium, fontSize: 12.5, lineHeight: 15, color: colors.mute },
  pvTitle: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 21, letterSpacing: -0.16, color: colors.ink },
  pvMeta: { fontFamily: fonts.body, fontSize: 14, lineHeight: 18, color: colors.mute },
  pvPrice: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 19, color: colors.ink },
  luLab: { fontFamily: fonts.bodySemi, fontSize: 14.5, lineHeight: 17.4, color: colors.ink },
  luLabSmall: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 16, color: colors.mute },
  luLabAction: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 17, color: colors.ink },
  luTile: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18.75, letterSpacing: -0.15, color: colors.ink },
  luHeroTitle: { fontFamily: fonts.bodySemi, fontSize: 18, lineHeight: 21.6, letterSpacing: -0.27, color: colors.white },
  luHeroSub: { fontFamily: fonts.body, fontSize: 14, lineHeight: 18.2, color: colors.onInk75 },
  luCt: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 17.5, color: colors.ink },
  luDraft: { fontFamily: fonts.bodyMedium, fontSize: 14, lineHeight: 17, color: colors.ink },
  luDraftB: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 17, color: colors.ink },
  luBig: { fontFamily: fonts.display, fontSize: 26, lineHeight: 31, letterSpacing: -0.78, color: colors.ink },
  luAdd: { fontFamily: fonts.bodyMedium, fontSize: 14, lineHeight: 17, color: colors.ink },
  luCov: { fontFamily: fonts.bodySemi, fontSize: 10.5, lineHeight: 11, color: colors.ink },
  luQ: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 20, color: colors.ink },
  luStp: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, color: colors.ink },
  luYn: { fontFamily: fonts.bodyMedium, fontSize: 14, lineHeight: 17, color: colors.mute },
  luYnOn: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 17, color: colors.ink },
  luDayWd: { fontFamily: fonts.bodyMedium, fontSize: 12.5, lineHeight: 13, color: colors.mute },
  luDayDn: { fontFamily: fonts.display, fontSize: 24, lineHeight: 26, letterSpacing: -0.72, color: colors.ink },
  luDayMo: { fontFamily: fonts.bodyMedium, fontSize: 12, lineHeight: 13, color: colors.mute },
  luSum: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 18.9, color: colors.ink },
  luTod: { fontFamily: fonts.bodyMedium, fontSize: 12.5, lineHeight: 14, color: colors.ink },
  luUrgTitle: { fontFamily: fonts.bodySemi, fontSize: 15.5, lineHeight: 20, color: colors.ink },
  luUrgSub: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18.2, color: colors.mute },
  luLock: { fontFamily: fonts.body, fontSize: 13, lineHeight: 17.5, color: colors.mute },
  luZoneLab: { fontFamily: fonts.bodySemi, fontSize: 12.5, lineHeight: 13, color: colors.ink },
  luAmtCa: { fontFamily: fonts.displaySemi, fontSize: 20, lineHeight: 22, color: colors.mute },
  luAmt: { fontFamily: fonts.display, fontSize: 56, lineHeight: 62, letterSpacing: -2.24, color: colors.ink },
  luAmtKr: { fontFamily: fonts.display, fontSize: 24, lineHeight: 26, letterSpacing: -0.72, color: colors.ink },
  luUsual: { fontFamily: fonts.bodySemi, fontSize: 13.5, lineHeight: 16, color: colors.ink },
  luUsualSub: { fontFamily: fonts.bodyMedium, fontSize: 13.5, lineHeight: 16, color: colors.mute },
  luCalm: { fontFamily: fonts.display, fontSize: 30, lineHeight: 34.5, letterSpacing: -0.9, color: colors.ink },
  luFmeta: { fontFamily: fonts.body, fontSize: 14.5, lineHeight: 19.6, color: colors.ink2 },
  luFprice: { fontFamily: fonts.display, fontSize: 26, lineHeight: 28, letterSpacing: -0.52, color: colors.ink },
  luFwho: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 18.2, color: colors.ink },
  luCkh: { fontFamily: fonts.bodySemi, fontSize: 17, lineHeight: 20.4, letterSpacing: -0.25, color: colors.ink },
  luCkK: { fontFamily: fonts.bodyMedium, fontSize: 12.5, lineHeight: 15, color: colors.mute },
  luCkV: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 20, color: colors.ink },
  // «Tilbyr hjelp» wizard (LeggUtTilbyr.dc.html)
  luOptT: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18.75, color: colors.ink },
  luOptS: { fontFamily: fonts.body, fontSize: 13, lineHeight: 16.9, color: colors.mute },
  luWd: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 17, color: colors.ink },
  // Publisert (Publisert.dc.html)
  pbStTitle: { fontFamily: fonts.bodySemi, fontSize: 15.5, lineHeight: 20, color: colors.ink },
  pbStSub: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18.2, color: colors.mute, marginTop: 2 },
  pbShare: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 16.25, color: colors.ink },
  // ---- G7 Tilbud og avtale (values from the <style> block of each design/final-2027/source board) ----
  xaGh: { fontFamily: fonts.bodyBold, fontSize: 13, lineHeight: 13, letterSpacing: 0.65, textTransform: 'uppercase', color: colors.mute }, // .xgh
  xaBarB: { fontFamily: fonts.bodyBold, fontSize: 17, lineHeight: 20.4, color: colors.ink }, // .mt-bar b
  xaBarSmall: { fontFamily: fonts.body, fontSize: 13, lineHeight: 15.6, color: colors.mute }, // .mt-bar small, .sm-bar small
  xaOfName: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 19.2, color: colors.ink }, // .mt-of .r1 b
  xaOfPrice: { fontFamily: fonts.bodyBold, fontSize: 16, lineHeight: 19.2, color: colors.ink }, // .mt-of .r1 .p
  xaOfMeta: { fontFamily: fonts.body, fontSize: 13, lineHeight: 16.9, color: colors.mute }, // .mt-of .m, .mt-job small, .td-who small
  xaOfMsg: { fontFamily: fonts.body, fontSize: 14.5, lineHeight: 21, color: colors.ink2 }, // .mt-of p
  xaOldB: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 18.75, color: colors.ink }, // .mt-old b
  xaOldSmall: { fontFamily: fonts.body, fontSize: 13, lineHeight: 15.6, color: colors.mute }, // .mt-old small
  xaPrice: { fontFamily: fonts.display, fontSize: 40, lineHeight: 42, letterSpacing: -1.2, color: colors.ink }, // .td-hero h2
  xaHeroSmall: { fontFamily: fonts.body, fontSize: 14.5, lineHeight: 19.6, color: colors.mute }, // .td-hero small
  xaJob: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 19.5, color: colors.ink }, // .td-hero .job
  xaMsg: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22.5, color: colors.ink }, // .td-msg
  xaChk: { fontFamily: fonts.body, fontSize: 14, lineHeight: 19.6, color: colors.ink }, // .td-chk
  xaHist: { fontFamily: fonts.body, fontSize: 14, lineHeight: 18.9, color: colors.ink }, // .td-hist div
  xaHistSmall: { fontFamily: fonts.body, fontSize: 12.5, lineHeight: 15, color: colors.mute }, // .td-hist small
  xaFactB: { fontFamily: fonts.bodySemi, fontSize: 15.5, lineHeight: 20.15, color: colors.ink }, // .xd-facts b
  xaFactSmall: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18.2, color: colors.mute }, // .xd-facts small
  xaRowB: { fontFamily: fonts.bodyMedium, fontSize: 16, lineHeight: 20, color: colors.ink }, // .xrow b
  xaRowSmall: { fontFamily: fonts.body, fontSize: 13, lineHeight: 17.55, color: colors.mute }, // .xrow small
  xaSmHd: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 16, color: colors.ink }, // .sm-hd .c b
  xaSmLabel: { fontFamily: fonts.bodyMedium, fontSize: 13.5, lineHeight: 17.55, color: colors.mute }, // .sm-r .l
  xaSmVal: { fontFamily: fonts.bodySemi, fontSize: 14.5, lineHeight: 18.85, color: colors.ink, textAlign: 'center' }, // .sm-r .v
  xaSmSub: { fontFamily: fonts.body, fontSize: 12, lineHeight: 15, color: colors.mute, textAlign: 'center' }, // .sm-r .v small
  xaSmBest: { fontFamily: fonts.bodyBold, fontSize: 10.5, lineHeight: 12.6, color: colors.ok }, // .sm-r .v .best
  xaSmBarB: { fontFamily: fonts.bodyBold, fontSize: 16, lineHeight: 19.2, color: colors.ink }, // .sm-bar b
  xaHeroPill: { fontFamily: fonts.bodyBold, fontSize: 12.5, lineHeight: 14, color: colors.ink }, // .av-hero .st
  xaHeroTitle: { fontFamily: fonts.display, fontSize: 24, lineHeight: 28.8, letterSpacing: -0.48, color: colors.white }, // .av-hero h2, .jd-hero h2
  xaHeroP: { fontFamily: fonts.body, fontSize: 14.5, lineHeight: 20.3, color: colors.onInk78 }, // .av-hero p
  xaQa: { fontFamily: fonts.bodySemi, fontSize: 12, lineHeight: 14.4, color: colors.ink, textAlign: 'center' }, // .av-qa button
  xaDayB: { fontFamily: fonts.bodySemi, fontSize: 15.5, lineHeight: 19.4, color: colors.ink }, // .av-day b, .av-job b
  xaDaySmall: { fontFamily: fonts.body, fontSize: 13, lineHeight: 16.9, color: colors.ink2 }, // .av-day small
  xaCtB: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, color: colors.ink }, // .av-ct b
  xaCtSmall: { fontFamily: fonts.body, fontSize: 13, lineHeight: 15.6, color: colors.mute }, // .av-ct small
  xaJdSmall: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 15.6, color: colors.onInk70 }, // .jd-hero small
  xaStep: { fontFamily: fonts.bodySemi, fontSize: 12, lineHeight: 14.4, color: colors.white, textAlign: 'center' }, // .jd-tl .s
  xaStepTime: { fontFamily: fonts.body, fontSize: 11, lineHeight: 13, color: colors.xaStepTodo, textAlign: 'center' }, // .jd-tl .s small
  xaWhoB: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 19.2, color: colors.ink }, // .jd-who b
  xaWhoSmall: { fontFamily: fonts.body, fontSize: 13, lineHeight: 15.6, color: colors.mute }, // .jd-who small
  xaWx: { fontFamily: fonts.bodyMedium, fontSize: 13.5, lineHeight: 18.2, color: colors.blueD }, // .jd-wx
  xaCk: { fontFamily: fonts.body, fontSize: 15.5, lineHeight: 20.15, color: colors.ink }, // .jd-ck
  xaTimer: { fontFamily: fonts.display, fontSize: 28, lineHeight: 30, letterSpacing: -0.56, color: colors.ink }, // .jd-tm b
  xaPriceL: { fontFamily: fonts.body, fontSize: 15, lineHeight: 19.5, color: colors.ink }, // .xd-price span
  xaPriceB: { fontFamily: fonts.bodyBold, fontSize: 15, lineHeight: 19.5, color: colors.ink, textAlign: 'right' }, // .xd-price b
  // ---- G8 Etter jobben (Ny-Fullforing, Ny-Vurdering, Ny-Uteblitt, Ny-MineAvtaler, Ny-AvtaltSum, Ny-AretDitt) ----
  ffLead: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.mute }, // .ff-hd p, .ff-ok p
  ffName: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, color: colors.ink }, // .ff-pp b
  ffSumSmall: { fontFamily: fonts.body, fontSize: 12.5, lineHeight: 16.25, color: colors.mute }, // .ff-sum small
  ffSumInput: { fontFamily: fonts.bodyBold, fontSize: 20, lineHeight: 24, color: colors.ink }, // .ff-sum input
  ffCardTitle: { fontFamily: fonts.display, fontSize: 22, lineHeight: 26.4, color: colors.lime }, // .ff-prev b
  ffCardSub: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18.9, color: colors.onInk80 }, // .ff-prev small
  vuLead: { fontFamily: fonts.body, fontSize: 14.5, lineHeight: 20.3, color: colors.mute }, // .vu-hd p
  vuWord: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 19.5, color: colors.ink }, // .vu-lb
  sec2: { fontFamily: fonts.bodyBold, fontSize: 16, lineHeight: 20, color: colors.ink }, // .xsec2 h2
  sec2Light: { fontFamily: fonts.body, fontSize: 16, lineHeight: 20, color: colors.mute }, // «· valgfritt» after a .xsec2 h2
  sec2Help: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18.9, color: colors.mute }, // .xsec2 p
  vuAdd: { fontFamily: fonts.bodySemi, fontSize: 12, lineHeight: 12, color: colors.ink2 }, // .vu-ph .add
  shareHead: { fontFamily: fonts.display, fontSize: 20, lineHeight: 24, color: colors.ink }, // the lime share card title
  shareLine: { fontFamily: fonts.body, fontSize: 14, lineHeight: 19.6, color: colors.ink }, // the lime share card line
  ubCtxSmall: { fontFamily: fonts.body, fontSize: 13, lineHeight: 16.9, color: colors.mute }, // .ub-ctx small, .ub-steps small
  ubStep: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.ink }, // .ub-steps div
  ubStepNum: { fontFamily: fonts.bodyBold, fontSize: 13, lineHeight: 13, color: colors.white }, // .ub-steps .n
  ubTgSmall: { fontFamily: fonts.body, fontSize: 13, lineHeight: 16.9, color: colors.ink2 }, // .ub-tg small
  ubLine: { fontFamily: fonts.body, fontSize: 14.5, lineHeight: 19.6, color: colors.ink }, // .ub-line div
  maDateWd: { fontFamily: fonts.bodyBold, fontSize: 11, lineHeight: 11, letterSpacing: 0.66, color: colors.danger }, // .ma-row .dt small
  maDateNum: { fontFamily: fonts.display, fontSize: 23, lineHeight: 23, color: colors.ink }, // .ma-row .dt b
  maTitle: { fontFamily: fonts.bodySemi, fontSize: 15.5, lineHeight: 19.4, color: colors.ink }, // .ma-row .tx b, .ma-live b
  maSub: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 17.55, color: colors.mute }, // .ma-row .tx small
  maLiveSmall: { fontFamily: fonts.body, fontSize: 13, lineHeight: 16.9, color: colors.onInk75 }, // .ma-live small
  asHeroLabel: { fontFamily: fonts.bodyMedium, fontSize: 13.5, lineHeight: 16, color: colors.ink2 }, // .as-hero small
  asHeroValue: { fontFamily: fonts.display, fontSize: 44, lineHeight: 46, letterSpacing: -1.32, color: colors.ink }, // .as-hero b
  asHeroSub: { fontFamily: fonts.body, fontSize: 14, lineHeight: 19.6, color: colors.mute }, // .as-hero p
  asName: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, color: colors.ink }, // .as-p b
  asSmall: { fontFamily: fonts.body, fontSize: 12.5, lineHeight: 15.6, color: colors.mute }, // .as-p small
  asValue: { fontFamily: fonts.bodyBold, fontSize: 15, lineHeight: 18, color: colors.ink }, // .as-p .v
  asJob: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 17.55, color: colors.ink2 }, // .as-jobs div
  groupHead: { fontFamily: fonts.bodyBold, fontSize: 13, lineHeight: 15, letterSpacing: 0.65, color: colors.mute }, // .xgh (uppercase)
  adBrand: { fontFamily: fonts.bodyBold, fontSize: 14, lineHeight: 16 }, // .ad-top .lg
  adBig: { fontFamily: fonts.display, fontSize: 128, lineHeight: 118, letterSpacing: -6.4 }, // .ad-body b
  adLine: { fontFamily: fonts.displaySemi, fontSize: 26, lineHeight: 31.2, letterSpacing: -0.26 }, // .ad-body p
  adThanks: { fontFamily: fonts.displaySemi, fontSize: 30, lineHeight: 36, letterSpacing: -0.3, color: colors.white }, // «Takk for 2026, Mari»
  adHint: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 15 }, // «Trykk til høyre for neste»
  adRow: { fontFamily: fonts.bodyMedium, fontSize: 16, lineHeight: 19.2, color: colors.white }, // .ad-card .row
  adRowNum: { fontFamily: fonts.display, fontSize: 18, lineHeight: 20, color: colors.lime }, // .ad-card .row b
  // ---- G10 Legg ut (values from design/final-2027/source/Ny-LeggUt*.html, Ny-Publisert.html, mnx.css) ----
  wzHdT: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, color: colors.ink, textAlign: 'center' }, // .wz-hd .c b
  wzHdS: { fontFamily: fonts.bodyMedium, fontSize: 12, lineHeight: 14.4, color: colors.mute, textAlign: 'center' }, // .wz-hd .c small
  wzLink: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 16.8, color: colors.ink, textDecorationLine: 'underline' }, // .wz-hd .sv, .wz-row button
  wzH1: { fontFamily: fonts.display, fontSize: 26, lineHeight: 29.9, letterSpacing: -0.52, color: colors.ink }, // .wz-b > h1, .lv-hd h1, .pb-hero h1
  wzSub: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.mute }, // .wz-b > .sub
  wzLabSmall: { fontFamily: fonts.bodyMedium, fontSize: 12.5, lineHeight: 15, color: colors.mute }, // .wz-sec > .xlab small
  wzErr: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 16.9, color: colors.danger }, // .xerr
  wzCat: { fontFamily: fonts.bodySemi, fontSize: 14.5, lineHeight: 17.4, color: colors.ink }, // .wz-cat button
  wzAll: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 18, color: colors.ink }, // .lu-all button
  wzAllOn: { fontFamily: fonts.bodyBold, fontSize: 15, lineHeight: 18, color: colors.ink }, // .lu-all button.on
  wzMore: { fontFamily: fonts.bodySemi, fontSize: 14.5, lineHeight: 17.4, color: colors.ink }, // .lu-more
  wzTip: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18.2, color: colors.mute }, // .lu-tip
  wzOptB: { fontFamily: fonts.bodySemi, fontSize: 15.5, lineHeight: 18.6, color: colors.ink }, // .lu-opt b, .xopt b
  wzOptS: { fontFamily: fonts.body, fontSize: 13, lineHeight: 16.9, color: colors.mute }, // .lu-opt small
  wzDayW: { fontFamily: fonts.bodySemi, fontSize: 11.5, lineHeight: 11.5, color: colors.mute, textTransform: 'uppercase' }, // .wz-days small
  wzDayN: { fontFamily: fonts.display, fontSize: 20, lineHeight: 20, color: colors.ink }, // .wz-days b
  wzStepV: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 16, color: colors.ink, textAlign: 'center' }, // .wz-step b
  wzSeg: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 16, color: colors.ink2 }, // .wz-seg button
  wzAmt: { fontFamily: fonts.display, fontSize: 28, color: colors.ink }, // .wz-amt .xin
  wzAmtU: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 16, color: colors.mute }, // .wz-amt > span
  wzHintB: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 16.8, color: colors.ink }, // .wz-hint b
  wzHintS: { fontFamily: fonts.body, fontSize: 13, lineHeight: 16.9, color: colors.mute }, // .wz-hint small, .lu-tg small
  wzTgB: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, color: colors.ink }, // .lu-tg b, .wz-ready b
  wzRowL: { fontFamily: fonts.bodyMedium, fontSize: 12.5, lineHeight: 15, color: colors.mute }, // .wz-row .tx small
  wzRowV: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 20.25, color: colors.ink }, // .wz-row .tx b
  wzRowMiss: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 20.25, color: colors.danger }, // .wz-row .tx b.miss
  wzReadyS: { fontFamily: fonts.body, fontSize: 13, lineHeight: 16.9, color: colors.ink2 }, // .wz-ready small
  wzPrevB: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 20, color: colors.ink }, // .wz-prev b
  wzPrevS: { fontFamily: fonts.body, fontSize: 13, lineHeight: 16.9, color: colors.mute }, // .wz-prev small, .pb-card small
  wzPrevP: { fontFamily: fonts.bodyBold, fontSize: 16, lineHeight: 19.2, color: colors.ink }, // .wz-prev .pr
  wzMapNm: { fontFamily: fonts.bodySemi, fontSize: 13.5, lineHeight: 16, color: colors.white }, // .wz-map .nm
  wzCov: { fontFamily: fonts.bodyBold, fontSize: 10.5, lineHeight: 12, color: colors.white }, // .wz-ph .im .cv
  wzPhAdd: { fontFamily: fonts.bodySemi, fontSize: 12.5, lineHeight: 12.5, color: colors.ink }, // .wz-ph .add
  wzPvHint: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 16.9, color: colors.white, textAlign: 'center' }, // .lu-pv .hint
  wzBusy: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 16, color: colors.ink }, // .lu-busy
  wzDpH: { fontFamily: fonts.display, fontSize: 22, lineHeight: 26.4, letterSpacing: -0.22, color: colors.ink }, // .lu-dp h3
  wzDpM: { fontFamily: fonts.body, fontSize: 14, lineHeight: 19.6, color: colors.mute }, // .lu-dp .m
  wzDpP: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22.5, color: colors.ink }, // .lu-dp p
  wzDpPr: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 15, color: colors.ink }, // .lu-dp .pr
  wzDpPrB: { fontFamily: fonts.display, fontSize: 20, lineHeight: 20, color: colors.ink }, // .lu-dp .pr b
  lvBigB: { fontFamily: fonts.display, fontSize: 19, lineHeight: 22.8, color: colors.ink }, // .lv-big b
  lvBigS: { fontFamily: fonts.body, fontSize: 14, lineHeight: 18.2, color: colors.ink }, // .lv-big small (opacity .75)
  lvQ: { fontFamily: fonts.bodyMedium, fontSize: 13.5, lineHeight: 16, color: colors.ink }, // .lv-qs span
  lvSm: { fontFamily: fonts.bodySemi, fontSize: 14.5, lineHeight: 17.4, color: colors.ink }, // .lv-sm a
  lvDraftB: { fontFamily: fonts.bodySemi, fontSize: 14.5, lineHeight: 17.4, color: colors.ink }, // .lv-draft b
  lvDraftS: { fontFamily: fonts.body, fontSize: 12.5, lineHeight: 15, color: colors.ink2 }, // .lv-draft small
  lvStB: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18.75, color: colors.ink }, // .lv-st b, .pb-st b
  lvStS: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18.2, color: colors.mute }, // .lv-st small, .pb-st small
  lvStN: { fontFamily: fonts.display, fontSize: 14, lineHeight: 14, color: colors.ink }, // .lv-st .n, .pb-st .n
  pbReach: { fontFamily: fonts.bodyMedium, fontSize: 14, lineHeight: 18.2, color: colors.ink2 }, // .pb-reach
  pbCardB: { fontFamily: fonts.bodySemi, fontSize: 15.5, lineHeight: 19.4, color: colors.ink }, // .pb-card b
  pbShareB: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, color: colors.ink }, // .pb-share b
  pbShareS: { fontFamily: fonts.body, fontSize: 13, lineHeight: 15.6, color: colors.ink2 }, // .pb-share small
  pbShr: { fontFamily: fonts.bodyMedium, fontSize: 12.5, lineHeight: 15, color: colors.ink, textAlign: 'center' }, // .xshare button
  pbCardS: { fontFamily: fonts.body, fontSize: 13, lineHeight: 16.9, color: colors.mute }, // .pb-card small
  // ---- G13 Trygghet + Innstillinger og hjelp ----
  skCardTitle: { fontFamily: fonts.display, fontSize: 19, lineHeight: 22.8, color: colors.white }, // .sk-tt b.t
  skCardSub: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18.2, color: colors.onInk75 }, // .sk-tt small
  skLabel: { fontFamily: fonts.bodySemi, fontSize: 12.5, lineHeight: 12.5, color: colors.onInk70 }, // .sk-tt .lb
  skTime: { fontFamily: fonts.bodySemi, fontSize: 14.5, lineHeight: 17, color: colors.white }, // .sk-tm button
  skWho: { fontFamily: fonts.bodyMedium, fontSize: 13.5, lineHeight: 16.2, color: colors.onInk85 }, // .sk-who
  skLive: { fontFamily: fonts.bodyMedium, fontSize: 14, lineHeight: 18.2, color: colors.white }, // .sk-live span
  skTile: { fontFamily: fonts.bodySemi, fontSize: 14.5, lineHeight: 17.4, color: colors.ink }, // .sk-g a
  skBadge: { fontFamily: fonts.bodyBold, fontSize: 12, lineHeight: 22, color: colors.ink }, // .sk-g .n
  skTipTitle: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18.75, color: colors.ink }, // .sk-tip b
  skTipBody: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20.3, color: colors.ink2 }, // .sk-tp
  skSos: { fontFamily: fonts.bodyBold, fontSize: 15.5, lineHeight: 18.6, color: colors.danger }, // .sk-112 b
  wzHeadTitle: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, color: colors.ink }, // .wz-hd .c b
  wzHeadStep: { fontFamily: fonts.bodyMedium, fontSize: 12, lineHeight: 14.4, color: colors.mute }, // .wz-hd .c small
  rpCtxTitle: { fontFamily: fonts.bodySemi, fontSize: 14.5, lineHeight: 18.1, color: colors.ink }, // .rp-ctx b
  rpCtxSub: { fontFamily: fonts.body, fontSize: 13, lineHeight: 16.9, color: colors.mute }, // .rp-ctx small
  luOptSub: { fontFamily: fonts.body, fontSize: 13, lineHeight: 16.9, color: colors.mute }, // .lu-opt small
  tkName: { fontFamily: fonts.bodySemi, fontSize: 15.5, lineHeight: 18.6, color: colors.ink }, // .tk-c b, .bl-r b
  tkCount: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 13, color: colors.mute }, // .tk-h span
  blInitials: { fontFamily: fonts.display, fontSize: 14, lineHeight: 17, color: colors.mute }, // .bl-r .xav
  pvRowTitle: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18.75, color: colors.ink }, // .pv-r b, .pv-t b
  pvSee: { fontFamily: fonts.bodyMedium, fontSize: 14.5, lineHeight: 18.85, color: colors.ink }, // .pv-see > div
  pvRetTitle: { fontFamily: fonts.bodySemi, fontSize: 14.5, lineHeight: 17.4, color: colors.ink }, // .pv-ret b
  pvRetBody: { fontFamily: fonts.body, fontSize: 13, lineHeight: 17.55, color: colors.ink2 }, // .pv-ret small
  hpTile: { fontFamily: fonts.bodySemi, fontSize: 14.5, lineHeight: 17.4, color: colors.ink }, // .hp-t b
  hpTileSub: { fontFamily: fonts.body, fontSize: 12.5, lineHeight: 14, color: colors.mute }, // .hp-t small
  hpQ: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 20.25, color: colors.ink }, // .hp-q > button
  hpA: { fontFamily: fonts.body, fontSize: 14.5, lineHeight: 21.75, color: colors.ink2 }, // .hp-q p
  hpContact: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 19.2, color: colors.white }, // .hp-c b
  hpContactSub: { fontFamily: fonts.body, fontSize: 13, lineHeight: 16.9, color: colors.onInk75 }, // .hp-c small
  vsCh: { fontFamily: fonts.bodySemi, fontSize: 13, lineHeight: 16, color: colors.ink2 }, // .vs-ch button (Varslinger channel)
  bdHeroTitle: { fontFamily: fonts.display, fontSize: 22, lineHeight: 26.4, color: colors.white }, // .bd-h h2
  bdHeroBody: { fontFamily: fonts.body, fontSize: 14.5, lineHeight: 21, color: colors.onInk80 }, // .bd-h p
  bdFeature: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18.75, color: colors.ink }, // .bd-f b
  bdFeatureSub: { fontFamily: fonts.body, fontSize: 13, lineHeight: 16.9, color: colors.mute }, // .bd-f small
  bdStatus: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, color: colors.ink }, // .bd-st b
  bdStatusSub: { fontFamily: fonts.body, fontSize: 13, lineHeight: 17.55, color: colors.ink2 }, // .bd-st small
  slDone: { fontFamily: fonts.display, fontSize: 26, lineHeight: 30, color: colors.ink, textAlign: 'center' }, // .sk2-done h1
  slDay: { fontFamily: fonts.bodyBold, fontSize: 11, lineHeight: 12, color: colors.danger }, // .sk2-av .dt small
  slDate: { fontFamily: fonts.display, fontSize: 18, lineHeight: 20, color: colors.ink }, // .sk2-av .dt b
  slAvTitle: { fontFamily: fonts.bodySemi, fontSize: 14.5, lineHeight: 18.1, color: colors.ink }, // .sk2-av b.t
  vkSumTitle: { fontFamily: fonts.display, fontSize: 16, lineHeight: 19.2, color: colors.ink, marginBottom: 8 }, // .vk-sum b
  vkSum: { fontFamily: fonts.bodyMedium, fontSize: 14, lineHeight: 19.6, color: colors.ink }, // .vk-sum div
  vkH2: { fontFamily: fonts.display, fontSize: 18, lineHeight: 22.5, color: colors.ink }, // .vk-s h2
  vkH3: { fontFamily: fonts.display, fontSize: 16, lineHeight: 20, color: colors.ink }, // sub-heading inside a section
  vkNum: { fontFamily: fonts.display, fontSize: 13, lineHeight: 15, color: colors.ink }, // .vk-s h2 .nm
  vkNumSmall: { fontFamily: fonts.display, fontSize: 12.5, lineHeight: 15, color: colors.ink }, // .vk-toc .nm
  vkP: { fontFamily: fonts.body, fontSize: 15, lineHeight: 23.25, color: colors.ink2 }, // .vk-s p
  vkToc: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 18, color: colors.ink }, // .vk-toc button
  vsAll: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 19.2, color: colors.ink }, // .vs-all b
  vsAllSub: { fontFamily: fonts.body, fontSize: 13, lineHeight: 16.9, color: colors.ink2 }, // .vs-all small
  vsGroup: { fontFamily: fonts.bodySemi, fontSize: 15.5, lineHeight: 19.4, color: colors.ink }, // .vs-g > button b
  vsSub: { fontFamily: fonts.bodyMedium, fontSize: 14.5, lineHeight: 18.1, color: colors.ink }, // .vs-sub b
  vsSubSmall: { fontFamily: fonts.body, fontSize: 12.5, lineHeight: 16.25, color: colors.mute }, // .vs-sub small
  inName: { fontFamily: fonts.bodySemi, fontSize: 16.5, lineHeight: 19.8, color: colors.ink }, // .in-me b
  inVerified: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 15, color: colors.ok }, // .in-me small
  inVersion: { fontFamily: fonts.bodyMedium, fontSize: 12.5, lineHeight: 15, color: colors.mute }, // .in-ver
  inPreview: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 21.6, color: colors.ink }, // .in-prev p
  inAaSmall: { fontFamily: fonts.body, fontSize: 13, lineHeight: 16, color: colors.ink }, // .in-ts small A
  inAaBig: { fontFamily: fonts.body, fontSize: 22, lineHeight: 26, color: colors.ink }, // .in-ts big A
  vfName: { fontFamily: fonts.display, fontSize: 22, lineHeight: 26.4, color: colors.ink }, // .vf-h h2
  vfInitials: { fontFamily: fonts.display, fontSize: 26, lineHeight: 30, color: colors.ink }, // .vf-h .xav
  vfScore: { fontFamily: fonts.display, fontSize: 30, lineHeight: 30, color: colors.ink }, // .vf-rv b.s
  vfRateSub: { fontFamily: fonts.body, fontSize: 13, lineHeight: 16.9, color: colors.ink2 }, // .vf-rv small
  vfCardTitle: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, color: colors.ink }, // .vf-tr .t
  vfItem: { fontFamily: fonts.bodyMedium, fontSize: 14.5, lineHeight: 18.85, color: colors.ink }, // .vf-it
  vfTodo: { fontFamily: fonts.bodySemi, fontSize: 13.5, lineHeight: 16, color: colors.ink, textDecorationLine: 'underline' }, // .vf-it a
  vfSeeName: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 19.2, color: colors.ink }, // see-sheet name
  vfRevHead: { fontFamily: fonts.bodySemi, fontSize: 14.5, lineHeight: 17.4, color: colors.ink }, // review sheet name · stars
  vfRevBody: { fontFamily: fonts.body, fontSize: 14.5, lineHeight: 21, color: colors.ink }, // review sheet text
} satisfies Record<string, TextStyle>;

// ---------------------------------------------------------------- layout
export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 20, xxl: 28, xxxl: 40 } as const;
export const screenPadding = 20;           // horizontal gutter on every screen
export const safeTopExtra = 10;            // add to safe-area top inset under headers

// Final 2027: 12 buttons + inputs (Vipps too) · 16 notes, alerts, inline panels · 20 cards + 2-column tiles ·
// 24 hero/feature cards · 26 bottom sheets (top corners) · 999 pills, chips, search fields, segmented toggles
export const radius = {
  s: 12, m: 16, card: 20, listingCard: 20, sheet: 26, dialog: 26,
  button: 12, buttonSm: 10, note: 16, hero: 24, full: 999,
  input: 12, thumb: 16, tile: 12, pill: 999,
  checkbox: 7, sectionIcon: 40, rowIcon: 12, day: 14, toast: 14, option: 16, nav: 35,
  stateTile: 64, bubble: 22, bubbleTail: 8,
  l: 20, xl: 24, stage: 32, tileRow: 12, tile56: 16, tile64: 18, quick: 20, fact: 20, chip: 19,
  recapCard: 26, // Året ditt: the white share card
  // 2027 detail pages: the big gallery photo (`.od-gal`) and the «Del oppdraget» preview (`.od-prev`)
  photo: 20,
  sheetGroup: 20, // a grey row group inside a sheet (Meldinger `.ml-sl`)
  choice: 26, // Legg ut 2027 choice cards (.lv-card)
  luTile: 20, luSlot: 20, luPhoto: 16, luUrg: 22, luBox: 24, pvThumb: 14, pvCard: 20, luOpt: 18, // Legg ut 2027 wizards
  // 2027 Fellesskap: partner cards, «gitt videre» and «Driver du en bedrift?» (`.pt-hc`, `.pt-give`, `.pt-join`)
  partner: 24,
  startTrust: 14, // Start (Ny-Main): the two trust rows on the third intro panel (`.mn-tr`)
  // G3 detail pages: the white body over the photo (`.od-body` 24 top corners), state banners (`.od-state` 16),
  // the drawn map (`.od-map` 20 / `.od-bigmap` 18), similar cards (`.od-sim .ph` 14), Gi tilbud amount box (`.od-amt .v` 16)
  odBody: 24, odState: 16, odMap: 20, odBigMap: 18, odSim: 14, odAmt: 16,
  // Ny-TjenesteDetaljer: the three numbers box (`.xd-stats`) and a review card (`.xd-rev`)
  xdStats: 20, xdRev: 20,
  homePhoto: 18, // Hjem rail and «Nye i nærheten» photos (.hj-card .ph)
  homeMini: 14, // Hjem «Fint vær» mini photos and search result thumbs
  msgThumb: 8, // Meldinger: the oppdrag photo in a face's corner (.ms-row .th)
  // G7 Tilbud og avtale: the compare tick box (`.mt-of .ck` 8), the offer's message bubble (`.td-msg` 6 top-left,
  // 20 elsewhere), the payment tick panel (`.td-chk` 14), the Ny tid day buttons (14), the «Best» badge (`.sm-r .best` 6)
  xaCk: 8, xaMsgTail: 6, xaChkBox: 14, xaDay: 14, xaBest: 6,
  // G8 Etter jobben: the job photo on Bekreft jobben (`.ff-hd .ph` 24), review photos (`.vu-ph` 14),
  // the date tile on Mine avtaler (`.ma-row .dt` 14), the Uteblitt result list (`.ub-line` 18)
  ffPhoto: 24, vuPhoto: 14, maDate: 14, ubLine: 18,
  // G9 Chat: bubbles 20 with a 6 tail (`.xm .bb`), the composer field 22, a photo 18, a system line 12,
  // the oppdrag photo in the header 10, the MinNabo logo tile and poll options 12 (`.mn-org .lg` 10)
  chatBubble: 20, chatTail: 6, chatField: 22, chatImg: 18, chatSys: 12, chatCtx: 10, chatPoll: 12, chatOrg: 16, chatOrgLogo: 10,
  // G11 Meg sub-screens: list photos and search tiles (`.xlr .ph`, `.lg-ss .ic` 14), Rediger profil groups and
  // portfolio cards (`.rp-seg`, `.rp-pf .it`, `.rp-ba` 14), the Husstand hero icon (`.hs-hero .ic` 16)
  lr: 14, rpGroup: 14, hsHeroIcon: 16,
  // G13 Trygghet + Innstillinger: Trygg tur icon (`.sk-tt .ic` 14), its strip (`.sk-live` 14), tip tiles (`.sk-tip .ic` 10)
  skIcon: 14, skLive: 14, skTip: 10,
  rpShot: 14, // Rapporter «Legg ved skjermbilde» (`.rp-shot`)
  hpTile: 20, hpContact: 20, // Hjelp topic tiles (`.hp-t button`), «Fant du ikke svaret?» card (`.hp-c`)
  vsCh: 12, vsChItem: 9, // Varslinger channel track (`.vs-ch`) and its chips
  bdHero: 24, bdHeroIcon: 14, bdTile: 12, bdStatus: 16, // For bedrifter hero (`.bd-h`), its lime icon, feature tiles (`.bd-f .ic`), status card (`.bd-st`)
  slIcon: 10, slAv: 14, slDate: 12, // Slett konto: row icon (`.sk2-r .ic`), avtale card (`.sk2-av`), its date tile
  vkSum: 20, vkNum: 8, // Vilkår «Kort fortalt» card (`.vk-sum`), section number tile (`.nm`)
  vsAll: 20, // Varslinger «Alle varsler» card (`.vs-all`)
  inMe: 20, inPrev: 14, // Innstillinger: profile card (`.in-me`), text-size preview (`.in-prev`)
  vfCard: 20, vfSee: 16, vfBar: 3, // Verifisering: rating + «Profilen din» cards (`.vf-rv`, `.vf-tr` 20), «Slik ser naboene deg» card 16, progress bar 3
} as const;

export const sizes = {
  // final 2027 (.xbtn 50 / .sm 40, .xib 40, .xchip 38, .xpill 24, .xin 52, search 48): the smaller controls
  // reach 44 pt with an invisible hitSlop (see `hitSlopFor`)
  button: 50, buttonSm: 40, buttonLg: 56,
  iconButton: 40, input: 52, amountInput: 76, chip: 38, chipSm: 32, pill: 24,
  search: 48, locationRow: 56, toggleW: 50, toggleH: 30, checkbox: 24, radio: 22,
  // .xtab: 86 high in the design incl. 25 px for the home indicator → 61 + the bottom safe area in the app
  navHeight: 61, navBottom: 0, navSide: 0, fab: 56, fabLift: 29,
  listingThumbW: 96, listingThumbMinH: 118, listingPhotoAspect: 1.85, listingOwnerFace: 32,
  minTouch: 44,
  buttonText: 44, saveButton: 44, rowIcon: 40, sectionIcon: 34, chipIcon: 30, count: 18, dot: 10,
  navItemCircle: 40, navIcon: 24, fabIcon: 24, toggleKnob: 24, rangeThumb: 28, rangeTrack: 6,
  day: 46, segment: 36, segmentMin: 44,
  // `.od-seg` (Oppdrag detail): a 40 pt segment in a 44 pt track
  segmentFill: 40, tab: 46, progress: 3, grabberW: 38, grabberH: 5, toastIcon: 18,
  stateIllW: 170, stateIllH: 150, stateTile: 80, rowMin: 56, amountSuffixRight: 18,
  multilineMin: 96, spacerNav: 132, spacerFoot: 128, headerTop: 10,
  choiceChip: 34, // the drifting chips in «Hva vil du legge ut?» (.lv-ch)
  tile: 48, tileRow: 40, avatar: 44, verifiedBadge: 18, tabPlus: 56,
  emptyIcon: 64, optIcon: 40, setIcon: 36, clearHit: 32, topBar: 52, storyBar: 3, stageH: 400, thumb: 72, cardPhotoH: 132,
  // final 2027 Hjem (Ny-Hjem.html): search pill, rail cards, «Nye i nærheten» cards, helper cards, mini cards, tiles
  homeSearch: 58, homeFilter: 42, homeCatMin: 68, homeCardW: 272, homeCardPhoto: 190, homeNearPhoto: 230,
  homeHelperW: 164, homeHelperPhoto: 184, homeMiniW: 156, homeMiniPhoto: 116, homeTileMin: 138, homeNextPhoto: 48,
  homeHeart: 34, homeResThumb: 64, homeHelperRowAv: 60,
  // Meldinger (final 2027): row face 56 with a 26 listing thumb in its corner, faces row 60 with a 14 online dot
  msgFace: 56, msgThumb: 26, msgFaceRow: 60, msgOnline: 14, msgBadge: 20,
  // Meg (final 2027): the four tiles' least height (.mg-card min-height)
  megTile: 118,
  // G9 Chat (final 2027 `.xch-*`): header bar 60, faces 40 / 28, composer field and send 42, offer and MinNabo cards 280,
  // a photo 200 × 150, a talemelding 210 wide with a 32 play button, the event date tile 44 × 48
  chatHead: 60, chatHeadFace: 40, chatFace: 28, chatField: 42, chatCard: 280, chatImgW: 200, chatImgH: 150,
  chatVoice: 210, chatPlay: 32, chatDateW: 44, chatDateH: 48, chatCardPhoto: 120, chatPollOption: 44, chatRsvp: 48,
  // G11 Meg sub-screens: `.xlr .ph` 64, Lagrede helper face 52 and search tile 44, Mine «Se tilbudene» button 36,
  // Rediger profil face 96 / camera 34 / save pill 40, Husstand faces 48, hero icon 52, code cells 44 × 56
  lrPhoto: 64, lgHelperAv: 52, lgSearchIcon: 44, moAction: 36, rpAvatar: 96, rpCam: 34, rpSave: 40, rpPfPhoto: 90, rpPfAdd: 130, rpPick: 120,
  rpBio: 121, // Om meg: textarea rows="4" (4 × 23.2 line + 28 padding)
  hsAvatar: 48, hsHeroIcon: 52, hsCodeW: 44, hsCodeH: 56, hsDateW: 48, hsDateH: 52,
  // G13 Trygghet + Innstillinger: Trygg tur icon 44 / time buttons 44 / faces 30, tool badge 22, tip tile 36, live dot 10
  skIcon: 44, skTime: 44, skFace: 30, skBadge: 22, skTip: 36, skDot: 10,
  rpDone: 76, rpDoneIcon: 34, rpShot: 52, // Rapporter: the lime «Rapport sendt» circle and its tick, the screenshot button
  vsCh: 36, // Varslinger channel chip height (`.vs-ch button`)
  bdHeroIcon: 48, bdTile: 40, bdStatusIcon: 40, // For bedrifter hero icon, feature tiles, status icon disc
  slDateW: 44, slDateH: 48, slLogo: 64, // Slett konto date tile and the logo on «Kontoen er slettet»
  vkNum: 26, vkProgress: 3, // Vilkår section number tile, reading-progress line
  inAvatar: 52, // Innstillinger profile card face
  inPreviewSizes: [14, 16, 18.5, 21], // Tekststørrelse preview: Liten / Standard / Stor / Størst
  vfAvatar: 84, vfBadge: 30, vfIcon: 36, vfCheck: 22, vfBar: 6, // Verifisering: hero face, its green badge, check rows, checklist circles, progress bar
} as const;

export const avatarSizes = { 28: 28, 32: 32, 40: 40, 44: 44, 48: 48, 56: 56, 64: 64, 88: 88 } as const;

/** 44 pt minimum touch target (CLAUDE.md rule 10). */
export const MIN_TOUCH = 44;
/** Chips sit 8 pt apart: their extra hit area stays inside the gap so neighbours never overlap (change log, tap areas). */
export const CHIP_HIT_SLOP = 3;

/**
 * Invisible extra hit area that lifts a control of `width` × `height` to 44 × 44 without growing it,
 * e.g. a 40 pt icon button gets 2 pt on each side. Use for small text links and icon buttons.
 */
export function hitSlopFor(width: number, height: number = width) {
  const x = Math.max(0, Math.ceil((MIN_TOUCH - width) / 2));
  const y = Math.max(0, Math.ceil((MIN_TOUCH - height) / 2));
  return { top: y, bottom: y, left: x, right: x };
}

// ---------------------------------------------------------------- depth
// CSS box-shadow strings copied 1:1 from mn.css. React Native 0.76+ (new
// architecture) and react-native-web both render `boxShadow` natively,
// including spread and multiple layers, so iOS/Android/web look the same.
const sh = (css: string): ViewStyle => ({ boxShadow: css });

export const shadow = {
  // Start (final 2027 Ny-Main): the white cards and the chat bubbles on the warm intro panels (`.mn-c`, `.mn-sum`, `.mn-bb`, `.mn-tr`)
  startCard: sh('0 6px 18px rgba(10,23,64,.08)'),
  startBubble: sh('0 4px 12px rgba(10,23,64,.06)'),
  // story cards lifted off their stage (Main.dc.html)
  storyNavy: sh('0 18px 40px -16px rgba(0,0,0,.5)'),
  storyLime: sh('0 18px 40px -18px rgba(10,23,64,.45)'),
  storyPaper: sh('0 18px 40px -16px rgba(10,23,64,.35)'),
  // final 2027 cards on the white page are outlined, not lifted (`.xcard`: inset 1 px #E3E3E7)
  card: sh('inset 0 0 0 1px #E3E3E7'),
  // Kart (final 2027, G5): floating controls on the map, the count pill in an area, the bottom panel
  kmFloat: sh('0 1px 4px rgba(10,23,64,.12)'),
  kmCount: sh('0 2px 6px rgba(10,23,64,.18)'),
  kmPanel: sh('0 -6px 18px rgba(10,23,64,.06)'),
  lineBelow: sh('0 1px 0 #EBEAE6'), // .sa-hd / .xtop.line – a hairline under a sticky header
  medium: sh('0 1px 2px rgba(10,23,64,.05), 0 6px 20px rgba(10,23,64,.07)'),          // --sh
  stackFront: sh('0 2px 6px rgba(10,23,64,.05), 0 30px 60px -24px rgba(10,23,64,.35)'), // ForMeg .fcard
  large: sh('0 10px 40px rgba(10,23,64,.16)'),                                          // --sh2 (toast, floating)
  nav: sh('0 0 0 1px rgba(10,23,64,.04), 0 12px 32px -8px rgba(10,23,64,.20)'),       // floating tab bar
  fab: sh('none'),
  fabBlue: sh('none'),
  sheet: sh('none'), // .xsheet sits on the scrim, flush with the bottom edge – no shadow
  btnLime: sh('none'),
  btnCyan: sh('none'),
  btnInk: sh('none'),
  btnVipps: sh('none'),
  segment: sh('none'), // .hj-seg: the selected segment is an ink fill, not a lifted white chip
  vsCh: sh('0 1px 3px rgba(10,23,64,.12)'), // .vs-ch button.on – the picked channel
  knob: sh('0 1px 3px rgba(0,0,0,.18)'),
  thumb: sh('0 3px 10px rgba(10,23,64,.25)'),
  focus: sh('inset 0 0 0 1.5px #0A1740'),
  ringPoll: sh('inset 0 0 0 1.5px #DCDDE3'), // Oppslagstavla poll option before voting (`.ot-po`), «Presenter deg» card (`.ni-me`)
  error: sh('inset 0 0 0 1.5px #C8302A'),
  selected: sh('0 0 0 3px rgba(10,23,64,.08)'),
  offerAccepted: sh('0 0 0 4px rgba(43,143,78,.12), 0 2px 6px rgba(10,23,64,.05), 0 16px 36px -14px rgba(10,23,64,.22)'),
  avatarRing: sh('0 0 0 2px #fff'),
  avatarRingSm: sh('0 0 0 2px #fff'),
  avatarRingLg: sh('0 0 0 3px #fff'),
  whiteRing2: sh('0 0 0 2px #fff'),
  unreadDot: sh('0 0 0 4px rgba(25,184,238,.16)'), // Varsler .udot
  whiteRing3: sh('0 0 0 3px rgba(255,255,255,.7)'), // pill on category art (ForMeg)
  drawnCheck: sh('0 0 0 12px #EDF8D6'),
  sendOn: sh('none'),
  colOn: sh('0 0 0 4px rgba(184,238,60,.6), 0 2px 6px rgba(10,23,64,.05), 0 16px 36px -14px rgba(10,23,64,.22)'), // Sammenlign selected column
  unreadConv: sh('0 1px 2px rgba(10,23,64,.05)'),
  okBanner: sh('0 12px 26px -16px rgba(43,143,78,.6)'), // chat agreement banner
  reactSel: sh('0 0 0 3px rgba(25,184,238,.35)'), // selected bubble
  bigOk: sh('0 26px 50px -18px rgba(60,160,60,.65)'), // Fullføring big check
  starOn: sh('0 10px 22px -12px rgba(240,165,0,.8)'), // Vurdering selected star
  starBadge: sh('0 26px 50px -18px rgba(240,165,0,.7)'), // Vurdering done badge
  hero: sh('0 26px 50px -24px rgba(10,23,64,.7)'), // Jobbdag timer card
  okRing: sh('0 20px 40px -16px rgba(40,170,120,.7)'), // Gi tilbud sent check
  roleNeedOn: sh('0 0 0 4px rgba(184,238,60,.3), 0 1px 2px rgba(10,23,64,.04), 0 8px 24px -10px rgba(10,23,64,.14)'),
  roleOfferOn: sh('0 0 0 4px rgba(25,184,238,.18), 0 1px 2px rgba(10,23,64,.04), 0 8px 24px -10px rgba(10,23,64,.14)'),
  roleBothOn: sh('0 0 0 4px rgba(99,224,138,.2), 0 1px 2px rgba(10,23,64,.04), 0 8px 24px -10px rgba(10,23,64,.14)'),
  locCard: sh('0 16px 30px -16px rgba(10,23,64,.7)'),
  photoRing: sh('0 0 0 4px #fff, 0 0 0 6px #19B8EE, 0 18px 36px -14px rgba(10,23,64,.4)'),
  radarDot: sh('0 0 0 4px rgba(184,238,60,.3)'),
  stepCurrent: sh('0 0 0 5px rgba(10,23,64,.1)'),
  heroCore: sh('0 24px 44px -18px rgba(10,23,64,.4)'),
  stepBtn: sh('0 1px 3px rgba(10,23,64,.12)'),
  errorOutline: sh('0 0 0 2px rgba(194,48,41,.35)'),
  whiteRing4: sh('0 0 0 4px #fff'),
  okBadge: sh('0 0 0 10px #E3F5E8, 0 18px 36px -12px rgba(43,143,78,.6)'),
  loginLogo: sh('0 26px 50px -20px rgba(10,23,64,.35), 0 0 0 1px rgba(10,23,64,.04)'),
  phoneMock: sh('0 20px 34px -14px rgba(10,23,64,.5)'),
  youthAvatar: sh('0 0 0 3px #0A1740, 0 0 0 5px #B8EE3C'),
  limeRing10: sh('0 0 0 10px #EDF8D6'),
  logoTile: sh('0 30px 60px -20px rgba(10,23,64,.35)'),
  // final 2027 names (`--sh`, `--sh2`); sh1/sh2/sh3 are the earlier names, now mapped onto them
  sh: sh('0 1px 2px rgba(10,23,64,.05), 0 6px 20px rgba(10,23,64,.07)'),
  shLg: sh('0 10px 40px rgba(10,23,64,.16)'),
  sh1: sh('0 1px 2px rgba(10,23,64,.05), 0 6px 20px rgba(10,23,64,.07)'),
  sh2: sh('0 1px 2px rgba(10,23,64,.05), 0 6px 20px rgba(10,23,64,.07)'),
  sh3: sh('0 10px 40px rgba(10,23,64,.16)'),
  tabPlus: sh('0 6px 14px rgba(10,23,64,.22)'), // .xtab .plus .pc
  ringIb: sh('inset 0 0 0 1px #DCDDE3'),     // .xib
  ringChip: sh('inset 0 0 0 1px #CFD1D8'),   // .xchip
  ringInput: sh('inset 0 0 0 1px #C3C6CF'),  // .xin
  ringCard: sh('inset 0 0 0 1px #E3E3E7'),   // .xcard
  ringWarm: sh('inset 0 0 0 1px #F4EDE1'),   // .xcard.warm, .xchk
  ringSand: sh('inset 0 0 0 1.5px #F4EDE1'), // Ukas bilde «Velg bilde» box (.ub-up)
  ringInk: sh('inset 0 0 0 1px #0A1740'),    // .xbtn.ghost
  ringInk2: sh('inset 0 0 0 2px #0A1740'),  // .xin:focus, .lu-opt.on
  hairlineTop: sh('0 -1px 0 #EBEAE6'),       // action bar top line
  inputLine: sh('inset 0 0 0 1px #C3C6CF'),  // .xin
  headOn: sh('inset 0 0 0 2px #0A1740'),     // Sammenlign 2027 picked helper (.hd.on)
  none: { boxShadow: 'none' } as ViewStyle,
} as const;

// ---------------------------------------------------------------- motion (react-native-reanimated)
export const motion = {
  // CSS cubic-bezier(.2,.8,.2,1)  -> Easing.bezier(0.2, 0.8, 0.2, 1)
  ease: [0.2, 0.8, 0.2, 1] as const,
  // CSS cubic-bezier(.3,1.35,.5,1) springy overshoot -> withSpring(config below)
  spring: { damping: 15, stiffness: 230, mass: 0.9 },
  springBezier: [0.3, 1.35, 0.5, 1] as const,
  durations: {
    press: 150,       // :active scale transitions
    fade: 250,        // scrim fade, colour transitions
    fadeUp: 550,      // entering: FadeInDown.duration(550).easing(Easing.bezier(...ease))
    stagger: 50,      // .d1..d10 = 50ms steps (d9=500, d10=600)
    sheet: 320, // xSheet .32s
    toast: 250, // xUp .25s
    toastVisible: 2500,
    dialog: 300,
    tabIndicator: 300,
    toggle: 250,
    checkDraw: 600,
    skeletonPulse: 1300,
    stepSlide: 400,   // wizard steps slide left/right
    storyPage: 6500,  // Velkommen story: one page
    storyTrack: 550,  // story track slides between pages
    recapSlide: 5000, // Året ditt: one page of the story (Ny-AretDitt tick: 5 s)
  },
  fadeUpDistance: 16,
} as const;

// ---------------------------------------------------------------- icons
// All icons are the Lucide set (lucide-react-native), stroke 2, 20px default.
export const icons = {
  clip: 'ClipboardList', users: 'Users', plus: 'Plus', minus: 'Minus', msg: 'MessageSquare', comment: 'MessageCircle', // .i-comment
  menu: 'Menu', bell: 'Bell', belloff: 'BellOff', search: 'Search', pin: 'MapPin', clock: 'Clock', heart: 'Heart',
  star: 'Star', back: 'ArrowLeft', right: 'ChevronRight', left: 'ChevronLeft', down: 'ChevronDown',
  up: 'ChevronUp', arrow: 'ArrowRight', arrowur: 'ArrowUpRight', x: 'X', check: 'Check',
  checks: 'CheckCheck', sliders: 'SlidersHorizontal', shield: 'ShieldCheck', verified: 'BadgeCheck',
  cal: 'Calendar', send: 'Send', clipper: 'Paperclip', image: 'Image', camera: 'Camera', crop: 'Crop',
  more: 'MoreHorizontal', share: 'Share', locate: 'LocateFixed', nav: 'Navigation', user: 'User',
  gear: 'Settings', lock: 'Lock', flag: 'Flag', ban: 'Ban', trash: 'Trash2', edit: 'Pencil',
  bookmark: 'Bookmark', tag: 'Tag', brief: 'Briefcase', info: 'Info', alert: 'TriangleAlert',
  wifioff: 'WifiOff', refresh: 'RotateCw', play: 'Play', pause: 'Pause', home: 'Home',
  phone: 'Smartphone', mail: 'Mail', building: 'Building2', file: 'FileText', download: 'Download',
  userX: 'UserX', msgOff: 'MessageCircleOff',
  eye: 'Eye', sun: 'Sun', zap: 'Zap', repeat: 'Repeat', smile: 'Smile', thumb: 'ThumbsUp',
  pinned: 'Pin', gift: 'Gift', map: 'Map', logout: 'LogOut', chart: 'BarChart3', archive: 'Archive',
  list: 'ListChecks', type: 'Type', eyeoff: 'EyeOff', award: 'Award', hand: 'Handshake', swipe: 'ArrowLeftRight', key: 'Key', globe: 'Globe', mic: 'Mic',
  rain: 'CloudRain', wind: 'Wind',
  undo: 'Undo2', moon: 'Moon', sparkle: 'Sparkle', copy: 'Copy', reply: 'Reply', hourglass: 'Hourglass',
  // categories
  hage: 'Leaf', rengjoring: 'Sparkles', flytting: 'Package', transport: 'Truck', montering: 'Wrench',
  snomaking: 'Snowflake', maling: 'PaintRoller', dyrepass: 'PawPrint', data: 'Laptop',
  arrangement: 'PartyPopper', annet: 'LayoutGrid',
  snekring: 'Hammer', vinduspuss: 'AppWindow', bilpleie: 'Car', handling: 'ShoppingCart', leksehjelp: 'BookOpen', husvakt: 'Sprout', ved: 'Axe', bortkjoring: 'Recycle', sykkel: 'Bike', matlaging: 'ChefHat', selskap: 'HeartHandshake', barnevakt: 'Baby',
} as const;

/**
 * One icon per meaning (change log §5): the same thing gets the same icon on adult and youth screens.
 * Use `meaningIcons.savedPost` instead of picking a glyph per screen.
 */
export const meaningIcons = {
  savedListing: 'heart',   // a saved oppdrag / tjeneste
  savedPost: 'bookmark',   // a saved Fellesskap post / event / loan
  trustedContacts: 'users', // Trygge kontakter (was a heart on Meg)
  lend: 'repeat',          // Utlån (youth screens used a key)
  markAllRead: 'checks',   // «Merk alle som lest» (double tick)
  selectThreads: 'list',   // «Velg samtaler» (checklist)
  textSize: 'type',        // Innstillinger › Tekststørrelse (was the pencil, which means «edit»)
} as const;

export const theme = { colors, categoryColors, avatarColors, fonts, text, space, radius, sizes, shadow, motion, icons, meaningIcons };
export default theme;
