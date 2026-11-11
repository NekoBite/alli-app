-- Ported from the live ALLI Run back end (NekoBite/ALLIAPP-Current): custodial USDT balances, buying
-- membership and extra runs from that balance, the ALLI RUN commission model it pays, deposits,
-- withdrawals with admin review and a payout worker, a protected treasury, usernames, member passwords,
-- versioned settings, maintenance mode and invite-only sign-up.
--
-- Money columns are USDT with 18 decimals (BEP-20 USDT on BNB Chain). Postgres NUMERIC is exact, so
-- sums and differences never pass through floating point.

-- ---------------------------------------------------------------------------------------------------
-- Settings: every change is a new row, nothing is edited in place. Purchases and withdrawals record the
-- version they used, so a past commission can always be explained.
CREATE TABLE settings_versions (
  id          bigserial   PRIMARY KEY,
  config      jsonb       NOT NULL,
  -- No foreign key on purpose: the history must outlive any account, and a TRUNCATE ... CASCADE of
  -- users must never empty the settings.
  created_by  uuid,
  note        text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- The values the live system runs with (its migrations 001 and 004). Commission rates start at 0, as
-- they did there: the client sets them in the back office before launch.
INSERT INTO settings_versions (config, note) VALUES (
  jsonb_build_object(
    'membershipPrice', '25',
    'membershipDays', 30,
    'runCyclesPerMembership', 30,
    'requireActiveMembership', true,
    'commissionLevels', jsonb_build_array(
      jsonb_build_object('type', 'percent', 'value', '0'),
      jsonb_build_object('type', 'percent', 'value', '0'),
      jsonb_build_object('type', 'percent', 'value', '0'),
      jsonb_build_object('type', 'percent', 'value', '0')
    ),
    'maintenanceMode', false,
    'maintenanceMessage', 'ALLI is being upgraded. Please check back soon.',
    'referralRequired', false,
    'withdrawalsEnabled', false,
    'minWithdrawal', '10',
    'withdrawalFee', '0',
    'dailyWithdrawalLimit', '1000',
    'autoApproveBelow', '0',
    'extraRunPrice', '0.8333333',
    'extraRunMaxPerMonth', 300,
    'extraRunCommission', true
  ),
  'Initial settings, matching the live ALLI Run back office'
);

-- ---------------------------------------------------------------------------------------------------
-- Accounts.
--   username       self-chosen, set once, unique ignoring case; also an invite link (/r/<username>)
--   hd_index       derivation index of the member's deposit address (m/44'/60'/0'/0/<hd_index>)
--   password_hash  scrypt, self-describing; NULL until the member chooses one. Staff never have one.
ALTER TABLE users
  ADD COLUMN username text,
  ADD COLUMN hd_index bigserial,
  ADD COLUMN deposit_address text,
  ADD COLUMN password_hash text,
  ADD COLUMN pw_failed_count int NOT NULL DEFAULT 0,
  ADD COLUMN pw_locked_until timestamptz,
  ADD COLUMN disabled_reason text,
  -- Extra back-office permissions for an 'admin', on top of what the role grants (admin/permissions.ts).
  ADD COLUMN admin_permissions jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD CONSTRAINT users_username_format CHECK (username IS NULL OR username ~ '^[A-Za-z0-9_]{3,20}$'),
  ADD CONSTRAINT users_hd_index_range CHECK (hd_index >= 0 AND hd_index < 2147483648);

CREATE UNIQUE INDEX users_username_key ON users (lower(username)) WHERE username IS NOT NULL;
CREATE UNIQUE INDEX users_hd_index_key ON users (hd_index);
CREATE UNIQUE INDEX users_deposit_address_key ON users (lower(deposit_address)) WHERE deposit_address IS NOT NULL;

-- Set when a session came from an emailed code. Replacing an existing password needs one from the last
-- few minutes, so a stolen session token cannot lock the owner out on its own.
ALTER TABLE sessions ADD COLUMN otp_at timestamptz;

-- ---------------------------------------------------------------------------------------------------
-- Custodial USDT. usdt_balances.available always equals the sum of the member's usdt_ledger rows; the
-- CHECK and the conditional debit mean a balance can never go negative, even under concurrent requests.
CREATE TABLE usdt_balances (
  user_id   uuid PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  available numeric(38, 18) NOT NULL DEFAULT 0 CHECK (available >= 0)
);

CREATE TABLE usdt_ledger (
  id         bigserial   PRIMARY KEY,
  user_id    uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  amount     numeric(38, 18) NOT NULL CHECK (amount <> 0),
  kind       text        NOT NULL CHECK (kind IN ('deposit', 'membership_purchase', 'extra_runs_purchase', 'commission',
                                                  'withdrawal', 'withdrawal_reversal', 'adjustment')),
  ref_type   text,
  ref_id     text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX usdt_ledger_user_idx ON usdt_ledger (user_id, id DESC);
CREATE INDEX usdt_ledger_created_idx ON usdt_ledger (created_at);

-- Membership and extra-run sales, however they were paid: from the balance, or on chain through
-- PaymentRouter (intent_id set). One row per sale is what the dashboard's revenue and the monthly
-- extra-run cap are counted from.
CREATE TABLE purchases (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  kind                text        NOT NULL CHECK (kind IN ('membership', 'extra_runs')),
  quantity            int         NOT NULL DEFAULT 1 CHECK (quantity > 0),
  run_cycles_granted  int         NOT NULL DEFAULT 0,
  -- USDT list price: the commissionable base.
  price               numeric(38, 18) NOT NULL CHECK (price >= 0),
  commission_total    numeric(38, 18) NOT NULL DEFAULT 0,
  source              text        NOT NULL CHECK (source IN ('balance', 'chain')),
  -- What the buyer actually paid when it was on chain (ALLI or USDT).
  paid_symbol         text        NOT NULL DEFAULT 'USDT' CHECK (paid_symbol IN ('ALLI', 'USDT')),
  intent_id           text        UNIQUE,
  settings_version_id bigint      NOT NULL REFERENCES settings_versions (id),
  idempotency_key     text,
  created_at          timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, idempotency_key)
);
CREATE INDEX purchases_user_idx ON purchases (user_id, kind, created_at);
CREATE INDEX purchases_created_idx ON purchases (created_at);

-- ALLI RUN commissions are now booked per purchase (intent_id is 'purchase:<id>' or the chain intent).
-- `rule` records the level that paid ("percent:10", "fixed:1"), since a fixed level has no rate_bps.
-- `credited` marks a row that was paid into the member's USDT balance at once.
ALTER TABLE commissions
  ADD COLUMN purchase_id uuid REFERENCES purchases (id) ON DELETE SET NULL,
  ADD COLUMN rule text,
  ADD COLUMN credited boolean NOT NULL DEFAULT false;
CREATE INDEX commissions_created_idx ON commissions (created_at);

-- Run credits bought from the balance are granted against the purchase, once.
ALTER TABLE credit_ledger ADD COLUMN purchase_id uuid REFERENCES purchases (id) ON DELETE SET NULL;
CREATE UNIQUE INDEX credit_ledger_purchase_key ON credit_ledger (purchase_id) WHERE purchase_id IS NOT NULL;

-- ---------------------------------------------------------------------------------------------------
-- Deposits: one row per on-chain USDT transfer log into a member's deposit address, credited once.
CREATE TABLE deposits (
  id           bigserial   PRIMARY KEY,
  user_id      uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  tx_hash      text        NOT NULL,
  log_index    int         NOT NULL,
  block_number bigint      NOT NULL,
  from_address text        NOT NULL,
  amount       numeric(38, 18) NOT NULL CHECK (amount > 0),
  swept_at     timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tx_hash, log_index)
);
CREATE INDEX deposits_user_idx ON deposits (user_id, id DESC);
CREATE INDEX deposits_created_idx ON deposits (created_at);

-- ---------------------------------------------------------------------------------------------------
-- Withdrawals: member requests -> (admin approval) -> payout worker signs, saves, broadcasts, confirms.
--   pending_review --approve--> approved --worker signs--> sending --confirmed--> sent
--   pending_review --reject/cancel--> rejected / cancelled            (amount refunded)
--   approved --reject--> rejected                                     (amount refunded)
--   sending --reverted or dropped--> failed                           (amount refunded)
CREATE TABLE withdrawals (
  id                  bigserial   PRIMARY KEY,
  user_id             uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  to_address          text        NOT NULL,
  amount              numeric(38, 18) NOT NULL CHECK (amount > 0),  -- debited from the balance
  fee                 numeric(38, 18) NOT NULL CHECK (fee >= 0),    -- kept by the platform
  net_amount          numeric(38, 18) NOT NULL CHECK (net_amount > 0), -- sent on chain
  status              text        NOT NULL CHECK (status IN ('pending_review', 'approved', 'sending', 'sent',
                                                             'failed', 'rejected', 'cancelled')),
  settings_version_id bigint      NOT NULL REFERENCES settings_versions (id),
  idempotency_key     text,
  reviewed_by         uuid        REFERENCES users (id) ON DELETE SET NULL,
  reviewed_at         timestamptz,
  reason              text,
  tx_hash             text        UNIQUE,
  raw_tx              text,
  tx_nonce            bigint,
  broadcast_at        timestamptz,
  block_number        bigint,
  sent_at             timestamptz,
  error               text,
  created_at          timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, idempotency_key)
);
CREATE INDEX withdrawals_status_idx ON withdrawals (status, id);
CREATE INDEX withdrawals_user_idx ON withdrawals (user_id, id DESC);
CREATE INDEX withdrawals_created_idx ON withdrawals (created_at);

-- Long-running workers' cursors and status notes.
CREATE TABLE worker_state (
  name       text PRIMARY KEY,
  value      text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------------------------------
-- Treasury. The current treasury is the newest 'applied' row, after promoting any 'pending' row whose
-- waiting period is over. A change needs a superadmin, a signature from the new wallet, and a delay.
CREATE TABLE treasury_challenges (
  nonce        text PRIMARY KEY,
  requested_by uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  address      text        NOT NULL,
  message      text        NOT NULL,
  expires_at   timestamptz NOT NULL,
  used_at      timestamptz
);

CREATE TABLE treasury_changes (
  id           bigserial   PRIMARY KEY,
  address      text        NOT NULL,
  status       text        NOT NULL CHECK (status IN ('pending', 'applied', 'cancelled')),
  signature    text,
  message      text,
  requested_by uuid        REFERENCES users (id) ON DELETE SET NULL,
  requested_at timestamptz NOT NULL DEFAULT now(),
  effective_at timestamptz NOT NULL,
  applied_at   timestamptz,
  cancelled_by uuid        REFERENCES users (id) ON DELETE SET NULL,
  cancelled_at timestamptz
);
CREATE INDEX treasury_changes_status_idx ON treasury_changes (status, effective_at);

-- The audit log also records where a back-office action came from.
ALTER TABLE admin_audit ADD COLUMN ip text;
CREATE INDEX admin_audit_action_idx ON admin_audit (action, created_at DESC);
