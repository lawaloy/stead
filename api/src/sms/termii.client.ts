import { Injectable } from '@nestjs/common';
import type * as https from 'https';
import { postToSmsProvider } from './provider-request';

type TermiiPayload = {
  to: string;
  from: string;
  sms: string;
  channel?: string;
};

@Injectable()
export class TermiiClient {
  async sendMessage(payload: TermiiPayload) {
    const apiKey = process.env.TERMII_API_KEY;
    if (!apiKey) throw new Error('TERMII_API_KEY is not set');

    const body = JSON.stringify({
      to: payload.to,
      from: payload.from,
      sms: payload.sms,
      type: 'plain',
      channel: payload.channel || 'generic',
      api_key: apiKey,
    });

    const options: https.RequestOptions = {
      method: 'POST',
      hostname: 'api.ng.termii.com',
      path: '/api/sms/send',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
      },
    };

    return postToSmsProvider('Termii', options, body);
  }
}
