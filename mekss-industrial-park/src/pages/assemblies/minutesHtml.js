import { escapeHtml } from '../../utils/printHtml';
import { AGENDA_RESULT, AGENDA_STATUS, faDateTime, faDigits } from './assemblyLabels';

const resultLines = (summary) => {
  if (!summary) return [];
  if (summary.kind === 'RESOLUTION') {
    return [
      `آرای حاضر: ${faDigits(summary.presentVotes)} | حد لازم برای تصویب: ${faDigits(summary.requiredForVotes)}`,
      `موافق: ${faDigits(summary.forVotes)} (${faDigits(summary.forPercentOfPresent)}٪) | مخالف: ${faDigits(summary.againstVotes)} (${faDigits(summary.againstPercentOfPresent)}٪) | ممتنع/بدون رأی: ${faDigits(summary.abstainVotes)} (${faDigits(summary.abstainPercentOfPresent)}٪)`,
    ];
  }
  return (summary.candidates || []).map((candidate) => `${candidate.name}: ${faDigits(candidate.votes)} رأی${candidate.elected ? ' — منتخب' : ''}`);
};

/** The same record the Word file is built from, as printable RTL HTML (save as PDF from the dialog). */
export const minutesHtml = (minutes) => {
  const { header: h, sessions, agenda } = minutes.content;
  const p = (text, tag = 'p') => `<${tag}>${escapeHtml(text)}</${tag}>`;
  const parts = [
    p(`صورتجلسه ${h.typeTitle} (${h.callTitle})`, 'h1'),
    p(h.company.name, 'h2'),
    p([h.company.registrationNumber && `شماره ثبت: ${faDigits(h.company.registrationNumber)}`, h.company.nationalId && `شناسه ملی: ${faDigits(h.company.nationalId)}`].filter(Boolean).join(' | ')),
    p(`عنوان: ${h.title}${h.fiscalYear ? ` — سال مالی ${faDigits(h.fiscalYear)}` : ''}`),
    p(`زمان و مکان: ${faDateTime(h.scheduledAt)} — ${h.address}`),
    p(`مرجع دعوت: ${h.invitationReference}${h.newspaperName ? ` — آگهی در روزنامه ${h.newspaperName} مورخ ${faDateTime(h.adPublishedAt)}` : ''}`),
  ];
  if (h.firstCall) parts.push(p(`این جلسه نوبت دوم «${h.firstCall.title}» مورخ ${faDateTime(h.firstCall.scheduledAt)} است که به حد نصاب نرسید.${h.firstCall.noQuorumReport ? ` گزارش: ${h.firstCall.noQuorumReport}` : ''}`));
  for (const session of sessions) {
    parts.push(p(`جلسه ${faDigits(session.sequence)}${session.holding === 'AFTER_RECESS' ? ' (پس از تنفس)' : ''}`, 'h3'));
    if (session.totalVotingShares) parts.push(p(`کل سهام دارای حق رأی: ${faDigits(session.totalVotingShares)} | سهام حاضر: ${faDigits(session.presentShares ?? '0')} | حد نصاب: ${session.quorumMet ? 'حاصل شد' : 'حاصل نشد'}`));
    if (session.quorumNote) parts.push(p(`مبنای حد نصاب: ${session.quorumNote}`));
    if (session.board.length) parts.push(p(`هیئت‌رئیسه: ${session.board.map((member) => `${member.roleTitle}: ${member.name}`).join(' — ')}`));
    if (session.controller) parts.push(p(`کنترل‌کننده سامانه: ${session.controller.name} (${session.controller.roleTitle})`));
    if (session.attendance.length) {
      const rows = session.attendance.map((seat) => `<tr>${[faDigits(seat.memberCode), seat.memberName, seat.type, seat.actorName, faDigits(seat.shares), faDigits(seat.baseVotes)].map((value) => `<td>${escapeHtml(value)}</td>`).join('')}</tr>`).join('');
      parts.push(`<table><thead><tr><th>کد عضو</th><th>عضو</th><th>نوع حضور</th><th>نام حاضر</th><th>سهام دارای حق رأی</th><th>آرای پایه</th></tr></thead><tbody>${rows}</tbody></table>`);
    }
  }
  parts.push(p('دستور جلسه و تصمیمات', 'h3'));
  for (const item of agenda) {
    parts.push(`<p><strong>${escapeHtml(`${faDigits(item.sequence)}. ${item.title} (${item.topicTitle})`)}</strong></p>`);
    const outcome = item.result ? AGENDA_RESULT[item.result]?.label : AGENDA_STATUS[item.status]?.label;
    if (outcome) parts.push(p(`نتیجه: ${outcome}${item.outcomeReason ? ` — دلیل: ${item.outcomeReason}` : ''}`));
    resultLines(item.summary).forEach((line) => parts.push(p(line)));
    if (item.resolutionText) parts.push(p(`متن مصوبه: ${item.resolutionText}`));
  }
  parts.push('<table class="sign"><tr><th>رئیس جلسه</th><th>ناظر اول</th><th>ناظر دوم</th><th>منشی</th></tr><tr><td></td><td></td><td></td><td></td></tr></table>');
  parts.push(`<p class="meta">نسخه ${faDigits(minutes.version)} — شناسه محتوا: ${escapeHtml(String(minutes.contentHash).slice(0, 16))}</p>`);
  return parts.join('\n');
};

export const MINUTES_PRINT_CSS = `
  h1,h2{text-align:center;margin:4px 0} h3{margin:14px 0 6px;border-bottom:1px solid #ccc}
  table{width:100%;border-collapse:collapse;margin:6px 0;font-size:12px} th,td{border:1px solid #999;padding:4px;text-align:center}
  table.sign td{height:70px} p{margin:4px 0;line-height:1.8} .meta{text-align:center;color:#666;font-size:11px;margin-top:16px}
`;
