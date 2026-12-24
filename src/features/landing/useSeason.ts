import { useEffect, useMemo, useState } from 'react';

import { isAllirun } from '@/config/env';
import { publicInfo, type PublicInfo } from '@/services/api/allirun';

import { currentSeason } from './season';
import { themeFor, type SeasonTheme } from './themes';

/** The address the app was opened with: a `?season=` preview stays on while moving from page to page. */
const OPENED_WITH = (globalThis as { location?: { search?: string } }).location?.search;

/**
 * Today's theme, or null for the plain look. The live app waits for the back office's choice (in the public info, read
 * once per launch) before decorating; if that cannot be read, the calendar decides.
 */
export function useSeason(): { theme: SeasonTheme | null; info: PublicInfo | null } {
  const [info, setInfo] = useState<PublicInfo | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!isAllirun) return;
    let live = true;
    publicInfo().then(
      (i) => live && setInfo(i),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, []);
  const theme = useMemo(() => {
    const server = info?.season ?? null;
    const waiting = isAllirun && !info && !failed;
    return themeFor(currentSeason({ search: OPENED_WITH, server: waiting ? { mode: 'off' } : server }), server?.messages);
  }, [info, failed]);
  return { theme, info };
}
