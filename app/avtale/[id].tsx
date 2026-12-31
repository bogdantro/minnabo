import { useLocalSearchParams } from 'expo-router';
import { AvtaleSammendragScreen } from '@/screens/AvtaleSammendragScreen';
export default function Route() {
  // `svar=ja`: the «Jeg kommer» button on the job-day push (PushBridge); `avlys=1`: «Avlys uten å melde fra» on Uteblitt
  const { id, svar, etterkant, avlys } = useLocalSearchParams<{ id: string; svar?: string; etterkant?: string; avlys?: string }>();
  return <AvtaleSammendragScreen proposalId={id ?? ''} answerYes={svar === 'ja'} afterJob={etterkant === '1'} openCancel={avlys === '1'} />;
}
