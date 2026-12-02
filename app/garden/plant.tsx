import { Redirect } from 'expo-router';

import { useTheme } from '@/theme';

/** Planting Cherries is now buying seeds of the USDT tree. */
export default function PlantRedirect() {
  useTheme();
  return <Redirect href={{ pathname: '/garden/stake', params: { pool: 'usdt' } }} />;
}
