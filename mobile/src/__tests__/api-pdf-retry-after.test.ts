import { createAxiosMock } from './axios-mock';
import { apiClient, extractStatementPdf, parseRetryAfterMs } from '../lib/api';

jest.mock('../lib/base-url', () => ({
  resolveApiBaseUrl: () => 'http://localhost:3000',
}));

const route = '/transactions/import/pdf';
const busy = {
  message: 'Statement processing is busy. Please try again shortly.',
};

describe('PDF extraction honours Retry-After', () => {
  const mock = createAxiosMock(apiClient);

  afterEach(() => {
    mock.reset();
    jest.useRealTimers();
  });

  it('waits the Retry-After delay and retries a busy extraction', async () => {
    jest.useFakeTimers();
    mock
      .onPost(route)
      .replyOnce(503, busy, { 'retry-after': '2' })
      .onPost(route)
      .replyOnce(201, { csv: 'Date,Description,Debit,Credit' });

    const pending = extractStatementPdf(new FormData());
    await jest.advanceTimersByTimeAsync(1_999);
    expect(mock.history.post).toHaveLength(1);
    await jest.advanceTimersByTimeAsync(1);
    await expect(pending).resolves.toEqual({
      csv: 'Date,Description,Debit,Credit',
    });
    expect(mock.history.post).toHaveLength(2);
  });

  it('caps a long Retry-After at ten seconds', async () => {
    jest.useFakeTimers();
    mock
      .onPost(route)
      .replyOnce(503, busy, { 'retry-after': '120' })
      .onPost(route)
      .replyOnce(201, { csv: 'Date' });

    const pending = extractStatementPdf(new FormData());
    await jest.advanceTimersByTimeAsync(10_000);
    await expect(pending).resolves.toEqual({ csv: 'Date' });
  });

  it('gives up after three busy answers with the server message', async () => {
    mock.onPost(route).reply(503, busy, { 'retry-after': '0' });
    await expect(extractStatementPdf(new FormData())).rejects.toMatchObject({
      name: 'ApiError',
      status: 503,
      retryAfterMs: 0,
      message: busy.message,
    });
    expect(mock.history.post).toHaveLength(3);
  });

  it('does not retry a 503 without Retry-After or any other failure', async () => {
    mock.onPost(route).replyOnce(503, { message: 'down' });
    await expect(extractStatementPdf(new FormData())).rejects.toMatchObject({
      status: 503,
      retryAfterMs: undefined,
    });
    mock.onPost(route).replyOnce(
      400,
      { message: 'Choose a valid PDF statement.' },
      {
        'retry-after': '1',
      },
    );
    await expect(extractStatementPdf(new FormData())).rejects.toMatchObject({
      status: 400,
      retryAfterMs: undefined,
    });
    expect(mock.history.post).toHaveLength(2);
  });
});

describe('parseRetryAfterMs', () => {
  const now = Date.parse('2026-12-07T12:00:00Z');

  it.each([
    ['3', 3_000],
    ['0', 0],
    ['Mon, 07 Dec 2026 12:00:05 GMT', 5_000],
    ['Mon, 07 Dec 2026 11:59:00 GMT', 0],
  ])('reads %s', (value, expected) => {
    expect(parseRetryAfterMs(value, now)).toBe(expected);
  });

  it.each([undefined, '', '  ', '-1', 'soon', 5])('ignores %p', (value) => {
    expect(parseRetryAfterMs(value, now)).toBeUndefined();
  });
});
