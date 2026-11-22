import { isAllirun, isMock } from '@/config/env';
import { allirunReferrals } from './allirun';
import { defaultRates, inviteLink, REFERRAL_RULES, type ReferralRates } from '@/features/referrals/rules';
import { standInStatus } from '@/features/referrals/standIn';
import type {
  Downline,
  DownlineMember,
  ProgramDetail,
  ReferralHub,
  ReferralProgramId,
} from '@/features/referrals/types';
import { delay, request } from './client';

/**
 * Referral programs (wireframes section 06). The server owns every number here: codes are minted
 * server-side, attribution happens at sign-up, and commissions are booked when the triggering
 * purchase is confirmed on chain (see docs/referral-programs.md).
 */
export interface ReferralApi {
  getHub(): Promise<ReferralHub>;
  getProgram(program: ReferralProgramId): Promise<ProgramDetail>;
  getDownline(program: ReferralProgramId): Promise<Downline>;
  /** Binds the signed-in member to the sponsor behind `code`, in that code's program only. */
  attribute(code: string): Promise<{ program: ReferralProgramId }>;
  /**
   * The commission rates in force now. Every "20% of their upgrade" line on screen is built from
   * these, so what the app says and what the server pays cannot disagree.
   */
  getRates(): Promise<ReferralRates>;
}

const live: ReferralApi = {
  getHub: () => request('/v1/referrals'),
  getProgram: (program) => request(`/v1/referrals/${program}`),
  getDownline: (program) => request(`/v1/referrals/${program}/downline`),
  attribute: (code) => request('/v1/referrals/attribute', { method: 'POST', body: { code } }),
  getRates: () => request('/v1/referrals/rates', { anonymous: true }),
};

const CODES: Record<ReferralProgramId, string> = {
  run: 'RUN-7KQ2XA',
  garden: 'GRD-3M9PLE',
  market: 'MKT-P4W8ZN',
  card: 'CRD-9TQ4HB',
};

const summary = (program: ReferralProgramId) => ({
  program,
  code: CODES[program],
  link: inviteLink(CODES[program]),
});

const MOCK_DETAIL: Record<ReferralProgramId, ProgramDetail> = {
  run: {
    ...summary('run'),
    status: 'earning',
    earned: { usdt: 842.17, alli: 0 },
    teamSize: 255,
    teamByGeneration: [5, 38, 94, 118],
    qualification: [
      { label: 'Silver tier or higher', met: true },
      { label: 'Membership active', met: true, detail: 'until 3 Oct' },
    ],
    rolledUp: { usdt: 58.4, alli: 0 },
    milestone: {
      label: 'Path to Gold',
      progress: 3,
      goal: 5,
      detail: '5 direct referrals upgraded to Silver unlocks Gold.',
    },
  },
  garden: {
    ...summary('garden'),
    status: 'earning',
    earned: { usdt: 128.4, alli: 1240 },
    teamSize: 42,
    teamByGeneration: [9, 14, 19],
    qualification: [
      { label: 'Own at least one growing tree', met: true },
      { label: 'Membership active', met: true },
    ],
    rolledUp: { usdt: 11.9, alli: 0 },
  },
  market: {
    ...summary('market'),
    status: 'earning',
    earned: { usdt: 36.9, alli: 0 },
    teamSize: 17,
    teamByGeneration: [6, 11],
    qualification: [
      { label: 'Any tier — no Silver needed', met: true },
      { label: 'Verify identity for payouts over 100 USDT', met: false, soft: true },
    ],
    rolledUp: { usdt: 4.3, alli: 0 },
  },
  card: {
    ...summary('card'),
    status: 'comingSoon',
    earned: { usdt: 0, alli: 0 },
    teamSize: 12,
    teamByGeneration: [12],
    qualification: [],
    rolledUp: { usdt: 0, alli: 0 },
    waitlist: { friends: 12, queuePosition: 1204 },
  },
};

/** Sample team for the demo, by username, as members see their own team. */
const RUN_DOWNLINE: DownlineMember[] = [
  { id: 'm1', handle: 'somchai_runs', generation: 1, sponsorId: null, tier: 'silver', qualified: true, note: 'joined Aug 2' },
  { id: 'm2', handle: 'mali_fit', generation: 1, sponsorId: null, tier: 'gold', qualified: true, note: 'joined Aug 9' },
  { id: 'm3', handle: 'nok_walks', generation: 2, sponsorId: 'm1', tier: 'silver', qualified: true, note: 'joined Aug 21' },
  { id: 'm4', handle: 'pim_pace', generation: 2, sponsorId: 'm1', tier: 'leather', qualified: false, note: 'joined Aug 30' },
  { id: 'm5', handle: 'arthit99', generation: 2, sponsorId: 'm2', tier: 'silver', qualified: true, note: 'joined Aug 28' },
  { id: 'm6', handle: 'ploy_steps', generation: 2, sponsorId: 'm2', tier: 'silver', qualified: true, note: 'joined Sep 3' },
  { id: 'm7', handle: 'kittiya', generation: 3, sponsorId: 'm3', tier: 'silver', qualified: true, note: 'joined Sep 12' },
  { id: 'm8', handle: 'tong_run', generation: 3, sponsorId: 'm3', tier: 'leather', qualified: true, note: 'joined Sep 14' },
  { id: 'm9', handle: 'fah_fitness', generation: 3, sponsorId: 'm5', tier: 'silver', qualified: true, note: 'joined Sep 20' },
  { id: 'm10', handle: 'beam_b', generation: 3, sponsorId: 'm5', tier: 'leather', qualified: false, note: 'joined Sep 22' },
  { id: 'm11', handle: 'joe_jogs', generation: 3, sponsorId: 'm6', tier: 'silver', qualified: true, note: 'joined Sep 25' },
  { id: 'm12', handle: 'mint_moves', generation: 4, sponsorId: 'm7', tier: 'leather', qualified: true, note: 'joined Oct 2' },
  { id: 'm13', handle: 'oat_outdoor', generation: 4, sponsorId: 'm9', tier: 'leather', qualified: true, note: 'joined Oct 8' },
  { id: 'm14', handle: 'gift_g', generation: 4, sponsorId: 'm9', tier: 'leather', qualified: false, note: 'joined Oct 11' },
  // Stand-ins: the old AURA RUN team, not in this team yet (not counted in the team size).
  { id: 'o1', handle: 'n*****@gmail.com', generation: 1, sponsorId: null, tier: 'leather', qualified: false, note: standInStatus('not_joined', false), standIn: 'not_joined' },
  { id: 'o2', handle: 'wanchai_r', generation: 2, sponsorId: 'm1', tier: 'leather', qualified: false, note: standInStatus('joined', false), standIn: 'joined' },
];

const mock: ReferralApi = {
  getHub: () =>
    delay<ReferralHub>({
      totalEarnedUsdt: 1007.47,
      paidOutUsdt: 912.4,
      rolledUpUsdt: 74.6,
      programs: (['run', 'garden', 'market', 'card'] as const).map((p) => {
        const { program, code, link, status, earned, teamSize } = MOCK_DETAIL[p];
        return { program, code, link, status, earned, teamSize };
      }),
    }),
  getProgram: (program) => delay({ ...MOCK_DETAIL[program] }),
  getDownline: (program) =>
    delay<Downline>({
      program,
      total: program === 'run' ? RUN_DOWNLINE.filter((m) => !m.standIn).length : MOCK_DETAIL[program].teamSize,
      members: program === 'run' ? RUN_DOWNLINE : RUN_DOWNLINE.slice(0, program === 'card' ? 0 : 4),
    }),
  getRates: () => delay<ReferralRates>(defaultRates(), 100),
  async attribute(code) {
    const prefix = code.split('-')[0]?.toUpperCase();
    const hit = Object.values(REFERRAL_RULES).find((r) => r.codePrefix === prefix);
    if (!hit) throw new Error('That invite code is not valid.');
    return delay({ program: hit.program });
  },
};

export const referralApi: ReferralApi = isMock ? mock : isAllirun ? allirunReferrals : live;
