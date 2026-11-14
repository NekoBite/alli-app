import { Alert, Platform, type AlertButton } from 'react-native';

/**
 * `Alert.alert`, but one that also works in a browser. React Native Web's Alert does nothing, so on
 * the web an error would vanish and a "Discard this run?" question would never be asked.
 *
 * On the web: no choice or one button is `window.alert`; a cancel plus one action is
 * `window.confirm`; several actions are offered one `confirm` at a time, first accepted wins.
 */
export function showAlert(title: string, message?: string, buttons?: AlertButton[]): void {
  if (Platform.OS !== 'web') {
    Alert.alert(title, message, buttons);
    return;
  }
  const text = message ? `${title}\n\n${message}` : title;
  const w = globalThis as unknown as { alert?: (m: string) => void; confirm?: (m: string) => boolean };
  const actions = (buttons ?? []).filter((b) => b.style !== 'cancel');
  const cancel = (buttons ?? []).find((b) => b.style === 'cancel');

  if (actions.length === 0) {
    w.alert?.(text);
    cancel?.onPress?.();
    return;
  }
  if (actions.length === 1 && !cancel) {
    w.alert?.(text);
    actions[0]?.onPress?.();
    return;
  }
  for (const action of actions) {
    const question = actions.length === 1 ? text : `${text}\n\n${action.text ?? 'OK'}?`;
    if (w.confirm?.(question)) {
      action.onPress?.();
      return;
    }
  }
  cancel?.onPress?.();
}
