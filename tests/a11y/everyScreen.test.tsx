/**
 * Accessibility sweep (step 7): every route in `app/` is rendered with the test data, signed in as an adult and – where
 * the screen has one – as a youth, and the rendered tree is checked for three rules:
 *
 *   1. exactly one level-1 header (`accessibilityRole="header"` without `aria-level` 2)
 *   2. every icon-only pressable (no visible text inside) has an `accessibilityLabel`
 *   3. a pressable whose style makes it smaller than 44 × 44 pt has a `hitSlop` that brings it to 44
 *      (a chip – text and a `hitSlop` of at most `CHIP_HIT_SLOP` per side – may be up to 3 pt short on each side, because
 *      its hit area must stay inside the 8 pt gap to its neighbours: change log › tap areas)
 *
 * Only the first, settled render is checked (sheets and menus that open on a tap have their own screen tests).
 *
 * Skipped routes, and why:
 * - `app/_layout.tsx` – the root layout: fonts, providers and the Stack, no screen of its own.
 * - `app/(tabs)/_layout.tsx` – the tab bar, not a screen: no header of its own, so it is checked for rules 2–3 only.
 */
import type { ComponentType } from 'react';
import { StyleSheet } from 'react-native';
import { act, screen, waitFor } from '@testing-library/react-native';
import type { TestInstance } from 'test-renderer';
import { apiClient } from '@/api/client';
import { _resetFlagOverrides, setFlagOverride, type FeatureFlag } from '@/config/featureFlags';
import { CHIP_HIT_SLOP, MIN_TOUCH } from '@/theme/theme';
import { draftStore } from '@/data/draftStore';
import { buildListing, emptyWizard, upcomingDays } from '@/screens/LeggUt/wizardModel';
import { noticeboardStore } from '@mocks/data/noticeboardStore';
import { neighbourhoodStore } from '@mocks/data/neighbourhoodStore';
import { profileRepository } from '@mocks/data/profileRepository';
import { renderWithProviders } from '../testUtils';

type Params = Record<string, string>;
type Case = {
  /** The file under app/, without `.tsx`. */
  route: string;
  /** Route params (useLocalSearchParams); may create the data they point at. */
  params?: () => Params | Promise<Params>;
  /** Also render as a youth account (the screen has a youth variant). */
  youth?: boolean;
  /** Youth only: the adult version is a redirect. */
  youthOnly?: boolean;
  /** Not a screen (a layout): there is no header to count. */
  noHeader?: boolean;
  /** Feature flags the route needs (it redirects home while they are off). */
  flags?: FeatureFlag[];
};

const makeEvent = () =>
  noticeboardStore.create({
    kind: 'GENERAL',
    title: 'Dugnad: skøytebane',
    body: 'Vi måker isen.',
    place: 'Stampesletta',
    municipality: 'Lillehammer',
    eventType: 'DUGNAD',
    eventAt: new Date(Date.now() + 3 * 86_400_000).toISOString(),
  }).id;

const vingnes = () => {
  const id = neighbourhoodStore.info('Lillehammer', 'Vingnes', profileRepository.currentUserId).id!;
  neighbourhoodStore.joinById(id, profileRepository.currentUserId);
  return id;
};

/** Forhåndsvisning shows the wizard's draft. */
const previewDraft = () => {
  const s = { ...emptyWizard('Lillehammer'), cat: 'hage' as const, title: 'Klippe plen', desc: 'Plenen bak huset, ca. 200 kvadratmeter.', area: 'Nordre Ål', priceMode: 'budget' as const, amount: '400' };
  draftStore.set(buildListing(s, upcomingDays(new Date())));
  return {};
};

const CASES: Case[] = [
  // tabs
  { route: '(tabs)/_layout', noHeader: true },
  { route: '(tabs)/index', youth: true },
  { route: '(tabs)/fellesskap' },
  { route: '(tabs)/innboks', youth: true },
  { route: '(tabs)/meg' },
  // youth app
  { route: 'ung', youthOnly: true },
  { route: 'fellesskap-ung', youthOnly: true },
  { route: 'ungdomskonto', youthOnly: true },
  { route: 'foresatt' },
  // listings
  { route: 'oppdrag/[id]', params: () => ({ id: 'l-klippe-plen' }), youth: true },
  { route: 'oppdrag/[id]', params: () => ({ id: 'l-male-gjerdet' }) },
  { route: 'oppdrag/[id]', params: () => ({ id: 'l-tilbyr-gressklipping' }), youth: true },
  { route: 'oppdrag-liste', youth: true },
  { route: 'oppdrag-for-meg' },
  { route: 'kart' },
  { route: 'sok', youth: true },
  { route: 'sok', params: () => ({ edit: '1' }), youth: true },
  { route: 'lagrede', youth: true },
  { route: 'mine', youth: true },
  // legg ut
  { route: 'legg-ut' },
  { route: 'legg-ut/velg' },
  { route: 'legg-ut/tilbyr', youth: true },
  { route: 'legg-ut/forhandsvisning', params: previewDraft },
  { route: 'legg-ut/publisert', params: () => ({ id: 'l-klippe-plen' }) },
  // tilbud and avtale
  { route: 'tilbud' },
  { route: 'tilbud/[id]', params: () => ({ id: 'p-gjerde-emma' }) },
  { route: 'tilbud/sammenlign/[listingId]', params: () => ({ listingId: 'l-male-gjerdet' }) },
  { route: 'tilbud-sendt' },
  { route: 'avtaler' },
  { route: 'avtale/[id]', params: () => ({ id: 'p-martin-flytting' }) },
  { route: 'jobbdag/[id]', params: () => ({ id: 'p-martin-flytting' }) },
  { route: 'fullfor/[id]', params: () => ({ id: 'p-martin-flytting' }) },
  { route: 'vurder/[id]', params: () => ({ id: 'p-emma-klippe' }), youth: true },
  { route: 'uteblitt/[id]', params: () => ({ id: 'ny', avtale: 'p-gjerde-andreas' }) },
  { route: 'avtalt-sum' },
  { route: 'aret-ditt' },
  // chat
  { route: 'chat/[id]', params: () => ({ id: 'c-emma' }), youth: true },
  { route: 'chat/start', params: () => ({ listing: 'l-tilbyr-gressklipping' }) },
  { route: 'minnabo' },
  { route: 'arrangement/[id]/index', params: () => ({ id: makeEvent() }), youth: true },
  { route: 'arrangement/[id]/chat', params: () => ({ id: makeEvent() }) },
  // people and places
  { route: 'profil', youth: true },
  { route: 'profil/[id]', params: () => ({ id: 'u-andreas' }), youth: true },
  { route: 'profil/rediger' },
  { route: 'partnere' },
  { route: 'partner/[id]', params: async () => ({ id: (await apiClient.listPartners()).find((p) => p.featured)!.id }) },
  { route: 'husstand' },
  // fellesskap
  { route: 'oppslagstavle', youth: true },
  { route: 'utlan', youth: true },
  { route: 'fellesskap-sok', youth: true },
  { route: 'nabolag' },
  { route: 'nabolag-info/[id]', params: () => ({ id: vingnes() }) },
  { route: 'foreninger' },
  { route: 'prosjekter' },
  { route: 'ukas-bilde' },
  { route: 'naboskap' },
  { route: 'sesongsjekk' },
  { route: 'jobbdag/[id]', params: () => ({ id: 'p-gjerde-andreas' }) },
  // trygghet
  { route: 'sikkerhet', youth: true },
  { route: 'rapporter' },
  { route: 'trygge-kontakter' },
  { route: 'blokkerte' },
  { route: 'personvern', youth: true },
  { route: 'verifisering' },
  // settings and help
  { route: 'innstillinger', youth: true },
  { route: 'varslinger' },
  { route: 'varsler', youth: true },
  { route: 'vilkar' },
  { route: 'samtykker' },
  { route: 'slett-konto' },
  { route: 'hjelp' },
  { route: 'bedrift', flags: ['businessRegistration'] },
  // kom i gang
  { route: 'velkommen' },
  { route: 'logg-inn' },
  { route: 'vipps/callback', params: () => ({ error: 'access_denied' }) },
  { route: 'oppsett' },
  { route: 'suspendert' },
];

const YOUTH = { vipps: true, youth: true, age: 16, birthYear: 2010, fullName: 'Emil Nygård', phoneMasked: '' };

// ------------------------------------------------------------
// Reading the rendered host tree
// ------------------------------------------------------------

type Node = TestInstance;
const kids = (n: Node) => n.children.filter((c): c is Node => typeof c !== 'string');

/** A host element that takes a press: Pressable, Touchable* and friends all set the responder + onClick. */
const isPressable = (n: Node) =>
  typeof n.props.onClick === 'function' && typeof n.props.onResponderRelease === 'function' && n.type !== 'TextInput';

const hidesChildren = (n: Node) =>
  n.props.accessibilityElementsHidden === true ||
  n.props['aria-hidden'] === true ||
  n.props.importantForAccessibility === 'no-hide-descendants';

const hasText = (n: Node | string): boolean =>
  typeof n === 'string' ? n.trim().length > 0 : n.children.some(hasText);

const describeNode = (n: Node) => {
  const id = n.props.testID ? `testID=${n.props.testID}` : '';
  const label = n.props.accessibilityLabel ?? n.props['aria-label'];
  const text = collectText(n).slice(0, 40);
  return [id, label ? `label=«${label}»` : '', text ? `text=«${text}»` : '', `style=${JSON.stringify(StyleSheet.flatten(n.props.style) ?? {})}`]
    .filter(Boolean)
    .join(' ');
};
const collectText = (n: Node | string): string =>
  typeof n === 'string' ? n : n.children.map(collectText).join(' ').replace(/\s+/g, ' ').trim();

type Slop = { top: number; bottom: number; left: number; right: number };
const slopOf = (hitSlop: unknown): Slop => {
  if (typeof hitSlop === 'number') return { top: hitSlop, bottom: hitSlop, left: hitSlop, right: hitSlop };
  const s = (hitSlop ?? {}) as Partial<Slop>;
  return { top: s.top ?? 0, bottom: s.bottom ?? 0, left: s.left ?? 0, right: s.right ?? 0 };
};

/**
 * Width/height the style fixes (numbers only – a flex or % size comes from the layout and can't be read here).
 * `minHeight` counts as the height: the design's buttons are exactly their min height with one line of text.
 * `minWidth`/`minHeight` 0 (the flex-shrink fix) say nothing, and a width of 0–1 is a placeholder until onLayout
 * has measured the real width (photo pages), so neither counts.
 */
const fixedSize = (n: Node) => {
  const s = (StyleSheet.flatten(n.props.style) ?? {}) as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === 'number' && v > 1 ? v : undefined);
  return { w: num(s.width), h: num(s.height) ?? num(s.minHeight) };
};

function problems(root: Node) {
  const unlabelled: string[] = [];
  const small: string[] = [];
  const walk = (n: Node, hidden: boolean) => {
    const isHidden = hidden || hidesChildren(n);
    if (isPressable(n)) {
      const label = n.props.accessibilityLabel ?? n.props['aria-label'];
      if (!isHidden && !hasText(n) && !(typeof label === 'string' && label.trim())) unlabelled.push(describeNode(n));
      const slop = slopOf(n.props.hitSlop);
      const chip = Math.max(slop.top, slop.bottom, slop.left, slop.right) <= CHIP_HIT_SLOP && hasText(n);
      // a chip can't grow its hit area past 3 pt a side (neighbours 8 pt apart), so it may be 3 pt short on each side
      const need = chip ? MIN_TOUCH - 2 * CHIP_HIT_SLOP : MIN_TOUCH;
      const { w, h } = fixedSize(n);
      const shortW = w != null && w + slop.left + slop.right < need;
      const shortH = h != null && h + slop.top + slop.bottom < need;
      if (shortW || shortH) small.push(`${describeNode(n)} hitSlop=${JSON.stringify(n.props.hitSlop ?? null)}`);
    }
    kids(n).forEach((c) => walk(c, isHidden));
  };
  walk(root, false);
  return { unlabelled, small };
}

const isBusy = (n: Node): boolean => n.props.accessibilityState?.busy === true || kids(n).some(isBusy);

/**
 * Lets the mock API calls and the queries that follow them finish (the mock client answers on a 0 ms timer), then
 * waits for the skeletons (`busy`) to go – the sweep checks the loaded screen.
 */
async function settle() {
  const tick = () =>
    act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
  for (let i = 0; i < 8; i++) await tick();
  await waitFor(() => expect(isBusy(screen.container)).toBe(false), { timeout: 4000 }).catch(() => undefined);
  for (let i = 0; i < 4; i++) await tick();
}

const levelOne = () => screen.queryAllByRole('header').filter((h) => !h.props['aria-level']);

// ------------------------------------------------------------
// The sweep
// ------------------------------------------------------------

const runs = CASES.flatMap((c) => {
  const who: ('voksen' | 'ungdom')[] = c.youthOnly ? ['ungdom'] : c.youth ? ['voksen', 'ungdom'] : ['voksen'];
  return who.map((w) => ({ ...c, who: w }));
});

// the jest-setup mock itself: a spy on an `import * as` copy would never be called
const expoRouter = jest.requireMock('expo-router');
const realParams = expoRouter.useLocalSearchParams;
afterEach(() => {
  expoRouter.useLocalSearchParams = realParams;
  jest.restoreAllMocks();
  _resetFlagOverrides();
});

// Load every route module before the first test. The first require pulls in most of the app and can take longer
// than one test's 20 s on a busy machine; a run that timed out kept rendering into the next ones and left them empty.
const ROUTE_LOAD_MS = 5 * 60 * 1000;
beforeAll(() => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  new Set(runs.map((r) => r.route)).forEach((route) => require(`../../app/${route}`));
}, ROUTE_LOAD_MS);

describe.each(runs)('$route ($who)', ({ route, params, who, noHeader, flags }) => {
  test('one level-1 header, a label on every icon-only button and 44 pt touch targets', async () => {
    flags?.forEach((f) => setFlagOverride(f, true));
    if (who === 'ungdom') jest.spyOn(apiClient, 'getMyAccount').mockResolvedValue(YOUTH as never);
    const p = params ? await params() : {};
    expoRouter.useLocalSearchParams = () => p;

    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Screen: ComponentType = require(`../../app/${route}`).default;
    await renderWithProviders(<Screen />);
    await settle();

    // the real screen, not its «Fant ikke …» fallback: the params pointed at real test data
    expect({ route, notFound: screen.queryAllByText(/^Fant ikke/).map(collectText) }).toEqual({ route, notFound: [] });
    const { unlabelled, small } = problems(screen.container);
    if (!noHeader) {
      const headers = levelOne().map((h) => collectText(h) || h.props.accessibilityLabel);
      expect({ route, headers }).toEqual({ route, headers: [expect.anything()] });
    }
    expect({ route, unlabelled }).toEqual({ route, unlabelled: [] });
    expect({ route, small }).toEqual({ route, small: [] });
  });
});
