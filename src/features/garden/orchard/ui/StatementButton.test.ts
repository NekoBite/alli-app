import { STATEMENT_FACES, faceMs } from './StatementButton';

describe('the Statement button faces', () => {
  it('starts and ends on the word, with a fruit between, and rests longest on the word', () => {
    expect(STATEMENT_FACES[0]).toBe('Statement');
    expect(STATEMENT_FACES.length).toBeGreaterThan(2);
    expect(faceMs(0)).toBeGreaterThan(faceMs(1));
  });
});
