import { useEffect, useState } from 'react';

import { stepCounter, type Condition } from './stepCounter';

/** What can stop the counting on this phone, looked at again every few seconds. Null on an iPhone, where nothing can. */
export function useCondition(everyMs = 3_000): Condition | null {
  const [condition, setCondition] = useState<Condition | null>(null);
  useEffect(() => {
    const look = () => {
      try {
        const next = stepCounter.condition?.() ?? null;
        setCondition((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next));
      } catch {
        // Then it is only not shown.
      }
    };
    look();
    const timer = setInterval(look, everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return condition;
}

/** Android's reasons for closing an app (ApplicationExitInfo), in words. */
const CLOSED: Record<number, string> = {
  1: 'by itself',
  2: 'by the phone',
  3: 'by the phone, to free memory',
  4: 'after an error',
  5: 'after an error',
  6: 'because it did not answer',
  8: 'because a permission changed',
  9: 'by the phone, for using too much',
  10: 'by you',
  11: 'by you',
  13: 'by the phone',
  14: 'by the phone, while asleep',
  16: 'for an update',
};
export const closedBy = (reason: number) => CLOSED[reason] ?? `by Android (${reason})`;
const BY_THE_PHONE = [2, 3, 9, 13, 14];

/** Makers whose phones put apps to sleep to save battery, also ones that count steps. */
const EAGER = /samsung|xiaomi|redmi|poco|oppo|realme|vivo|oneplus|huawei|honor/i;

/** Whether the phone may stop, or already stopped, an app that has to go on in the background. */
export function mayBeStopped(c: Condition): boolean {
  return c.restricted || (!c.unrestricted && (EAGER.test(c.maker) || c.closed.some((x) => BY_THE_PHONE.includes(x.reason))));
}

export const batteryAdvice = (c: Condition) =>
  `${/samsung/i.test(c.maker) ? 'Samsung' : 'Your phone'} may put ALLI Walk to sleep to save battery, and then steps are missed. In settings, open Battery and choose ${/xiaomi|redmi|poco/i.test(c.maker) ? 'No restrictions' : 'Unrestricted'}.`;
