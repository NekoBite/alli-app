import manifest from '../../tools/wireframes/trackfit.icons.json';
import { iconData } from './icons.generated';

describe('kit icons', () => {
  it('exports every icon the manifest names, and nothing else', () => {
    expect(Object.keys(iconData).sort()).toEqual(Object.keys(manifest).sort());
  });

  it('gives every icon at least one outline in a square box', () => {
    for (const [name, icon] of Object.entries(iconData)) {
      expect({ name, ok: icon.size > 0 && icon.paths.length > 0 && icon.paths.every((p) => p.d.startsWith('M')) }).toEqual({ name, ok: true });
    }
  });
});
