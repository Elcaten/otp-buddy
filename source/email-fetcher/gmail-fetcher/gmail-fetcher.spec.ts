import {describe, test, expect, vi, beforeEach} from 'vitest';

import {GmailEmailFetcher} from './gmail-fetcher';
import {stringToBase64URL} from '../../utils/base64url';
const BASE_URL = 'https://gmail.googleapis.com';

describe('GmailEmailFetcher', () => {
  const fetcher = new GmailEmailFetcher('test-access-token');

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('buildUrl (via fetch calls)', () => {
    test('users.messages.list builds URL with query params', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        json: vi.fn().mockResolvedValue({messages: []}),
      });
      vi.stubGlobal('fetch', mockFetch);

      await fetcher.fetchRecentEmails();

      const firstCall = mockFetch.mock.calls[0];
      const url = firstCall[0];
      expect(url).toContain(`${BASE_URL}/gmail/v1/users/me/messages`);
      expect(url).toContain('maxResults=5');
    });

    test('users.messages.get builds URL with message id', async () => {
      const mockFetch = vi
        .fn()
        .mockResolvedValueOnce({
          json: vi.fn().mockResolvedValue({
            messages: [{id: 'msg-abc-123'}],
          }),
        })
        .mockResolvedValueOnce({
          json: vi.fn().mockResolvedValue({
            id: 'msg-abc-123',
            raw: stringToBase64URL('raw email content'),
          }),
        });
      vi.stubGlobal('fetch', mockFetch);

      await fetcher.fetchRecentEmails();

      const secondCall = mockFetch.mock.calls[1];
      const url = secondCall[0];
      expect(url).toContain('/gmail/v1/users/me/messages/msg-abc-123');
      expect(new URL(url).searchParams.get('format')).toBe('raw');
    });

    test('includes Authorization bearer token header', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        json: vi.fn().mockResolvedValue({messages: []}),
      });
      vi.stubGlobal('fetch', mockFetch);

      await fetcher.fetchRecentEmails();

      const firstCall = mockFetch.mock.calls[0];
      expect(firstCall[1]).toMatchObject({
        headers: {Authorization: 'Bearer test-access-token'},
      });
    });
  });

  describe('fetchRecentEmails', () => {
    test('returns normalized Email[] from API response', async () => {
      const rawContent = stringToBase64URL('From: Example <noreply@example.com>\r\nSubject: Your OTP Code\r\nContent-Type: text/html\r\n\r\n<p>123456</p>');

      const mockFetch = vi
        .fn()
        .mockResolvedValueOnce({
          json: vi.fn().mockResolvedValue({messages: [{id: 'msg-1'}]}),
        })
        .mockResolvedValueOnce({
          json: vi.fn().mockResolvedValue({id: 'msg-1', raw: rawContent}),
        });
      vi.stubGlobal('fetch', mockFetch);

      const emails = await fetcher.fetchRecentEmails();

      expect(emails).toHaveLength(1);
      expect(emails[0]).toMatchObject({
        id: 'msg-1',
        subject: 'Your OTP Code',
        from: [{email: 'noreply@example.com', name: 'Example'}],
        content: '<p>123456</p>\n',
      });
    });

    test('maps members of a sender group', async () => {
      const rawContent = stringToBase64URL('From: Team: Alice <alice@example.com>, Bob <bob@example.com>;\r\n\r\nBody');
      vi.stubGlobal('fetch', vi.fn()
        .mockResolvedValueOnce({json: vi.fn().mockResolvedValue({messages: [{id: 'group'}]})})
        .mockResolvedValueOnce({json: vi.fn().mockResolvedValue({id: 'group', raw: rawContent})}));

      const emails = await fetcher.fetchRecentEmails();
      expect(emails[0]?.from).toEqual([
        {name: 'Alice', email: 'alice@example.com'},
        {name: 'Bob', email: 'bob@example.com'},
      ]);
    });

    test('returns empty array when message list has no messages key', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        json: vi.fn().mockResolvedValue({}),
      });
      vi.stubGlobal('fetch', mockFetch);

      const emails = await fetcher.fetchRecentEmails();
      expect(emails).toEqual([]);
    });

    test('returns empty array and logs error when fetch throws', async () => {
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network error')));

      const emails = await fetcher.fetchRecentEmails();

      expect(emails).toEqual([]);
      expect(consoleSpy).toHaveBeenCalledWith('Failed to fetch Gmail messages:', expect.any(Error));
    });

    test('handles message with no from field', async () => {
      const rawContent = stringToBase64URL('Subject: No From\r\nContent-Type: text/html\r\n\r\n<p>body</p>');

      const mockFetch = vi
        .fn()
        .mockResolvedValueOnce({
          json: vi.fn().mockResolvedValue({messages: [{id: 'msg-2'}]}),
        })
        .mockResolvedValueOnce({
          json: vi.fn().mockResolvedValue({id: 'msg-2', raw: rawContent}),
        });
      vi.stubGlobal('fetch', mockFetch);

      const emails = await fetcher.fetchRecentEmails();
      expect(emails[0]?.from).toBeUndefined();
    });
  });
});
