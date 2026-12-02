import { Redirect } from 'expo-router';

import { useTheme } from '@/theme';

/** The old seed shop is retired: the Garden is staking now. Anyone with the old link lands where Cherries are planted. */
export default function SeedShopRedirect() {
  useTheme();
  return <Redirect href="/garden/plant" />;
}
