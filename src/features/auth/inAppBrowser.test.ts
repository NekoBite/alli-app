/** Which app's built-in browser a page is in, and the addresses that lead out of it. */
import { androidExitUrl, exitUrl, inAppBrowser, lineExitUrl } from './inAppBrowser';

const ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-A546E; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';

describe('in-app browsers', () => {
  it.each([
    [`${ANDROID} Line/14.19.1/IAB`, 'LINE'],
    [`${IPHONE} Safari Line/14.19.1`, 'LINE'],
    [`${ANDROID} [FB_IAB/FB4A;FBAV/490.0.0.1;]`, 'Facebook'],
    [`${IPHONE} Mobile/22B83 [FBAN/FBIOS;FBAV/490.0;FBDV/iPhone15,2]`, 'Facebook'],
    [`${ANDROID} [FB_IAB/Orca-Android;FBAV/480.0;]`, 'Messenger'],
    [`${IPHONE} [FBAN/MessengerForiOS;FBAV/480.0]`, 'Messenger'],
    [`${ANDROID} Instagram 360.0.0.1 Android`, 'Instagram'],
    [`${IPHONE} Mobile/22B83 Twitter for iPhone/10.70`, 'X'],
    [`${ANDROID} TwitterAndroid`, 'X'],
    [`${IPHONE} Version/18.1 Mobile/15E148 Safari/604.1`, null],
    [ANDROID.replace('; wv', ''), null],
    ['Mozilla/5.0 (X11; Linux x86_64) Chrome/131.0 Safari/537.36', null],
    ['', null],
  ])('%s', (agent, expected) => expect(inAppBrowser(agent)).toBe(expected));

  it('asks LINE for the phone browser once, keeping the invite and the query', () => {
    expect(lineExitUrl('https://alliapp.io/r/somchai')).toBe('https://alliapp.io/r/somchai?openExternalBrowser=1');
    expect(lineExitUrl('https://alliapp.io/sign-in?mode=signup#x')).toBe('https://alliapp.io/sign-in?mode=signup&openExternalBrowser=1#x');
    expect(lineExitUrl('https://alliapp.io/?openExternalBrowser=1')).toBeNull();
  });

  it('offers a way out on Android, and none on an iPhone', () => {
    expect(androidExitUrl('https://alliapp.io/r/somchai')).toBe('intent://alliapp.io/r/somchai#Intent;scheme=https;action=android.intent.action.VIEW;end');
    expect(exitUrl('Facebook', 'https://alliapp.io/sign-in', ANDROID)).toMatch(/^intent:/);
    expect(exitUrl('Instagram', 'https://alliapp.io/sign-in', IPHONE)).toBeNull();
  });
});
