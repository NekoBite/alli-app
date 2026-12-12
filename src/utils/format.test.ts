import { formatReward, formatRewardIn, setRewardDecimals } from './format';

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

describe('formatReward with the decimals staff set', () => {
  afterEach(() => setRewardDecimals(null));

  it('rounds a small reward to that many decimals, without trailing zeros', () => {
    setRewardDecimals(6);
    expect(formatReward(0.0001234567)).toBe('0.000123');
    expect(formatReward(0.00012)).toBe('0.00012');
    expect(formatReward(-0.0000025)).toBe('-0.000003');
  });

  it('says a reward too small to show is under the smallest step, not 0', () => {
    setRewardDecimals(6);
    expect(formatReward(0.0000001234)).toBe('< 0.000001');
    expect(formatRewardIn(0.0000001234)).toBe('< 0.000001');
    expect(formatRewardIn(0.00012)).toBe('+0.00012');
    setRewardDecimals(10);
    expect(formatReward(0.0000001234)).toBe('0.0000001234');
  });

  it('keeps one decimal from 0.1 up and ignores a setting out of range', () => {
    setRewardDecimals(8);
    expect(formatReward(12.8)).toBe('12.8');
    setRewardDecimals(0);
    expect(formatReward(0.0000001234)).toBe('0.0000001234');
  });
});
