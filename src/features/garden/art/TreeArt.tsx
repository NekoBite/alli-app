import { memo, useId, useMemo } from 'react';
import { SvgXml } from 'react-native-svg';

import type { Layer } from './trees';

/** Layers as the body of an svg; `id` keeps the gradients of two drawings apart. */
export function layersToSvg(layers: readonly Layer[], id: string): string {
  let defs = '';
  const body = layers
    .map((layer, i) => {
      let paint = 'none';
      if (typeof layer.fill === 'string') paint = layer.fill;
      else if (layer.fill) {
        defs += `<linearGradient id="${id}-${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${layer.fill[0]}"/><stop offset="1" stop-color="${layer.fill[1]}"/></linearGradient>`;
        paint = `url(#${id}-${i})`;
      }
      const line = layer.stroke ? ` stroke="${layer.stroke}" stroke-width="${layer.width ?? 1}" stroke-linecap="round" stroke-linejoin="round"` : '';
      return `<path d="${layer.d}" fill="${paint}"${line}${layer.opacity === undefined ? '' : ` opacity="${layer.opacity}"`}/>`;
    })
    .join('');
  return defs ? `<defs>${defs}</defs>${body}` : body;
}

type Props = { layers: readonly Layer[]; box: readonly [number, number, number, number]; height: number };

/** One drawing of `trees.ts`, `height` px tall. */
export const Art = memo(function Art({ layers, box, height }: Props) {
  const id = useId().replace(/\W/g, '');
  const xml = useMemo(() => `<svg viewBox="${box.join(' ')}">${layersToSvg(layers, id)}</svg>`, [layers, box, id]);
  return <SvgXml xml={xml} width={(height * box[2]) / box[3]} height={height} />;
});
