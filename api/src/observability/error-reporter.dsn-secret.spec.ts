import { ErrorReporter } from './error-reporter';

describe('ErrorReporter DSN secret isolation', () => {
  it('does not put the DSN secret in the auth header or event payload', async () => {
    const dsn = 'https://publickey:secretkey@o1.ingest.example.invalid/42';
    const send = jest.fn().mockResolvedValue({ ok: true });
    const reporter = new ErrorReporter({ SENTRY_DSN: dsn }, send);

    await reporter.capture(new Error('x'), { operation: 'http.request' });

    expect(send).toHaveBeenCalledTimes(1);
    const [url, init] = send.mock.calls[0] as [
      string,
      { headers: Record<string, string>; body: string },
    ];
    expect(url).toBe('https://o1.ingest.example.invalid/api/42/envelope/');
    expect(url).not.toContain('secretkey');
    expect(init.headers['X-Sentry-Auth']).toBe(
      'Sentry sentry_version=7, sentry_client=stead-api/1.0, sentry_key=publickey',
    );
    expect(init.headers['X-Sentry-Auth']).not.toContain('secretkey');

    const [headerLine, , eventLine] = init.body.split('\n');
    // Sentry envelope headers include the original DSN by protocol.
    expect(JSON.parse(headerLine) as { dsn: string }).toMatchObject({ dsn });
    expect(eventLine).not.toContain('secretkey');
    expect(JSON.parse(eventLine)).toMatchObject({
      exception: { values: [{ type: 'Error', value: 'Unhandled API error' }] },
    });
  });
});
