import { Redirect, useLocalSearchParams } from 'expo-router';

import { useTheme } from '@/theme';

/** Selling trees back is now taking ALLI out of a stake. */
export default function SellRedirect() {
  useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Redirect href={{ pathname: '/garden/unstake/[id]', params: { id: String(id) } }} />;
}
