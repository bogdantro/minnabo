/**
 * Replaces «Logg inn med Vipps» under `npm run test-login`. Never in a store build.
 * `/logg-inn?demo=<state>` shows the real Logg inn screen in one of its designed states with demo data, so each board
 * can be compared without Vipps: wait, opening, signing, new, ung, back, cancel, err, full.
 * `/logg-inn?demo=suspendert` opens Suspendert with a demo case (the day it opened + an appeal token).
 */
import { StyleSheet, Text, View } from 'react-native';
import { useEffect } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { colors, screenPadding, text } from '../../src/theme/theme';
import { BrandMark } from '../../src/components/BrandMark';
import { Button, FadeUp, Note, Screen } from '../../src/components/ui';
import { LoginView, type LoginViewState } from '../../src/screens/Onboarding/LoginView';
import { suspensionCase } from '../../src/lib/suspension';
import { testPerson, type TestPerson } from './store';

const ADULT = { name: 'Mari Haugen', initials: 'MH', first: 'Mari' };
const YOUTH = { name: 'Emil Bakken', initials: 'EB', first: 'Emil' };

const DEMOS: Record<string, LoginViewState> = {
  wait: { kind: 'wait', phase: 'waiting' },
  opening: { kind: 'wait', phase: 'opening' },
  signing: { kind: 'wait', phase: 'signing' },
  new: { kind: 'ok', who: 'new', ready: true, ...ADULT },
  ung: { kind: 'ok', who: 'ung', ready: true, ...YOUTH },
  back: { kind: 'ok', who: 'back', ready: true, ...ADULT },
  cancel: { kind: 'cancel' },
  err: { kind: 'err' },
  full: { kind: 'full' },
};

export function LoginScreen() {
  const router = useRouter();
  const { demo } = useLocalSearchParams<{ demo?: string }>();
  const enter = (person: TestPerson) => {
    testPerson.set(person);
    router.replace(person === 'youth' ? '/ung' : '/');
  };

  useEffect(() => {
    if (demo !== 'suspendert') return;
    suspensionCase.set({ since: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(), appealToken: 'mock-case-demo' });
    router.replace('/suspendert');
  }, [demo, router]);

  const shown = demo ? DEMOS[demo] : undefined;
  if (shown) {
    const toStart = () => router.replace('/velkommen');
    const go = (next: string) => () => router.setParams({ demo: next });
    return (
      <LoginView
        state={shown}
        onBack={toStart}
        onReopen={go('opening')}
        onCancel={go('cancel')}
        onRetry={go('wait')}
        onToStart={toStart}
        onProceed={() => enter(demo === 'ung' ? 'youth' : 'adult')}
      />
    );
  }

  return (
    <Screen scroll spacer="none">
      <FadeUp style={styles.wrap}>
        <BrandMark size={40} />
        <Text style={[text.h1, styles.title]} accessibilityRole="header">
          Testinnlogging
        </Text>
        <Text style={text.body}>Bare på denne PC-en. Du ser demodata, og ingenting når ekte brukere eller databasen.</Text>
        <View style={styles.btns}>
          <Button label="Logg inn som voksen" icon="user" variant="ink" size="lg" onPress={() => enter('adult')} />
          <Button label="Logg inn som ungdom (16 år)" icon="shield" variant="ghost" size="lg" onPress={() => enter('youth')} />
        </View>
        <Note>Det du gjør, varer til du laster siden på nytt. Bilder kan ikke lastes opp i testmodus.</Note>
      </FadeUp>
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: screenPadding, paddingTop: 48, gap: 14 },
  title: { marginTop: 12, color: colors.ink },
  btns: { gap: 10, marginTop: 12 },
});
