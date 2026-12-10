import { describe, expect, it } from 'vitest';
import { minutesHtml } from './minutesHtml';
import { newRequestId } from '../../services/api/assembly.api';

const minutes = {
  version: 2,
  contentHash: 'abcdef0123456789abcdef',
  content: {
    header: {
      typeTitle: 'مجمع عمومی عادی سالانه', callTitle: 'نوبت اول', title: 'مجمع <سالانه>', fiscalYear: 1403,
      company: { name: 'شرکت خدماتی', registrationNumber: '123', nationalId: null },
      scheduledAt: '2026-01-01T08:00:00.000Z', address: 'سالن', invitationReference: 'هیئت‌مدیره', newspaperName: null, adPublishedAt: null, firstCall: null,
    },
    sessions: [{
      sequence: 1, holding: 'FIRST', totalVotingShares: '130', presentShares: '100', quorumMet: true, quorumNote: null,
      board: [{ roleTitle: 'رئیس جلسه', name: 'الف' }], controller: null,
      attendance: [{ memberCode: 'M1', memberName: 'عضو <b>', type: 'اصیل', actorName: 'عضو', shares: '60', baseVotes: '60' }],
    }],
    agenda: [
      { sequence: 1, title: 'صورت‌های مالی', topicTitle: 'تصویب', status: 'DECIDED', result: 'REJECTED', outcomeReason: null, resolutionText: null,
        summary: { kind: 'RESOLUTION', presentVotes: '100', requiredForVotes: '51', forVotes: '40', againstVotes: '60', abstainVotes: '0', forPercentOfPresent: '40', againstPercentOfPresent: '60', abstainPercentOfPresent: '0' } },
      { sequence: 2, title: 'انتخاب بازرس', topicTitle: 'انتخابات', status: 'DECIDED', result: 'ELECTED', summary: { kind: 'ELECTION', candidates: [{ name: 'ب', votes: '60', elected: true }] } },
    ],
  },
};

describe('minutesHtml', () => {
  it('renders the record with weighted results and escapes every user value', () => {
    const html = minutesHtml(minutes);
    expect(html).toContain('مجمع &lt;سالانه&gt;');
    expect(html).toContain('عضو &lt;b&gt;');
    expect(html).not.toContain('<b>');
    expect(html).toContain('تصویب نشد');
    expect(html).toContain('موافق: ۴۰ (۴۰٪)');
    expect(html).toContain('ب: ۶۰ رأی — منتخب');
    expect(html).toContain('نسخه ۲');
    expect(html).toContain('abcdef0123456789');
  });
});

describe('newRequestId', () => {
  it('is unique and fits the server pattern', () => {
    const a = newRequestId();
    const b = newRequestId();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
  });
});
