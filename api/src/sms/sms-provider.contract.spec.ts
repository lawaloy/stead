import * as http from 'http';
import type { AddressInfo } from 'net';
import { TermiiClient } from './termii.client';
import { TwilioClient } from './twilio.client';

/*
 * Contract tests for the live SMS adapters against a local HTTP stub that
 * speaks each provider's documented request and response formats:
 * - Twilio: POST /2010-04-01/Accounts/{AccountSid}/Messages.json, HTTP Basic
 *   auth, form-encoded To/Body/From|MessagingServiceSid; 201 with a Message
 *   resource, errors as { code, message, more_info, status }.
 * - Termii: POST /api/sms/send with a JSON body carrying api_key, to, from,
 *   sms, type, channel; 200 with { code: "ok", message_id, ... }.
 * The adapters' https requests are redirected to the stub, so the real shared
 * transport (headers, body, parsing, deadline) runs over a real socket. No
 * credentials or network access are involved.
 */
let mockStubPort = 0;
jest.mock('https', () => {
  const plain = jest.requireActual<typeof http>('http');
  return {
    request: (
      options: http.RequestOptions,
      callback: (res: http.IncomingMessage) => void,
    ) =>
      plain.request(
        // One connection per request, like separate provider calls; the
        // stub closes stalled sockets between tests.
        { ...options, hostname: '127.0.0.1', port: mockStubPort, agent: false },
        callback,
      ),
  };
});

type Captured = {
  method?: string;
  url?: string;
  headers: http.IncomingHttpHeaders;
  body: string;
};
type Reply = (res: http.ServerResponse, req: Captured) => void;

describe('SMS provider HTTP contracts', () => {
  let server: http.Server;
  let reply: Reply;
  let captured: Captured[];
  const sockets = new Set<import('net').Socket>();
  const originalEnv = { ...process.env };

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      let body = '';
      req.on('data', (chunk: Buffer) => (body += chunk.toString('utf8')));
      req.on('end', () => {
        const request = {
          method: req.method,
          url: req.url,
          headers: req.headers,
          body,
        };
        captured.push(request);
        reply(res, request);
      });
    });
    server.on('connection', (socket) => {
      sockets.add(socket);
      socket.on('close', () => sockets.delete(socket));
    });
    await new Promise<void>((resolve) =>
      server.listen(0, '127.0.0.1', resolve),
    );
    mockStubPort = (server.address() as AddressInfo).port;
  });

  afterAll(async () => {
    for (const socket of sockets) socket.destroy();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  beforeEach(() => {
    captured = [];
    process.env = {
      ...originalEnv,
      TWILIO_ACCOUNT_SID: 'AC00000000000000000000000000000000',
      TWILIO_AUTH_TOKEN: 'stub-auth-token',
      TERMII_API_KEY: 'stub-termii-key',
      SMS_PROVIDER_TIMEOUT_MS: '10000',
    };
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    for (const socket of sockets) socket.destroy();
  });

  const json = (status: number, body: unknown): Reply => {
    return (res) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(body));
    };
  };
  const raw = (status: number, body: string, type = 'text/html'): Reply => {
    return (res) => {
      res.writeHead(status, { 'Content-Type': type });
      res.end(body);
    };
  };

  const sendTwilio = () =>
    new TwilioClient().sendMessage({
      to: '+2348010000001',
      body: 'Your Stead OTP is 123456.',
      messagingServiceSid: 'MG00000000000000000000000000000000',
    });
  const sendTermii = () =>
    new TermiiClient().sendMessage({
      to: '2348010000001',
      from: 'Stead',
      sms: 'Your Stead OTP is 123456.',
      channel: 'dnd',
    });

  describe('Twilio', () => {
    it('sends the documented Messages request and returns the created message', async () => {
      const message = {
        sid: 'SM00000000000000000000000000000000',
        status: 'queued',
        to: '+2348010000001',
        error_code: null,
      };
      reply = json(201, message);

      await expect(sendTwilio()).resolves.toEqual(message);

      expect(captured).toHaveLength(1);
      const [request] = captured;
      expect(request.method).toBe('POST');
      expect(request.url).toBe(
        '/2010-04-01/Accounts/AC00000000000000000000000000000000/Messages.json',
      );
      expect(request.headers.authorization).toBe(
        `Basic ${Buffer.from(
          'AC00000000000000000000000000000000:stub-auth-token',
        ).toString('base64')}`,
      );
      expect(request.headers['content-type']).toBe(
        'application/x-www-form-urlencoded',
      );
      expect(Number(request.headers['content-length'])).toBe(
        Buffer.byteLength(request.body),
      );
      expect(Object.fromEntries(new URLSearchParams(request.body))).toEqual({
        To: '+2348010000001',
        Body: 'Your Stead OTP is 123456.',
        MessagingServiceSid: 'MG00000000000000000000000000000000',
      });
    });

    it('rejects a documented error response and keeps the provider error body', async () => {
      const error = {
        code: 21211,
        message: "The 'To' number +2348010000001 is not a valid phone number.",
        more_info: 'https://www.twilio.com/docs/errors/21211',
        status: 400,
      };
      reply = json(400, error);

      await expect(sendTwilio()).rejects.toMatchObject({
        message: 'Twilio API error 400',
        response: error,
      });
    });

    it('rejects an authentication failure', async () => {
      reply = json(401, {
        code: 20003,
        message: 'Authenticate',
        more_info: 'https://www.twilio.com/docs/errors/20003',
        status: 401,
      });

      await expect(sendTwilio()).rejects.toMatchObject({
        message: 'Twilio API error 401',
        response: { code: 20003 },
      });
    });
  });

  describe('Termii', () => {
    it('sends the documented JSON request and returns the message id', async () => {
      const sent = {
        code: 'ok',
        message_id: '9122821270554876574',
        message: 'Successfully Sent',
        balance: 9,
        user: 'Stead',
      };
      reply = json(200, sent);

      await expect(sendTermii()).resolves.toEqual(sent);

      const [request] = captured;
      expect(request.method).toBe('POST');
      expect(request.url).toBe('/api/sms/send');
      expect(request.headers['content-type']).toBe('application/json');
      expect(request.headers.authorization).toBeUndefined();
      expect(Number(request.headers['content-length'])).toBe(
        Buffer.byteLength(request.body),
      );
      expect(JSON.parse(request.body)).toEqual({
        to: '2348010000001',
        from: 'Stead',
        sms: 'Your Stead OTP is 123456.',
        type: 'plain',
        channel: 'dnd',
        api_key: 'stub-termii-key',
      });
    });

    it('rejects an invalid API key response', async () => {
      reply = json(401, { message: 'Invalid API key' });

      await expect(sendTermii()).rejects.toMatchObject({
        message: 'Termii API error 401',
        response: { message: 'Invalid API key' },
      });
    });

    it('rejects a rejected sender or route', async () => {
      reply = json(400, {
        message: 'ApplicationSenderId not found for applicationId',
      });

      await expect(sendTermii()).rejects.toMatchObject({
        message: 'Termii API error 400',
      });
    });
  });

  describe.each([
    ['Twilio', sendTwilio],
    ['Termii', sendTermii],
  ])('%s transport failures', (provider, send) => {
    it('rejects a gateway error page and keeps the raw body', async () => {
      reply = raw(502, '<html><body>Bad Gateway</body></html>');

      await expect(send()).rejects.toMatchObject({
        message: `${provider} API error 502`,
        response: '<html><body>Bad Gateway</body></html>',
      });
    });

    it('returns a malformed success body unparsed instead of guessing', async () => {
      // A 2xx means the provider accepted the message, so it is not retried
      // (a retry could send a duplicate OTP). The message id is unknown.
      reply = raw(200, '{"sid": "SM-trunc');

      await expect(send()).resolves.toBe('{"sid": "SM-trunc');
    });

    it('rejects when the provider drops the connection mid-response', async () => {
      reply = (res) => {
        res.writeHead(200, {
          'Content-Type': 'application/json',
          'Content-Length': '100',
        });
        res.write('{"sid":');
        res.socket?.destroy();
      };

      await expect(send()).rejects.toThrow();
    });

    it('rejects with SMS_PROVIDER_TIMEOUT when the provider never answers', async () => {
      process.env.SMS_PROVIDER_TIMEOUT_MS = '200';
      reply = () => undefined;
      const started = Date.now();

      await expect(send()).rejects.toMatchObject({
        code: 'SMS_PROVIDER_TIMEOUT',
        message: `${provider} API timed out after 200ms`,
      });
      expect(Date.now() - started).toBeLessThan(5_000);
    });

    it('applies the deadline to a response that starts but stalls', async () => {
      process.env.SMS_PROVIDER_TIMEOUT_MS = '200';
      reply = (res) => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.write('{"partial":');
      };

      await expect(send()).rejects.toMatchObject({
        code: 'SMS_PROVIDER_TIMEOUT',
      });
    });
  });
});
