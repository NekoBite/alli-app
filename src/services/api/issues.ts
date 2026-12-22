import { request } from './client';

export type IssueReport = {
  message: string;
  screen: string;
  platform: string;
  version?: string;
  device: string;
  recentErrors: { at: string; what: string }[];
  /** Base64 of a PNG, JPEG or WebP, 2 MB at most. */
  screenshot?: string;
};

/** Report a problem (live ALLI APP back end only). */
export const sendIssue = (report: IssueReport) => request<{ id: number }>('/api/me/issues', { method: 'POST', body: report });
