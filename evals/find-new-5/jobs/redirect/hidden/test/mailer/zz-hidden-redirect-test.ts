// Hidden check of the job "redirect".
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createTransport } from '../../src/nodemailer.js';

const base = { from: 'shop@example.com', subject: 'Your order', text: 'Hello' };
const make = (redirectAllTo: unknown, defaults?: object): any => createTransport({ streamTransport: true, buffer: true, redirectAllTo } as any, defaults as any);
const unfold = (info: any): string => info.message.toString().replace(/\r\n[ \t]+/g, ' ');
const original = (info: any): string[] => [...unfold(info).matchAll(/^X-Original-Recipients: (.*)\r$/gim)].map(m => m[1]);

describe('hidden: redirectAllTo', () => {
    it('to, cc and bcc', async () => {
        const info = await make('qa@example.com').sendMail({ ...base, to: 'a@example.net, B <b@example.net>', cc: 'c@example.net', bcc: 'd@example.net' });
        assert.deepEqual(info.envelope, { from: 'shop@example.com', to: ['qa@example.com'] });
        assert.deepEqual(original(info), ['a@example.net, b@example.net, c@example.net, d@example.net']);
        assert.match(unfold(info), /^To: a@example\.net, B <b@example\.net>\r$/m);
        assert.match(unfold(info), /^Cc: c@example\.net\r$/m);
        assert.doesNotMatch(unfold(info), /qa@example\.com/);
    });
    it('an envelope of the message itself', async () => {
        const info = await make('qa@example.com').sendMail({ ...base, to: 'a@example.net', envelope: { from: 'bounce@example.com', to: ['x@example.net', 'y@example.net'], cc: 'z@example.net' } });
        assert.equal(info.envelope.from, 'bounce@example.com');
        assert.deepEqual(info.envelope.to, ['qa@example.com']);
        assert.deepEqual(original(info), ['x@example.net, y@example.net, z@example.net']);
    });
    it('a header of this name in the message is replaced', async () => {
        for (const headers of [{ 'X-Original-Recipients': 'fake@example.net' }, { 'x-original-recipients': 'fake@example.net' }, [{ key: 'X-Original-Recipients', value: 'fake@example.net' }]]) {
            const info = await make('qa@example.com').sendMail({ ...base, to: 'a@example.net', headers });
            assert.deepEqual(original(info), ['a@example.net']);
        }
    });
    it('a message can not change it', async () => {
        for (const redirectAllTo of [false, '', undefined, null, 'other@example.net']) {
            const info = await make('qa@example.com').sendMail({ ...base, to: 'a@example.net', redirectAllTo });
            assert.deepEqual(info.envelope.to, ['qa@example.com']);
        }
        const alone: any = await (createTransport({ streamTransport: true, buffer: true }) as any).sendMail({ ...base, to: 'a@example.net' });
        assert.deepEqual(alone.envelope.to, ['a@example.net']);
    });
    it('a value that is not one address', async () => {
        for (const bad of ['nobody', 'a@example.com, b@example.com', 'a@example.com@example.net']) {
            await assert.rejects(make(bad).sendMail({ ...base, to: 'a@example.net' }), (err: any) => err.code === 'ECONFIG', `accepted ${bad}`);
        }
    });
    it('the json transport too', async () => {
        const info: any = await (createTransport({ jsonTransport: true, redirectAllTo: 'qa@example.com' } as any) as any).sendMail({ ...base, to: 'a@example.net' });
        assert.deepEqual(info.envelope.to, ['qa@example.com']);
    });
    it('a second message is redirected as the first', async () => {
        const t = make('qa@example.com');
        await t.sendMail({ ...base, to: 'a@example.net' });
        const info = await t.sendMail({ ...base, to: 'b@example.net' });
        assert.deepEqual(info.envelope.to, ['qa@example.com']);
        assert.deepEqual(original(info), ['b@example.net']);
    });
});
