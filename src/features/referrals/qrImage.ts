/**
 * Saving the invite QR as an image. The phone app shares the link through the system share sheet
 * instead, so there is nothing to do here; the web version is `qrImage.web.ts`.
 */
export const canSaveQrImage = false;

export async function saveQrImage(_options: { containerId: string; username: string; url: string }): Promise<void> {
  throw new Error('Saving the QR code is available on the web site.');
}
