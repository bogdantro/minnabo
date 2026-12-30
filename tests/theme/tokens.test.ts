import { tokens, colors } from '@/theme';
import nb from '@/i18n/nb';

// The old names draw the redesign palette: two palettes on screen at once was the bug.
test('old colour names take their values from the redesign palette', () => {
  expect(tokens.color.navy).toBe(colors.ink);
  expect(tokens.color.navyMuted).toBe(colors.mute);
  // the old green was used for text and icons on white: the deep lime keeps that readable
  expect(tokens.color.lime).toBe(colors.limeDeep);
  expect(tokens.color.bg).toBe(colors.bg);
  expect(tokens.color.line).toBe(colors.line);
});

test('no gradient colours are left in the old tokens (rule 7)', () => {
  expect(tokens.color).not.toHaveProperty('panelFrom');
  expect(tokens.color).not.toHaveProperty('panelTo');
  expect(tokens.color).not.toHaveProperty('limeGradientEnd');
});

test('radius scale carries hero + card', () => {
  expect(tokens.radius.card).toBe(20);
  expect(tokens.radius.hero).toBe(24);
});

test('text scale entries carry fontFamily + lineHeight', () => {
  for (const key of ['display', 'h1', 'question', 'sectionHead', 'section', 'cardTitle', 'body', 'meta'] as const) {
    expect(tokens.text[key].fontSize).toBeGreaterThan(0);
    expect(tokens.text[key].lineHeight).toBeGreaterThan(tokens.text[key].fontSize);
    expect(tokens.text[key].fontFamily).toContain('Figtree');
  }
});

test('type scale steps up: meta < body < cardTitle < sectionHead < display', () => {
  const t = tokens.text;
  expect(t.meta.fontSize).toBeLessThan(t.body.fontSize);
  expect(t.body.fontSize).toBeLessThan(t.cardTitle.fontSize);
  expect(t.cardTitle.fontSize).toBeLessThan(t.sectionHead.fontSize);
  expect(t.sectionHead.fontSize).toBeLessThan(t.display.fontSize);
});

test('nb strings are bokmål and complete for slice 0-2', () => {
  // design 2027: the first tab is «Hjem» (the oppdrag home, rule 9), the inbox tab «Meldinger»
  expect(nb.tabs.oppdrag).toBe('Hjem');
  expect(nb.tabs.innboks).toBe('Meldinger');
  expect(nb.home.question).toMatch(/småjobb/);
  expect(nb.badge.needsHelp).toBe('Trenger hjelp');
  // rule 1: only oppdrag – no "Tilbyr hjelp" badge
  expect(nb.badge).not.toHaveProperty('offersHelp');
  expect(nb.state.offline).toMatch(/nett/i);
});
