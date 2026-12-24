import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Card, Icon, Logo, RankBadge, Text, type IconName } from '@/components';
import { isAllirun } from '@/config/env';
import { accessories, Particles, StringLights } from '@/features/landing/Decor';
import { Aurora, LiveStats, LogoHalo, NewYearCountdown, RotatingLine, ScrollCue, Shimmer, type Stat } from '@/features/landing/Hero';
import { Hill, Scene } from '@/features/landing/Scene';
import { linesFor } from '@/features/landing/themes';
import { useSeason } from '@/features/landing/useSeason';
import { colors, radius, spacing, themed, useTheme } from '@/theme';

/**
 * The front page, for every signed-out visitor: the landing of the old member page (/classic) brought into the app.
 * An animated hero (the logo on a running track, a rotating line, "Run The Future. Earn The Glow.", live figures from the
 * server's settings), dressed for the season with its animated picture, words and colours (see `features/landing/season.ts`), then what ALLI is, how it works, the
 * membership and referral programme with the live price and commission levels, ALLICOIN, questions, and the way in:
 * Sign up (create an account, then onboarding) or Log in.
 */

const ALLI_CONTRACT = '0x823FD06ADaA5588140552C50e453885d35a5A1Fd';
const BSCSCAN = 'https://bscscan.com/token/0x823fd06adaa5588140552c50e453885d35a5a1fd';
const MAX = 960;

const HIGHLIGHTS: { icon: IconName; title: string; body: string }[] = [
  { icon: 'link', title: 'On-chain on BNB', body: 'Rewards in ALLICOIN (BEP-20)' },
  { icon: 'shield', title: 'Verifiable token', body: 'The contract is public on BscScan' },
  isAllirun
    ? { icon: 'wallet', title: 'Your own deposit address', body: 'USDT and ALLI sent to it are added to your balance' }
    : { icon: 'wallet', title: 'Wallet included', body: 'Your wallet is created when you sign up' },
  { icon: 'download', title: 'Withdraw anytime', body: 'Send USDT to your own BNB Chain wallet' },
];

const STEPS: { icon: IconName; title: string; body: string }[] = [
  {
    icon: 'addUser',
    title: 'Sign up free',
    body: isAllirun ? 'Create an account with your email. Your deposit address is ready at once.' : 'Create an account with your email. Your wallet is created for you.',
  },
  { icon: 'download', title: 'Deposit USDT', body: 'Send USDT (BEP-20) to your address. It shows in your balance once confirmed.' },
  { icon: 'lightning', title: 'Activate membership', body: 'Activate your membership from your balance to unlock run cycles and team commission.' },
  { icon: 'users', title: 'Invite & earn more', body: 'Build a team and earn commission every time a member of your team activates.' },
];

const FAQ: { q: string; a: string }[] = [
  { q: 'Is it free to sign up?', a: 'Yes. Creating an account only needs your email. A membership is paid from your USDT balance when you choose to activate it.' },
  { q: 'How do I sign in?', a: 'With your email and password. The first time, we email you a 6-digit code and you choose a password. Forgot it? Ask for a new code.' },
  { q: 'How do I deposit?', a: 'Your account shows your personal BNB Chain address. Send USDT on the BNB Smart Chain (BEP-20) network only. Other tokens or networks cannot be recovered. Deposits show after the network confirms them, usually within a minute or two.' },
  { q: 'How does the referral programme work?', a: 'Share your invite link. When someone in your team activates a membership, you earn a commission, paid straight to your balance. The percentage for each generation is shown above and comes from the live settings.' },
  { q: 'How do I withdraw?', a: 'Request a withdrawal to your own BNB Chain wallet from your account. Requests are reviewed, then sent on-chain. On-chain transfers cannot be reversed, so check your address carefully.' },
  { q: 'I was on AURA RUN. Can I bring my account?', a: 'Yes. Create your account, and the app asks whether you were an AURA RUN member. Your team and your progress come over. The old AURA RUN wallet does not.' },
  { q: 'What is ALLICOIN (ALLI)?', a: 'ALLICOIN is the reward token of the ALLI ecosystem, a BEP-20 token on BNB Smart Chain. Its contract is public on BscScan. No third-party audit has been published for it.' },
];

const levelLabel = (l: { type: 'percent' | 'fixed'; value: string }) => (l.type === 'percent' ? `${Number(l.value)}%` : `${Number(l.value)} USDT`);

export default function WelcomeScreen() {
  const { scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { width } = useWindowDimensions();
  // `info`: the live price, run cycles and commission levels, so the page never promises what the system does not pay.
  const { theme, info } = useSeason();
  const [open, setOpen] = useState<number | null>(null);
  const go = (mode: 'signup' | 'signin') => router.push({ pathname: '/sign-in', params: { mode } });

  const content = Math.min(width, MAX) - spacing.gutter * 2;
  const cols = width >= 900 ? 4 : width >= 560 ? 2 : 1;
  const cardWidth = (content - spacing.md * (cols - 1)) / cols;
  const wide = width >= 700;
  const orb = wide ? 112 : 84;
  const picture = theme?.picture;
  const accent = picture?.accent[scheme === 'dark' ? 'dark' : 'light'] ?? colors.accent;
  const pictureHeight = wide ? 340 : 222;
  const scroller = useRef<ScrollView>(null);
  const [hero, setHero] = useState({ w: 0, h: 0 });
  const [heroInView, setHeroInView] = useState(true);
  const [highlightsY, setHighlightsY] = useState(0);
  const levels = (info?.commissionLevels ?? []).map((l, i) => ({ ...l, gen: i + 1 })).filter((l) => Number(l.value) > 0);

  const topLevel = levels.reduce((m, l) => (l.type === 'percent' ? Math.max(m, Number(l.value)) : m), 0);
  const stats: Stat[] = info
    ? [
        { value: Number(info.membershipPrice), suffix: ' USDT', label: 'Membership' },
        { value: info.runCyclesPerMembership, label: info.runCyclesPerMembership === 1 ? 'Run cycle included' : 'Run cycles included' },
        ...(topLevel > 0 ? [{ value: topLevel, suffix: '%', label: 'Top team commission' }] : []),
      ]
    : [];

  return (
    <View style={styles.root}>
      <View style={[styles.bar, { paddingTop: insets.top + spacing.sm }]}>
        <View style={styles.barInner}>
          <View style={styles.brand}>
            <Logo size={30} />
            <Text variant="heading">ALLI APP</Text>
          </View>
          <View style={styles.barActions}>
            <Button label="Log in" variant="ghost" size="sm" onPress={() => go('signin')} />
            {wide ? <Button label="Sign up" size="sm" onPress={() => go('signup')} /> : null}
          </View>
        </View>
      </View>

      <ScrollView
        ref={scroller}
        contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xxl }}
        scrollEventThrottle={200}
        onScroll={(e) => {
          const inView = e.nativeEvent.contentOffset.y < hero.h;
          if (inView !== heroInView) setHeroInView(inView);
        }}
      >
        {/* Hero: full width, so the picture, the glow and the particles reach the edges. */}
        <View style={styles.heroWrap} onLayout={(e) => setHero({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
          {picture ? (
            <>
              <Scene key={theme.id} picture={picture} width={hero.w} height={pictureHeight} active={heroInView} style={styles.picture} />
              <Hill width={hero.w} top={pictureHeight} color={colors.bg} />
            </>
          ) : null}
          <Aurora width={hero.w} height={hero.h} glow={picture?.glow} />
          {picture ? (
            <>
              <Particles key={theme.id} spec={picture.particles} width={hero.w} height={hero.h} active={heroInView} count={wide ? 40 : 22} />
              <StringLights width={hero.w} bulbs={picture.lights} active={heroInView} />
            </>
          ) : null}
          <View style={styles.hero}>
            <View style={picture ? [styles.onPicture, { height: pictureHeight - spacing.lg }] : undefined}>
              <LogoHalo size={orb} accessory={theme ? accessories[theme.accessory] : undefined} onPicture={!!picture} />
            </View>
            <View style={styles.badge}>
              <Icon name={theme?.icon ?? 'lightning'} size={16} color={theme?.iconColor ?? colors.accent} />
              <Text variant="label" color={accent} center style={styles.badgeText}>
                {theme ? `${theme.text.greeting} · Move-to-Earn` : 'Move-to-Earn · BNB Smart Chain'}
              </Text>
            </View>
            {theme?.countdown ? <NewYearCountdown /> : null}
            <RotatingLine key={theme?.id ?? 'plain'} lines={linesFor(theme)} color={colors.textDim} />
            <Text variant={wide ? 'hero' : 'titleLarge'} center style={styles.h1} accessibilityRole="header">
              {theme?.text.headline ?? 'Run The Future.'} <Text variant={wide ? 'hero' : 'titleLarge'} color={accent}>Earn The Glow.</Text>
            </Text>
            <Text variant="subtitle" center color={colors.textDim} style={styles.lead}>
              Turn your daily run into real on-chain rewards, and grow with a transparent referral programme paid in ALLICOIN and USDT.
            </Text>
            <View style={styles.cta}>
              <Shimmer style={styles.ctaButton}>
                <Button label="Sign up" onPress={() => go('signup')} />
              </Shimmer>
              <Button label="Log in" variant="secondary" onPress={() => go('signin')} style={styles.ctaButton} />
            </View>
            <Text variant="caption" center color={colors.textDim}>
              {isAllirun ? 'Sign up with just your email. It takes a minute.' : 'Sign up with just your email. Your wallet is ready in seconds.'}
            </Text>
            {stats.length ? <LiveStats stats={stats} /> : null}
            <ScrollCue onPress={() => scroller.current?.scrollTo({ y: highlightsY - spacing.lg, animated: true })} />
          </View>
        </View>

        <View style={styles.page}>
          {/* Highlights */}
          <View style={styles.grid} onLayout={(e) => setHighlightsY(hero.h + e.nativeEvent.layout.y)}>
            {HIGHLIGHTS.map((h) => (
              <Card key={h.title} style={[styles.card, { width: cardWidth }]}>
                <View style={styles.ico}>
                  <Icon name={h.icon} size={22} color={colors.accent} />
                </View>
                <Text variant="bodyStrong">{h.title}</Text>
                <Text variant="caption" color={colors.textDim}>
                  {h.body}
                </Text>
              </Card>
            ))}
          </View>

          {/* How it works */}
          <Section title="How it works" sub="Four simple steps from sign-up to your first reward.">
            <View style={styles.grid}>
              {STEPS.map((s, i) => (
                <Card key={s.title} style={[styles.card, { width: cardWidth }]}>
                  <View style={styles.stepHead}>
                    <View style={styles.ico}>
                      <Icon name={s.icon} size={22} color={colors.accent} />
                    </View>
                    <Text variant="dataStrong" color={colors.textFaint}>
                      {String(i + 1).padStart(2, '0')}
                    </Text>
                  </View>
                  <Text variant="bodyStrong">{s.title}</Text>
                  <Text variant="caption" color={colors.textDim}>
                    {s.body}
                  </Text>
                </Card>
              ))}
            </View>
          </Section>

          {/* Membership */}
          <Section title="One membership. Everything unlocked." sub="Run cycles never expire. Your membership keeps you in the referral programme.">
            <Card tone="accent" style={styles.plan}>
              <Text variant="label" color={colors.accent}>
                MEMBERSHIP
              </Text>
              <Text variant="title">Member</Text>
              {info ? (
                <Text variant="titleLarge">
                  {Number(info.membershipPrice)} <Text variant="body" color={colors.textDim}>USDT / {info.membershipDays} days</Text>
                </Text>
              ) : null}
              {[
                info ? `${info.runCyclesPerMembership} run cycle${info.runCyclesPerMembership === 1 ? '' : 's'} with every activation` : 'Run cycles with every activation',
                'Run cycles never expire, even if your membership lapses',
                'Earn commission from your team',
              ].map((line) => (
                <View key={line} style={styles.tick}>
                  <Icon name="checkCircle" size={20} color={colors.accent} />
                  <Text variant="body" style={styles.flex}>
                    {line}
                  </Text>
                </View>
              ))}
              <Button label="Sign up" onPress={() => go('signup')} />
            </Card>
          </Section>

          {/* Referral */}
          <Section title="Build your team. Earn deeper." sub="Share your invite link and earn a commission every time someone in your team activates a membership. Paid instantly in USDT to your balance.">
            <Card style={styles.gap}>
              {levels.length ? (
                <View style={styles.gens}>
                  {levels.map((l) => (
                    <View key={l.gen} style={styles.gen}>
                      <Text variant="caption" color={colors.textDim}>
                        Gen {l.gen}
                      </Text>
                      <Text variant="heading" color={colors.accent}>
                        {levelLabel(l)}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}
              <View style={styles.ranks} accessibilityLabel="Ten team ranks, from level 1 to level 10">
                {Array.from({ length: 10 }, (_, i) => (
                  <RankBadge key={i} level={i + 1} size={wide ? 52 : 40} />
                ))}
              </View>
              <Text variant="caption" color={colors.textDim} center>
                Ten ranks to climb as your team grows.
              </Text>
              <Button label="Get my link" onPress={() => go('signup')} />
            </Card>
          </Section>

          {/* Token */}
          <Section title="ALLICOIN, verifiable on BNB Chain" sub="ALLICOIN is a real BEP-20 token with a fixed supply of 10,000,000,000 and no mint function. The contract is public. Don't trust, verify.">
            <Card style={styles.gap}>
              <Text variant="address" selectable center>
                {ALLI_CONTRACT}
              </Text>
              <View style={styles.facts}>
                {[
                  ['BEP-20', 'Token standard'],
                  ['BNB Chain', 'Network'],
                  ['ALLI', 'Symbol'],
                ].map(([b, s]) => (
                  <View key={s} style={styles.fact}>
                    <Text variant="bodyStrong">{b}</Text>
                    <Text variant="caption" color={colors.textDim}>
                      {s}
                    </Text>
                  </View>
                ))}
              </View>
              <Button label="View on BscScan" variant="outline" onPress={() => void Linking.openURL(BSCSCAN)} />
            </Card>
          </Section>

          {/* FAQ */}
          <Section title="Frequently asked questions">
            <Card style={styles.faq}>
              {FAQ.map((f, i) => (
                <Pressable
                  key={f.q}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: open === i }}
                  onPress={() => setOpen(open === i ? null : i)}
                  style={[styles.faqItem, i > 0 && styles.faqLine]}
                >
                  <View style={styles.faqHead}>
                    <Text variant="bodyStrong" style={styles.flex}>
                      {f.q}
                    </Text>
                    <Icon name={open === i ? 'chevronUp' : 'chevronDown'} size={20} color={colors.textDim} />
                  </View>
                  {open === i ? (
                    <Text variant="body" color={colors.textDim}>
                      {f.a}
                    </Text>
                  ) : null}
                </Pressable>
              ))}
            </Card>
          </Section>

          {/* Closing call */}
          <Card tone="accent" style={styles.end}>
            <Text variant="title" center>
              Ready to <Text variant="title" color={colors.accent}>Move, Glow & Earn?</Text>
            </Text>
            <Text variant="body" center color={colors.textDim}>
              Join with your email and get your wallet in seconds.
            </Text>
            <View style={styles.cta}>
              <Button label="Sign up free" onPress={() => go('signup')} style={styles.ctaButton} />
              <Button label="Log in" variant="secondary" onPress={() => go('signin')} style={styles.ctaButton} />
            </View>
          </Card>

          <Text variant="caption" center color={colors.textFaint} style={styles.foot}>
            © 2026 ALLI APP · Built on BNB Smart Chain. Digital assets are volatile and can lose value. This is not financial advice.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

function Section({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="title" center>
        {title}
      </Text>
      {sub ? (
        <Text variant="body" center color={colors.textDim} style={styles.sub}>
          {sub}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

const styles = themed(() => ({
  root: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  gap: { gap: spacing.lg },
  bar: { backgroundColor: colors.bgPlain, borderBottomWidth: 1, borderBottomColor: colors.border, paddingHorizontal: spacing.gutter, paddingBottom: spacing.sm },
  barInner: { width: '100%', maxWidth: MAX - spacing.gutter * 2, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  barActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  page: { width: '100%', maxWidth: MAX, paddingHorizontal: spacing.gutter, alignSelf: 'center', gap: spacing.xxl },
  heroWrap: { width: '100%', overflow: 'hidden', marginBottom: spacing.xl },
  hero: { width: '100%', maxWidth: MAX, alignSelf: 'center', alignItems: 'center', gap: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.md, paddingHorizontal: spacing.gutter },
  picture: { position: 'absolute', left: 0, top: 0 },
  onPicture: { justifyContent: 'center' },
  badgeText: { flexShrink: 1 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
  },
  h1: { maxWidth: 920 },
  lead: { maxWidth: 560 },
  cta: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.md, alignSelf: 'stretch' },
  ctaButton: { flexGrow: 1, flexBasis: 160, maxWidth: 260 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  card: { gap: spacing.sm },
  ico: { width: 42, height: 42, borderRadius: radius.lg, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  stepHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  section: { gap: spacing.lg },
  sub: { maxWidth: 620, alignSelf: 'center' },
  plan: { gap: spacing.md, width: '100%', maxWidth: 460, alignSelf: 'center' },
  tick: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  gens: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.md },
  gen: { alignItems: 'center', minWidth: 72, paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: radius.lg, backgroundColor: colors.primarySoft },
  ranks: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.xs },
  facts: { flexDirection: 'row', justifyContent: 'space-around', gap: spacing.md },
  fact: { alignItems: 'center' },
  faq: { gap: 0, paddingVertical: spacing.xs },
  faqItem: { paddingVertical: spacing.md, gap: spacing.sm },
  faqLine: { borderTopWidth: 1, borderTopColor: colors.border },
  faqHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  end: { gap: spacing.md, alignItems: 'center' },
  foot: { marginTop: -spacing.md },
}));
