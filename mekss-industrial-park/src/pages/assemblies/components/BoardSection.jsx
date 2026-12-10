import { useState } from 'react';
import { Button, Chip, Spinner } from '@heroui/react';
import { CheckCircle2, Gavel, OctagonPause, Radio, ShieldCheck, UsersRound } from 'lucide-react';
import JalaliDatePicker from '../../../components/common/JalaliDatePicker';
import { ConfirmDialog } from '../../../components/common/ConfirmDialog';
import { useAssemblyAction, useAssemblyApi } from '../AssemblyContext';
import { useNotification } from '../../../providers/NotificationProvider';
import { BOARD_ROLES, CONNECTION_STATUS, DECISION_TYPES, boardRoleLabel, faDateTime, faDigits } from '../assemblyLabels';
import { CheckField, Field, IssueList, KeyValue, Notice, Section, SelectField, StatusChip } from './ui';

const BoardForm = ({ data }) => {
  const { api } = useAssemblyApi();
  const { showNotification } = useNotification();
  const { run, pending } = useAssemblyAction();
  const [role, setRole] = useState('CHAIR');
  const [attendanceId, setAttendanceId] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const observer = role === 'OBSERVER_1' || role === 'OBSERVER_2';
  const admitted = (data.attendance || []).filter((seat) => seat.status === 'ADMITTED');
  return (
    <div className="grid gap-3 rounded-xl border border-dashed border-default-300 p-3 sm:grid-cols-2 lg:grid-cols-4 dark:border-white/15">
      <SelectField id="bd-role" label="سمت" value={role} onChange={setRole} options={BOARD_ROLES} placeholder="سمت" />
      <SelectField id="bd-seat" label={observer ? 'از بین حاضرین (الزامی)' : 'از بین حاضرین (اختیاری)'} value={attendanceId} onChange={setAttendanceId}
        options={admitted.map((seat) => ({ id: seat.id, label: `${seat.actorName} — ${seat.member?.name || ''}` }))} placeholder="—" />
      {!attendanceId && !observer && (
        <>
          <Field id="bd-name" label="نام" value={name} onChange={setName} />
          <Field id="bd-phone" label="شماره همراه (ورود با پیامک)" value={phone} onChange={setPhone} dir="ltr" inputMode="tel" />
        </>
      )}
      <div className="flex items-end justify-end lg:col-span-4">
        <Button variant="primary" isDisabled={pending || (observer && !attendanceId)} onPress={() => run(
          () => api.setBoardMember(data.assembly.id, role, attendanceId ? { attendanceId } : { name: name.trim(), phone: phone.trim() }),
          `${boardRoleLabel(role)} تعیین شد`,
          (result) => { setAttendanceId(''); setName(''); setPhone(''); if (result?.warning) showNotification(result.warning, 'warning'); },
        )}>ثبت عضو هیئت‌رئیسه</Button>
      </div>
    </div>
  );
};

const emptyDecision = { type: '', reason: '', boardRole: 'SECRETARY', emergencyStopRole: '', connectionRetested: false, resumeAction: 'CONTINUE', extendMinutes: '10', agendaItemId: '', resumeAt: '', deferItemIds: /** @type {string[]} */ ([]), attendanceId: '', accept: true, votingShares: '', baseVotes: '' };

const DecisionForm = ({ data }) => {
  const { api } = useAssemblyApi();
  const { run, pending } = useAssemblyAction();
  const [form, setForm] = useState(emptyDecision);
  const set = (key) => (value) => setForm((previous) => ({ ...previous, [key]: value }));
  const suspended = data.session?.status === 'SUSPENDED';
  const types = Object.entries(DECISION_TYPES).filter(([id]) => (suspended ? id === 'RESUME' : id !== 'RESUME')).map(([id, label]) => ({ id, label }));
  const openItems = data.agenda.filter((item) => ['PENDING', 'UNDER_REVIEW', 'REVIEWED'].includes(item.status));
  const objections = (data.attendance || []).filter((seat) => seat.objectionStatus === 'OPEN');

  const payload = () => {
    const base = { type: form.type, reason: form.reason.trim() };
    switch (form.type) {
      case 'CONTROLLER': return { ...base, boardRole: form.boardRole, emergencyStopRole: form.emergencyStopRole || undefined };
      case 'RESUME': return { ...base, connectionRetested: form.connectionRetested, resumeAction: form.resumeAction, extendMinutes: form.resumeAction === 'CONTINUE' ? Number(form.extendMinutes) || undefined : undefined };
      case 'AGENDA_REMOVE': return { ...base, agendaItemId: form.agendaItemId };
      case 'RECESS': return { ...base, resumeAt: form.resumeAt, deferItemIds: form.deferItemIds };
      case 'OBJECTION': return { ...base, attendanceId: form.attendanceId, accept: form.accept, votingShares: form.accept ? form.votingShares || undefined : undefined, baseVotes: form.accept ? form.baseVotes || undefined : undefined };
      default: return base;
    }
  };

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-dashed border-default-300 p-3 dark:border-white/15">
      <SelectField id="dc-type" label="نوع تصمیم" value={form.type} onChange={set('type')} options={types} />
      {form.type === 'CONTROLLER' && (
        <div className="grid gap-3 sm:grid-cols-2">
          <SelectField id="dc-role" label="کنترل‌کننده (عضو هیئت‌رئیسه)" value={form.boardRole} onChange={set('boardRole')} options={BOARD_ROLES} />
          <SelectField id="dc-stop" label="عضو مجاز به توقف اضطراری (فقط تعلیق)" value={form.emergencyStopRole} onChange={set('emergencyStopRole')} options={BOARD_ROLES} placeholder="—" />
        </div>
      )}
      {form.type === 'RESUME' && (
        <div className="grid gap-3 sm:grid-cols-2">
          <CheckField label="ارتباط با رئیس جلسه دوباره آزمون شد" checked={form.connectionRetested} onChange={set('connectionRetested')} />
          <SelectField id="dc-action" label="تکلیف رأی‌گیری معلق" value={form.resumeAction} onChange={set('resumeAction')} options={[{ id: 'CONTINUE', label: 'ادامه رأی‌گیری با مهلت جدید' }, { id: 'CLOSE_BALLOTS', label: 'ختم رأی‌گیری با آرای ثبت‌شده' }]} />
          {form.resumeAction === 'CONTINUE' && <Field id="dc-extend" label="مهلت جدید (دقیقه)" value={form.extendMinutes} onChange={set('extendMinutes')} dir="ltr" />}
        </div>
      )}
      {form.type === 'AGENDA_REMOVE' && (
        <SelectField id="dc-item" label="دستور" value={form.agendaItemId} onChange={set('agendaItemId')} options={openItems.map((item) => ({ id: item.id, label: `${item.sequence}. ${item.title}` }))} />
      )}
      {form.type === 'RECESS' && (
        <div className="flex flex-col gap-2">
          <JalaliDatePicker id="dc-resume" label="زمان ادامه جلسه" value={form.resumeAt} onChange={set('resumeAt')} includeTime />
          <span className="text-xs">دستورهای منتقل به جلسه پس از تنفس (تکلیف همه دستورهای باز باید روشن باشد):</span>
          {openItems.map((item) => (
            <CheckField key={item.id} label={`${item.sequence}. ${item.title}`} checked={form.deferItemIds.includes(item.id)}
              onChange={(checked) => set('deferItemIds')(checked ? [...form.deferItemIds, item.id] : form.deferItemIds.filter((itemId) => itemId !== item.id))} />
          ))}
        </div>
      )}
      {form.type === 'OBJECTION' && (
        <div className="grid gap-3 sm:grid-cols-2">
          <SelectField id="dc-seat" label="اعتراض" value={form.attendanceId} onChange={set('attendanceId')} options={objections.map((seat) => ({ id: seat.id, label: `${seat.member?.name}: ${seat.objectionText}` }))} />
          <SelectField id="dc-accept" label="نتیجه" value={form.accept ? 'yes' : 'no'} onChange={(value) => set('accept')(value === 'yes')} options={[{ id: 'yes', label: 'پذیرش و اصلاح' }, { id: 'no', label: 'رد اعتراض' }]} />
          {form.accept && <Field id="dc-shares" label="سهام دارای حق رأی اصلاحی" value={form.votingShares} onChange={set('votingShares')} dir="ltr" />}
          {form.accept && <Field id="dc-votes" label="آرای پایه اصلاحی" value={form.baseVotes} onChange={set('baseVotes')} dir="ltr" />}
        </div>
      )}
      <Field id="dc-reason" label="دلیل / شرح تصمیم" value={form.reason} onChange={set('reason')} />
      <div className="flex justify-end">
        <Button variant="primary" isDisabled={pending || !form.type || form.reason.trim().length < 3} onPress={() => run(() => api.recordDecision(data.assembly.id, payload()), 'تصمیم ثبت شد و در انتظار تأیید رئیس جلسه است', () => setForm(emptyDecision))}>
          {pending ? <Spinner size="sm" /> : 'ثبت تصمیم'}
        </Button>
      </div>
    </div>
  );
};

const describePayload = (decision) => {
  const payload = decision.payload || {};
  if (decision.type === 'CONTROLLER') return `کنترل‌کننده: ${boardRoleLabel(payload.boardRole)}${payload.emergencyStopRole ? ` — توقف اضطراری: ${boardRoleLabel(payload.emergencyStopRole)}` : ''}`;
  if (decision.type === 'RECESS') return `ادامه در ${faDateTime(payload.resumeAt)}`;
  if (decision.type === 'AGENDA_REMOVE') return payload.title || '';
  if (decision.type === 'RESUME') return payload.resumeAction === 'CLOSE_BALLOTS' ? 'ختم رأی‌گیری معلق' : `ادامه با مهلت ${payload.extendMinutes ? faDigits(payload.extendMinutes) : '—'} دقیقه`;
  return '';
};

export const BoardSection = ({ data }) => {
  const { api } = useAssemblyApi();
  const { run, pending } = useAssemblyAction();
  const [rejectTarget, setRejectTarget] = useState(null);
  const [suspendOpen, setSuspendOpen] = useState(false);
  const { me, session, board } = data;
  const id = data.assembly.id;
  const canAssign = (me.operator || (me.manager && !me.superAdmin)) && !me.portal && session && ['ADMISSION', 'OPEN'].includes(session.status) && !data.ceremony?.confirmations?.length;
  const isChair = me.boardRoles.includes('CHAIR');
  const confirmedSecretary = board.some((member) => member.role === 'SECRETARY' && member.confirmedAt && me.boardRoles.includes('SECRETARY'));
  const canRecord = (me.controller || confirmedSecretary) && session && ['OPEN', 'SUSPENDED'].includes(session.status);
  const connection = CONNECTION_STATUS[session?.connectionStatus] || CONNECTION_STATUS.CONNECTED;

  return (
    <div className="flex flex-col gap-4">
      <Section title="هیئت‌رئیسه" icon={<UsersRound className="h-5 w-5 text-[var(--color-brand)]" />}>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {BOARD_ROLES.map((role) => {
            const member = board.find((item) => item.role === role.id);
            const mine = me.boardRoles.includes(role.id);
            return (
              <div key={role.id} className="flex flex-col gap-2 rounded-xl border border-default-200 p-3 dark:border-white/10">
                <span className="text-xs text-foreground-500">{role.label}</span>
                <span className="font-semibold">{member?.name || 'تعیین نشده'}</span>
                {member && (
                  <Chip size="sm" variant="soft" color={member.confirmedAt ? 'success' : 'warning'}>{member.confirmedAt ? 'سمت را پذیرفت' : 'در انتظار پذیرش سمت'}</Chip>
                )}
                {member && mine && !member.confirmedAt && (
                  <Button size="sm" variant="primary" isDisabled={pending} onPress={() => run(() => api.acceptBoardRole(id, role.id), 'سمت پذیرفته شد')}>
                    <CheckCircle2 className="h-4 w-4" /> پذیرش سمت
                  </Button>
                )}
              </div>
            );
          })}
        </div>
        <Notice>ناظران حتماً از بین اعضای حاضر انتخاب می‌شوند. رئیس مجمع حساب شخصی غیرقابل واگذاری دارد و حق رأی ندارد. هر عضو فقط سمت خود را تأیید می‌کند.</Notice>
        <IssueList issues={data.boardIssues} />
        {canAssign && <BoardForm data={data} />}
      </Section>

      <Section
        title="کنترل‌کننده سامانه"
        icon={<ShieldCheck className="h-5 w-5 text-[var(--color-brand)]" />}
        actions={<StatusChip meta={connection} />}
      >
        {data.controller ? (
          <div className="grid gap-2 sm:grid-cols-3">
            <KeyValue label="کنترل‌کننده">{data.controller.name} ({data.controller.roleTitle})</KeyValue>
            <KeyValue label="توقف اضطراری">{data.controller.emergencyStopRole ? boardRoleLabel(data.controller.emergencyStopRole) : '—'}</KeyValue>
            <KeyValue label="از">{faDateTime(data.controller.activatedAt)}</KeyValue>
          </div>
        ) : <Notice tone="warning">پیش از نخستین اقدام اجرایی، کنترل‌کننده با تصمیم ثبت‌شده و تأیید رئیس جلسه تعیین می‌شود (پیش‌فرض: منشی جلسه).</Notice>}
        {session?.status === 'SUSPENDED' && <Notice tone="danger">جلسه معلق است: {session.suspensionReason}. آرای ثبت‌شده محفوظ است؛ ادامه فقط با آزمون دوباره ارتباط و تصمیم ثبت‌شده.</Notice>}
        {(me.controller || me.emergencyStopper) && session && ['OPEN', 'SUSPENDED'].includes(session.status) && (
          <div className="flex flex-wrap gap-2">
            {me.controller && Object.entries(CONNECTION_STATUS).map(([status, meta]) => (
              <Button key={status} size="sm" variant={session.connectionStatus === status ? 'primary' : 'secondary'} isDisabled={pending}
                onPress={() => run(() => api.setConnection(id, status), 'وضعیت ارتباط ثبت شد')}>
                <Radio className="h-4 w-4" /> {meta.label}
              </Button>
            ))}
            {session.status === 'OPEN' && (
              <Button size="sm" variant="danger" isDisabled={pending} onPress={() => setSuspendOpen(true)}><OctagonPause className="h-4 w-4" /> تعلیق جلسه</Button>
            )}
          </div>
        )}
      </Section>

      <Section title="تصمیم‌ها (ثبت توسط منشی/کنترل‌کننده، اجرا با تأیید رئیس)" icon={<Gavel className="h-5 w-5 text-[var(--color-brand)]" />}>
        {(data.decisions || []).length === 0 ? <p className="text-sm text-foreground-500">تصمیمی ثبت نشده است.</p> : (
          <ul className="flex flex-col gap-2">
            {data.decisions.map((decision) => (
              <li key={decision.id} className="flex flex-col gap-1 rounded-xl border border-default-200 p-3 text-sm dark:border-white/10">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{DECISION_TYPES[decision.type]}</span>
                  <Chip size="sm" variant="soft" color={decision.status === 'APPLIED' ? 'success' : decision.status === 'REJECTED' ? 'danger' : 'warning'}>
                    {decision.status === 'APPLIED' ? 'اجرا شد' : decision.status === 'REJECTED' ? 'رد شد' : 'در انتظار تأیید رئیس'}
                  </Chip>
                </div>
                <span className="text-xs text-foreground-500">{describePayload(decision)} — دلیل: {decision.reason} — ثبت: {decision.recordedByName} ({faDateTime(decision.recordedAt)})</span>
                {decision.rejectedReason && <span className="text-xs text-danger-600">دلیل رد: {decision.rejectedReason}</span>}
                {isChair && decision.status === 'PENDING' && (
                  <div className="flex justify-end gap-2">
                    <Button size="sm" variant="danger-soft" isDisabled={pending} onPress={() => setRejectTarget(decision)}>رد</Button>
                    <Button size="sm" variant="primary" isDisabled={pending} onPress={() => run(() => api.confirmDecision(id, decision.id), 'تصمیم تأیید و اجرا شد')}>تأیید و اجرا</Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {canRecord && <DecisionForm data={data} />}
      </Section>

      <ConfirmDialog open={Boolean(rejectTarget)} title="رد تصمیم" description="دلیل رد تصمیم در سوابق پرونده ثبت می‌شود." requireReason loading={pending} confirmColor="danger"
        onConfirm={(reason) => run(() => api.rejectDecision(id, rejectTarget.id, reason), 'تصمیم رد شد', () => setRejectTarget(null))} onClose={() => setRejectTarget(null)} />
      <ConfirmDialog open={suspendOpen} title="تعلیق جلسه" description="با تعلیق، ثبت رأی جدید، پیشروی و نهایی‌سازی متوقف می‌شود؛ آرای ثبت‌شده حفظ می‌شود." requireReason loading={pending} confirmColor="danger" confirmLabel="تعلیق"
        onConfirm={(reason) => run(() => api.suspend(id, reason), 'جلسه معلق شد', () => setSuspendOpen(false))} onClose={() => setSuspendOpen(false)} />
    </div>
  );
};

export default BoardSection;
