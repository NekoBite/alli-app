/**
 * The member picks a picture from their phone's library, returned as base64 (null if they back out). The system picker
 * needs no permission: the app sees only the picture chosen. The web has its own (`pickScreenshot.web.ts`).
 */
import * as ImagePicker from 'expo-image-picker';

export async function pickScreenshot(): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], base64: true, quality: 0.6 });
  if (result.canceled) return null;
  return result.assets[0]?.base64 ?? null;
}
