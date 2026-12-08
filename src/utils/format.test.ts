import { formatReward } from './format';

describe('formatReward', () => {
  it('shows every digit of a tiny reward', () => {
    expect(formatReward(0.000003)).toBe('0.000003');
    expect(formatReward('0.003')).toBe('0.003');
    expect(formatReward(0.0000001234)).toBe('0.0000001234');
    expect(formatReward(0.09)).toBe('0.09');
  });

  it('shows one decimal from 0.1 up', () => {
    expect(formatReward(0.1)).toBe('0.1');
    expect(formatReward(0.34)).toBe('0.3');
    expect(formatReward(12.8)).toBe('12.8');
    expect(formatReward(1234.56)).toBe('1,234.6');
  });

  it('shows zero as 0 and keeps the sign', () => {
    expect(formatReward(0)).toBe('0');
    expect(formatReward('0.000000000000000000')).toBe('0');
    expect(formatReward(-0.000002)).toBe('-0.000002');
  });
});
