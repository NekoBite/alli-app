import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Modal, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';

import { membershipArt } from '@/assets/images';
import { Button, Gradient, Icon, Text } from '@/components';
import type { Account } from '@/services/api';
import { KEYS, kv } from '@/services/storage/kv';
import { colors, palette, radius, spacing, themed, useTheme } from '@/theme';
import { dayKey } from '@/utils/time';

import { isMuted, MEMBERSHIP_PURCHASE_ROUTE, noticeContent, noticeKind, type NoticeKind, type NoticeMute } from './notice';

/** Notices closed since the app was opened: each shows once per launch, however often Today is visited. */
const closed = new Set<string>();

type Props = { account: Account | null; /** Who is signed in, so one member's "not today" does not hide it for another. */ who: string };

/**
 * The popup over Today for a member without a running membership: what one gives and costs, or that theirs has expired
 * and what stopped with it. The picture carries no words; the price and benefits are live text (`notice.ts`).
 */
export function MembershipNotice({ account, who }: Props) {
  useTheme();
  const router = useRouter();
  const { height } = useWindowDimensions();
  const [open, setOpen] = useState<NoticeKind | null>(null);
  const [notToday, setNotToday] = useState(false);
  const kind = account ? noticeKind(account) : null;

  useEffect(() => {
    if (!kind || closed.has(`${who}:${kind}`)) return;
    let live = true;
    kv.get<NoticeMute>(KEYS.membershipNotice)
      .catch(() => null)
      .then((mute) => {
        if (live && !isMuted(mute, who, kind, new Date())) setOpen(kind);
      });
    return () => {
      live = false;
    };
  }, [kind, who]);

  if (!account || !kind || open !== kind) return null;
  const content = noticeContent(account, kind);
  const expired = kind === 'expired';
  const art = membershipArt[kind];
  // A short screen crops the picture's top and bottom rather than pushing the benefits out of sight.
  const artSize = { maxHeight: height * 0.26 };

  const close = () => {
    closed.add(`${who}:${kind}`);
    if (notToday) {
      const mute: NoticeMute = { who, kind, day: dayKey() };
      void kv.set(KEYS.membershipNotice, mute).catch(() => undefined);
    }
    setOpen(null);
  };
  const buy = () => {
    close();
    router.push(MEMBERSHIP_PURCHASE_ROUTE);
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
      <View style={styles.center}>
        <Pressable style={styles.scrim} onPress={close} accessibilityLabel="Close" />
        <View style={[styles.card, { maxHeight: height - spacing.xxl * 2 }]} accessibilityViewIsModal>
          <ScrollView bounces={false}>
            {art ? (
              <Image source={art} style={[styles.art, artSize]} resizeMode="cover" accessibilityElementsHidden importantForAccessibility="no" />
            ) : (
              <Gradient style={[styles.art, styles.artFallback, artSize]}>
                <Icon name={expired ? 'time' : 'crown'} size={72} color={palette.dark[1]} />
              </Gradient>
            )}
            <View style={styles.content}>
              <View>
                <Text variant="title" color={expired ? colors.danger : colors.text} accessibilityRole="header">
                  {content.title}
                </Text>
                <Text variant="caption" color={colors.textDim}>
                  {content.body}
                </Text>
              </View>

              {content.points.length ? (
                <View style={styles.points}>
                  <Text variant="captionStrong">{content.listTitle}</Text>
                  {content.points.map((point) => (
                    <View key={point} style={styles.point}>
                      <Icon name={expired ? 'dangerCircle' : 'checkCircle'} size={20} color={expired ? colors.danger : colors.ok} />
                      <Text variant="caption" style={styles.flex}>
                        {point}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}
              {content.keeps ? (
                <Text variant="caption" color={colors.textDim}>
                  {content.keeps}
                </Text>
              ) : null}
            </View>
          </ScrollView>

          <View style={styles.footer}>
            <View style={styles.price}>
              <Text variant="figure">{content.price}</Text>
              <Text variant="caption" color={colors.textDim}>
                {content.period}
              </Text>
            </View>
            <Button label={content.cta} onPress={buy} />
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: notToday }}
              onPress={() => setNotToday(!notToday)}
              style={styles.mute}
            >
              <View style={[styles.box, notToday && styles.boxOn]}>
                {notToday ? <Icon name="check" size={14} color={colors.onPrimary} /> : null}
              </View>
              <Text variant="caption" color={colors.textDim}>
                Don’t show this again today
              </Text>
            </Pressable>
          </View>

          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={close} hitSlop={8} style={styles.close}>
            <Icon name="close" size={18} color={palette.white} />
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = themed(() => ({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  scrim: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: colors.scrim },
  card: {
    width: '100%',
    maxWidth: 420,
    overflow: 'hidden',
    backgroundColor: colors.modal,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
  },
  art: { width: '100%', aspectRatio: 16 / 9 },
  artFallback: { alignItems: 'center', justifyContent: 'center' },
  content: { gap: spacing.md, paddingHorizontal: spacing.gutter, paddingTop: spacing.lg, paddingBottom: spacing.md },
  points: { gap: spacing.sm },
  point: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  footer: {
    gap: spacing.sm,
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderColor: colors.border,
  },
  price: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  mute: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, minHeight: 48 },
  box: {
    width: 20,
    height: 20,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    borderColor: colors.textFaint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  close: {
    position: 'absolute',
    top: spacing.md,
    right: spacing.md,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(9, 16, 29, 0.7)',
  },
}));
