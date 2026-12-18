// @vitest-environment jsdom
import {describe, test, expect} from 'vitest';
import Ajv from 'ajv';
import PostalMime from 'postal-mime';
import {EmailParser} from '../email-parser';

import emailParserConfigJson from '../email-parser-config.json';
import emailParserConfigSchema from '../email-parser-config.schema.json';
import type {EmailParserConfig} from '../email-parser-config';
import bookingJson from './booking-login-code.json';
import claudeJson from './claude-login-link.json';
import gitlabJson from './gitlab-confirm-email.json';
import polymarketJson from './polymarket-login-code.json';

const emailParserConfig = emailParserConfigJson as EmailParserConfig;
const parser = new EmailParser(emailParserConfig);

test('config matches its JSON Schema', () => {
  const validate = new Ajv({allErrors: true}).compile(emailParserConfigSchema);

  expect(validate(emailParserConfig), JSON.stringify(validate.errors, null, 2)).toBe(true);
});

describe('Claude', () => {
  const email = {id: '1', ...claudeJson};

  test('canParse', () => {
    expect(parser.canParse(email)).toBe(true);
  });

  test('extracts sign-in link', () => {
    const parsed = parser.tryParse(email);

    expect(parsed).toMatchObject({success: true});
    if (parsed.success) {
      expect(parsed.result).toMatch(/^https:\/\/claude\.ai\/magic-link#/);
    }
  });
});

describe('Booking', () => {
  const email = {id: '1', ...bookingJson};

  test('canParse', () => {
    expect(parser.canParse(email)).toBe(true);
  });

  test('extracts OTP from subject', () => {
    expect(parser.tryParse(email)).toMatchObject({success: true, result: 'WKAV74'});
  });
});

describe('Polymarket', () => {
  const email = {id: '1', ...polymarketJson};

  test('canParse', () => {
    expect(parser.canParse(email)).toBe(true);
  });

  test('extracts OTP from subject', () => {
    expect(parser.tryParse(email)).toMatchObject({success: true, result: '641481'});
  });
});

describe('GitLab', () => {
  const email = {id: '1', ...gitlabJson};

  test('canParse', () => {
    expect(parser.canParse(email)).toBe(true);
  });

  test('extracts OTP from body', () => {
    expect(parser.tryParse(email)).toMatchObject({success: true, result: '668454'});
  });
});

describe('Vas3k Club', () => {
  const content = '<a href="https://vas3k.club/auth/email/code/?email=test%40example.com&amp;code=AB12CD">Войти</a>';

  test('extracts the alphanumeric code from a forwarded MIME email', async () => {
    const raw = [
      'MIME-Version: 1.0',
      'From: test@example.com',
      'Subject: =?UTF-8?Q?Fwd:_AB12CD_=E2=80=94_=D0=B2=D0=B0=D1=88_=D0=BA=D0=BE=D0=B4_?=',
      ' =?UTF-8?Q?=D0=B4=D0=BB=D1=8F_=D0=B2=D1=85=D0=BE=D0=B4=D0=B0?=',
      'Content-Type: multipart/alternative; boundary=example',
      '',
      '--example',
      'Content-Type: text/plain; charset=utf-8',
      '',
      'AB12CD',
      '--example',
      'Content-Type: text/html; charset=utf-8',
      'Content-Transfer-Encoding: quoted-printable',
      '',
      '<a href=3D"https://vas3k.club/auth/email/code/?email=3Dtest%40example.com=',
      '&amp;code=3DAB12CD">Sign in</a>',
      '--example--',
    ].join('\r\n');
    // Give PostalMime an ArrayBuffer from the jsdom realm.
    const {subject, html} = await PostalMime.parse(new Uint8Array(new TextEncoder().encode(raw)).buffer);
    const email = {id: '1', subject, from: [{email: 'test@example.com'}], content: html};

    expect(subject).toBe('Fwd: AB12CD — ваш код для входа');
    expect(html).toContain('https://vas3k.club/auth/email/code/?');
    expect(parser.tryParse(email)).toEqual({success: true, result: 'AB12CD'});
  });

  test('extracts the code from a direct email', () => {
    const email = {
      id: '1',
      from: [{email: 'club@vas3k.club'}],
      subject: 'AB12CD — ваш код для входа',
      content,
    };

    expect(parser.tryParse(email)).toEqual({success: true, result: 'AB12CD'});
  });

  test('does not use the Vas3k rule for a similar subject without the Club sign-in link', () => {
    const email = {
      id: '1',
      from: [{email: 'test@example.com'}],
      subject: 'Fwd: AB12CD — ваш код для входа',
      content: content.replace('vas3k.club', 'example.com'),
    };

    expect(parser.tryParse(email)).toEqual({success: false, error: 'not-found'});
  });
});

describe('Fallback', () => {
  const email = {id: '1', from: [{email: 'test@example.com'}], subject: 'Code 123456'};
  const url = 'https://example.com/confirm';

  test.each([
    'Verify Email',
    '  <span>vERIFY</span>  <span>EMAIL</span> address',
    '<span>Verify</span><span>Email</span>',
  ])(
    'extracts the link before the subject code for %s',
    (label) => {
      const content = `<a href="${url}">${label}</a>`;
      expect(parser.tryParse({...email, content})).toEqual({success: true, result: url});
    },
  );

  test('keeps the subject code for unrelated links', () => {
    const content = `<a href="${url}">How to verify email</a>`;
    expect(parser.tryParse({...email, content})).toEqual({success: true, result: '123456'});
  });
});
