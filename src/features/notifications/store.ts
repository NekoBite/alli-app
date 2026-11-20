import { create } from 'zustand';

import { notificationsApi } from '@/services/api/notifications';

type NotificationState = {
  /** Unread notices: the bell's badge. */
  unread: number;
  refresh: () => Promise<void>;
  setUnread: (unread: number) => void;
};

/** Just the bell's count, shared by the bell and the notifications screen. The list itself lives in the screen. */
export const useNotificationStore = create<NotificationState>((set) => ({
  unread: 0,
  async refresh() {
    try {
      const page = await notificationsApi.list({ limit: 1 });
      set({ unread: page.unread });
    } catch {
      // Signed out, or offline: keep the last count.
    }
  },
  setUnread: (unread) => set({ unread }),
}));
