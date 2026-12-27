import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createTransport } from '../../src/nodemailer.js';

const message = { from: 'shop@example.com', to: 'Anna <anna@example.net>', subject: 'Your order', text: 'Hello' };

describe('redirectAllTo', () => {
    it('delivers a message to the one address only', async () => {
        const transport = createTransport({ streamTransport: true, buffer: true, redirectAllTo: 'qa@example.com' } as any);
        const info: any = await transport.sendMail(message);
        assert.deepEqual(info.envelope, { from: 'shop@example.com', to: ['qa@example.com'] });
        const text = info.message.toString();
        assert.match(text, /^X-Original-Recipients: anna@example\.net\r$/m);
        assert.match(text, /^To: Anna <anna@example\.net>\r$/m);
    });

    it('changes nothing without the option', async () => {
        const transport = createTransport({ streamTransport: true, buffer: true });
        const info: any = await transport.sendMail(message);
        assert.deepEqual(info.envelope, { from: 'shop@example.com', to: ['anna@example.net'] });
        assert.doesNotMatch(info.message.toString(), /X-Original-Recipients/i);
    });
});
