/**
 * Change log «All fields»: every field's accessible name equals its visible label. A Field hands its label to the
 * Input or SelectBox inside it, so a field can't be left nameless or named by its placeholder.
 */
import { screen } from '@testing-library/react-native';
import { ChatInput } from '@/components/chat/ChatParts';
import { AmountInput, Field, Input, SelectBox } from '@/components/ui';
import nb from '@/i18n/nb';
import { renderWithProviders } from '../testUtils';

test('an input inside a Field is named by the Field label, not by its placeholder', async () => {
  await renderWithProviders(
    <Field label="Beskjed (valgfritt)">
      <Input value="" onChangeText={jest.fn()} placeholder="F.eks. ring på når du kommer" />
    </Field>,
  );
  expect(screen.getByLabelText('Beskjed (valgfritt)')).toBeTruthy();
});

test('an own accessibilityLabel still wins over the Field label', async () => {
  await renderWithProviders(
    <Field label="Vanligvis ledig">
      <Input value="" onChangeText={jest.fn()} accessibilityLabel="Når passer det best" />
    </Field>,
  );
  expect(screen.getByLabelText('Når passer det best')).toBeTruthy();
  expect(screen.queryByLabelText('Vanligvis ledig')).toBeNull();
});

test('an amount field and a select box take the Field label; the select box reads its value as the value', async () => {
  await renderWithProviders(
    <>
      <Field label="Beløp">
        <AmountInput value="250" onChangeText={jest.fn()} />
      </Field>
      <Field label="Kommune">
        <SelectBox value="Øyer" onPress={jest.fn()} />
      </Field>
    </>,
  );
  expect(screen.getByLabelText('Beløp').props.value).toBe('250');
  expect(screen.getByLabelText('Kommune').props.accessibilityValue).toEqual({ text: 'Øyer' });
});

test('a chat input without its own name is called «Melding», as on the boards', async () => {
  await renderWithProviders(<ChatInput value="" onChangeText={jest.fn()} onSend={jest.fn()} placeholder="Skriv til MinNabo …" />);
  expect(screen.getByLabelText(nb.xChat.inputLabel)).toBeTruthy();
});
