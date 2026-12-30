/** Change log «Language lists»: «Norsk, engelsk» – only the first word capitalised, on the profile and in Rediger profil. */
import nb from '@/i18n/nb';
import { languagesLabel } from '@/i18n/nbXProfil';

test('Rediger profil shows the languages as «Norsk, engelsk», like the profile', () => {
  expect(nb.xMeg.edit.languageList(['Norsk', 'Engelsk'])).toBe('Norsk, engelsk');
  expect(nb.xMeg.edit.languageList(['norsk', 'Engelsk', 'Polsk'])).toBe('Norsk, engelsk, polsk');
  expect(nb.xMeg.edit.languageList(['norsk', 'Engelsk'])).toBe(languagesLabel(['norsk', 'Engelsk']));
});
