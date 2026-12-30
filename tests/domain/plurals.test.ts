/**
 * Change log «Plurals»: every count in the app reads «1 x» / «{n} xer» through the shared helper in
 * src/i18n/plural.ts – never «x(er)» and never «1 xer».
 */
import nb from '@/i18n/nb';
import { plural, pluralWord } from '@/i18n/plural';

test('the plural helper says «1 kommentar» for one and «{n} kommentarer» for the rest, zero included', () => {
  expect(plural(1, 'kommentar', 'kommentarer')).toBe('1 kommentar');
  expect(plural(3, 'kommentar', 'kommentarer')).toBe('3 kommentarer');
  expect(plural(0, 'kommentar', 'kommentarer')).toBe('0 kommentarer');
  expect(pluralWord(1, 'ny', 'nye')).toBe('ny');
  expect(pluralWord(2, 'ny', 'nye')).toBe('nye');
});

test('counts that used to say «1 nye», «1 uleste» or «1 jobber» are singular for one', () => {
  expect(nb.xUng.home.bell(1)).toBe('Varsler, 1 ny');
  expect(nb.meld27.meldinger.unreadA11y('Uleste', 1)).toBe('Uleste, 1 ulest');
  expect(nb.meld27.meldinger.unreadA11y('Uleste', 4)).toBe('Uleste, 4 uleste');
  expect(nb.main.meg.listingsSub(1)).toBe('1 aktiv');
  expect(nb.main.meg.newOffers(1)).toBe('1 ny');
  expect(nb.felles27.post.commentAria(1)).toBe('1 kommentar');
  expect(nb.felles27.post.commentAria(0)).toBe('Kommenter');
  expect(nb.xTrygg.pv.logCountA11y(1)).toBe('Samtykkelogg, 1 oppføring');
  expect(nb.xFelles.event.attGoingN(1)).toBe('Kommer · 1 person');
});

test('time counts are singular for one too: «1 time 1 minutt», «Om 1 uke»', () => {
  expect(nb.jobWorkspace.timerA11y(1, 1)).toBe('Arbeidstid 1 time 1 minutt');
  expect(nb.jobWorkspace.timerA11y(2, 30)).toBe('Arbeidstid 2 timer 30 minutter');
  expect(nb.xFelles.event.inWeeks(1)).toBe('Om 1 uke');
  expect(nb.xFelles.event.inWeeks(3)).toBe('Om 3 uker');
});
