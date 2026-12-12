import { weeklySchedule } from './alert-rules';

describe('weeklySchedule America/Los_Angeles fall-back', () => {
  it('stays not-due at 0:59 local before the repeated 1am hour', () => {
    // Distinct from spring-forward, which skips 2am. Fall-back repeats 1am:
    // 2026-11-01T07:59Z is 00:59 PDT, still before weeklyHourLocal 1.
    expect(
      weeklySchedule(
        new Date('2026-11-01T07:59:00.000Z'),
        'America/Los_Angeles',
        0,
        1,
      ),
    ).toEqual({ due: false, key: '2026-11-01' });
  });

  it('becomes due at the first 1:00 local and keeps that week key through the repeated hour', () => {
    // 08:00Z is 01:00 PDT; 09:00Z is 01:00 PST after the clocks fall back.
    // A new week key on the second 1am would re-send the weekly alert.
    expect(
      weeklySchedule(
        new Date('2026-11-01T08:00:00.000Z'),
        'America/Los_Angeles',
        0,
        1,
      ),
    ).toEqual({ due: true, key: '2026-11-01' });
    expect(
      weeklySchedule(
        new Date('2026-11-01T09:00:00.000Z'),
        'America/Los_Angeles',
        0,
        1,
      ),
    ).toEqual({ due: true, key: '2026-11-01' });
    expect(
      weeklySchedule(
        new Date('2026-11-01T10:00:00.000Z'),
        'America/Los_Angeles',
        0,
        1,
      ),
    ).toEqual({ due: true, key: '2026-11-01' });
  });
});
