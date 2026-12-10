import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button, Chip, Spinner } from '@heroui/react';
import { ThumbsDown, ThumbsUp, Vote } from 'lucide-react';
import { newRequestId } from '../../../services/api/assembly.api';
import { assemblyKeys, useAssemblyAction, useAssemblyApi } from '../AssemblyContext';
import { ATTENDANCE_TYPE, faDateTime, faDigits, faInteger } from '../assemblyLabels';
import { Field, Notice, Section } from './ui';

/**
 * The seat holder's ballot. One final vote per seat; the same request id is reused until the
 * server confirms, so a retry after a network failure can never count twice. The vote can be
 * changed until the round closes; nobody sees interim results.
 */
const SeatBallot = ({ assemblyId, round, mine, seat }) => {
  const { api } = useAssemblyApi();
  const { run, pending } = useAssemblyAction();
  const [requestId, setRequestId] = useState(newRequestId);
  const [reason, setReason] = useState('');
  const [picks, setPicks] = useState(/** @type {string[]} */ (mine.candidateIds || []));
  const ballot = round.ballot;
  const election = ballot.mode === 'ELECTION';
  const disabled = pending || round.status !== 'OPEN';

  const submit = (body) => run(
    () => api.vote(assemblyId, round.id, { attendanceId: mine.attendanceId, requestId, reason: reason.trim() || undefined, ...body }),
    'رأی شما ثبت شد',
    () => setRequestId(newRequestId()),
  );

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-default-200 p-3 dark:border-white/10">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span>کرسی: {seat?.member?.memberCode} — {seat?.member?.name} ({ATTENDANCE_TYPE[seat?.type] || ''}، {faInteger(seat?.votes)} رأی)</span>
        <Chip size="sm" variant="soft" color={mine.voted ? 'success' : 'warning'}>
          {mine.voted ? `ثبت شد${mine.revision > 1 ? ` (تغییر ${faDigits(mine.revision - 1)})` : ''}: ${mine.choice === 'FOR' ? 'موافق' : mine.choice === 'AGAINST' ? 'مخالف' : `${faDigits(mine.candidateIds.length)} نامزد`}` : 'رأی ثبت نشده (ممتنع)'}
        </Chip>
      </div>
      {election ? (
        <div className="flex flex-col gap-2">
          <span className="text-xs text-foreground-500">
            حداکثر {faDigits(ballot.seatsToFill)} نامزد. {ballot.cumulative ? 'تجمعی: آرای شما × تعداد کرسی بین نامزدهای انتخابی به‌تساوی تقسیم می‌شود (همه برای یک نفر مجاز است).' : 'هر نامزد انتخابی، آرای پایه شما را می‌گیرد.'}
          </span>
          {ballot.candidates.map((candidate) => (
            <label key={candidate.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="h-4 w-4" checked={picks.includes(candidate.id)} disabled={disabled}
                onChange={(event) => setPicks((previous) => (event.target.checked ? [...previous, candidate.id] : previous.filter((value) => value !== candidate.id)))} />
              {candidate.name}
            </label>
          ))}
          <div className="flex justify-end">
            <Button variant="primary" isDisabled={disabled || picks.length === 0 || picks.length > ballot.seatsToFill} onPress={() => submit({ candidateIds: picks })}>
              {pending ? <Spinner size="sm" /> : 'ثبت رأی'}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <Field id={`vote-reason-${round.id}-${mine.attendanceId}`} label="دلیل (اختیاری)" value={reason} onChange={setReason} />
          <div className="grid grid-cols-2 gap-2">
            <Button variant={mine.choice === 'FOR' ? 'primary' : 'secondary'} isDisabled={disabled} onPress={() => submit({ choice: 'FOR' })}><ThumbsUp className="h-4 w-4" /> موافق</Button>
            <Button variant={mine.choice === 'AGAINST' ? 'danger' : 'secondary'} isDisabled={disabled} onPress={() => submit({ choice: 'AGAINST' })}><ThumbsDown className="h-4 w-4" /> مخالف</Button>
          </div>
          <span className="text-[11px] text-foreground-500">عدم ثبت رأی، ممتنع محسوب می‌شود و در مخرج آرای حاضر می‌ماند.</span>
        </div>
      )}
    </div>
  );
};

export const BallotPanel = ({ assemblyId, portal }) => {
  const { api } = useAssemblyApi();
  const { data } = useQuery({
    queryKey: assemblyKeys.ballots(assemblyId, portal),
    queryFn: () => api.ballots(assemblyId).then((res) => res.data),
    refetchInterval: 4000,
  });
  const rounds = (data?.rounds || []).filter((round) => round.mine.length > 0);
  if (!rounds.length) return null;
  return (
    <Section title="برگه رأی من" icon={<Vote className="h-5 w-5 text-[var(--color-brand)]" />}>
      {data.sessionStatus === 'SUSPENDED' && <Notice tone="danger">جلسه معلق است؛ رأی‌های ثبت‌شده محفوظ است و ثبت رأی جدید تا ادامه مجاز جلسه ممکن نیست.</Notice>}
      {rounds.map((round) => (
        <div key={round.id} className="flex flex-col gap-3">
          <div>
            <p className="font-semibold">{round.ballot.title}</p>
            <p className="text-xs text-foreground-500">مهلت: {faDateTime(round.deadlineAt)} — شناسه متن: {String(round.fixedTextHash).slice(0, 12)}</p>
          </div>
          <Notice>{round.fixedText}</Notice>
          {round.mine.map((mine) => (
            <SeatBallot key={mine.attendanceId} assemblyId={assemblyId} round={round} mine={mine} seat={data.seats.find((seat) => seat.attendanceId === mine.attendanceId)} />
          ))}
        </div>
      ))}
    </Section>
  );
};

export default BallotPanel;
