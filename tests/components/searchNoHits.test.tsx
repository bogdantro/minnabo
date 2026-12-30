/**
 * Change log «No results, all searches»: every search that finds nothing says «Ingen treff på «{søk}»» and keeps
 * its own help line (Hjem, Meldinger and Hjelp have their own screen tests).
 */
import { fireEvent, screen } from '@testing-library/react-native';
import { ChatSearchSheet } from '@/components/chat/ChatSearchSheet';
import nb from '@/i18n/nb';
import { renderWithProviders } from '../testUtils';

test('«Søk i samtalen» with no matching message says «Ingen treff på «{søk}»»', async () => {
  await renderWithProviders(<ChatSearchSheet visible messages={[]} nameOf={() => ''} onClose={jest.fn()} onPick={jest.fn()} />);
  await fireEvent.changeText(screen.getByPlaceholderText('Søk etter ord …'), ' snøfres ');
  expect(screen.getByText('Ingen treff på «snøfres»')).toBeTruthy();
});

test('the Nabolag list and the area picker use the same title and keep their own help line', () => {
  expect(nb.felles27.nabolag.noHits('Fåberg')).toBe('Ingen treff på «Fåberg»');
  expect(nb.editProfile.areaNone('Fåberg', 'Øyer')).toBe('Ingen treff på «Fåberg». Velg «Hele Øyer» om området ditt mangler.');
  expect(nb.chatSearch.count(2, 'ved')).toBe('2 meldinger');
  expect(nb.chatSearch.count(1, 'ved')).toBe('1 melding');
});
