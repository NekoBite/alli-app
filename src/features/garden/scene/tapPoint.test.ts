import type { GestureResponderEvent } from 'react-native';

import { tapPoint } from './tapPoint';

const event = (nativeEvent: object, currentTarget?: object) =>
  ({ nativeEvent, currentTarget }) as unknown as GestureResponderEvent;

const at = (left: number, top: number) => ({ getBoundingClientRect: () => ({ left, top }) });

describe('tapPoint', () => {
  it('uses locationX/Y where React Native gives them (iOS, Android)', () => {
    expect(tapPoint(event({ locationX: 12, locationY: 34, clientX: 500, clientY: 500 }))).toEqual({ x: 12, y: 34 });
  });

  it("measures a web click against the pressed element's rectangle", () => {
    expect(tapPoint(event({ clientX: 150, clientY: 420 }, at(16, 246)))).toEqual({ x: 134, y: 174 });
  });

  it('falls back to the event target when there is no current target', () => {
    expect(tapPoint(event({ clientX: 50, clientY: 60, target: at(10, 20) }))).toEqual({ x: 40, y: 40 });
  });

  it('gives null rather than a made-up point', () => {
    expect(tapPoint(event({}))).toBeNull();
    expect(tapPoint(event({ clientX: 1, clientY: 2 }))).toBeNull();
  });
});
