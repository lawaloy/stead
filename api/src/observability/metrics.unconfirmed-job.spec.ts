import type { Meter } from '@opentelemetry/api';
import { ObservabilityMetrics } from './metrics';

describe('ObservabilityMetrics unconfirmed job outcomes', () => {
  let counters: Map<string, jest.Mock>;
  let histograms: Map<string, jest.Mock>;
  let meter: Meter;

  beforeEach(() => {
    counters = new Map();
    histograms = new Map();
    meter = {
      createCounter: jest.fn((name: string) => {
        const add = jest.fn();
        counters.set(name, add);
        return { add };
      }),
      createHistogram: jest.fn((name: string) => {
        const record = jest.fn();
        histograms.set(name, record);
        return { record };
      }),
    } as unknown as Meter;
  });

  it('records an accepted-but-unconfirmed send as a job outcome, not an error', () => {
    const metrics = new ObservabilityMetrics(meter);

    metrics.recordNotificationJob({
      type: 'otp.requested',
      provider: 'twilio',
      outcome: 'unconfirmed',
      durationMs: 150,
    });

    expect(counters.get('stead.notification.job.count')).toHaveBeenCalledWith(
      1,
      {
        'notification.type': 'otp.requested',
        'sms.provider': 'twilio',
        'stead.outcome': 'unconfirmed',
      },
    );
    expect(
      histograms.get('stead.notification.job.duration'),
    ).toHaveBeenCalledWith(0.15, {
      'notification.type': 'otp.requested',
      'sms.provider': 'twilio',
      'stead.outcome': 'unconfirmed',
    });
    expect(
      counters.get('stead.sms.provider.unconfirmed.count'),
    ).not.toHaveBeenCalled();
  });
});
