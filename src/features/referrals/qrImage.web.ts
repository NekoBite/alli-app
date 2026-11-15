/**
 * Saves the invite as a PNG card, for posting where a link cannot go (an Instagram story, a printed
 * flyer, a LINE group photo): the QR code, the username and the link, on white.
 *
 * The QR on screen is an <svg> (react-native-qrcode-svg). It is drawn onto a canvas through an
 * <img>, which needs no network and no library.
 */
export const canSaveQrImage = true;

const W = 720;
const H = 960;

function svgToImage(svg: SVGSVGElement): Promise<HTMLImageElement> {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const xml = new XMLSerializer().serializeToString(clone);
  const src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not draw the QR code.'));
    img.src = src;
  });
}

export async function saveQrImage({ containerId, username, url }: { containerId: string; username: string; url: string }): Promise<void> {
  const svg = document.getElementById(containerId)?.querySelector('svg');
  if (!svg) throw new Error('The QR code is not ready yet.');
  const qr = await svgToImage(svg as SVGSVGElement);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser cannot save images.');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#3FBE7A';
  ctx.fillRect(0, 0, W, 150);
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.font = '700 46px Urbanist_700Bold, Urbanist, system-ui, sans-serif';
  ctx.fillText('Join my ALLI RUN team', W / 2, 92);

  const size = 480;
  ctx.drawImage(qr, (W - size) / 2, 200, size, size);

  ctx.fillStyle = '#181A20';
  ctx.font = '700 52px Urbanist_700Bold, Urbanist, system-ui, sans-serif';
  ctx.fillText(`@${username}`, W / 2, 760);
  ctx.fillStyle = '#5F6368';
  ctx.font = '400 30px Urbanist_400Regular, Urbanist, system-ui, sans-serif';
  ctx.fillText(url.replace(/^https?:\/\//, ''), W / 2, 815);
  ctx.font = '400 26px Urbanist_400Regular, Urbanist, system-ui, sans-serif';
  ctx.fillText('Scan to sign up. You join my team.', W / 2, 880);

  const blob: Blob | null = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('This browser cannot save images.');
  const file = new File([blob], `alli-invite-${username}.png`, { type: 'image/png' });

  // On a phone, offer the image straight to the share sheet (LINE, Instagram, Photos); otherwise download it.
  const nav = navigator as Navigator & { canShare?: (data: { files: File[] }) => boolean };
  if (nav.canShare?.({ files: [file] }) && nav.share) {
    try {
      await nav.share({ files: [file], text: url });
      return;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
  }
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}
