import { AssemblyBoardRole, AssemblyChecklistStatus } from '@prisma/client';

export type ChecklistState = { key: string; title: string; mandatory: boolean; status: AssemblyChecklistStatus; note?: string | null };

/** A mandatory item may be marked «not related» never; an optional one only with a reason. */
export const checklistUpdateIssue = (item: { mandatory: boolean }, status: AssemblyChecklistStatus, note?: string | null): string | null => {
  if (status === AssemblyChecklistStatus.NOT_APPLICABLE) {
    if (item.mandatory) return 'بند الزامی را نمی‌توان «نامرتبط» علامت زد';
    if (!note?.trim()) return 'برای «نامرتبط» ذکر دلیل الزامی است';
  }
  if (status === AssemblyChecklistStatus.DEFICIENT && !note?.trim()) return 'برای «ناقص» توضیح نقص الزامی است';
  return null;
};

/** Items that still block the stage: every mandatory item must be «انجام شد». */
export const blockingChecklistItems = (items: ChecklistState[]): ChecklistState[] =>
  items.filter((item) => item.mandatory && item.status !== AssemblyChecklistStatus.DONE);

/** Roles whose confirmation is required for a subject. */
export const CONFIRMERS = {
  /** Entering/closing an agenda item, the ceremony checklist, a vote result. */
  presidium: [AssemblyBoardRole.CHAIR, AssemblyBoardRole.OBSERVER_1, AssemblyBoardRole.OBSERVER_2],
  /** Invitation documents and the minutes: every board member. */
  wholeBoard: [AssemblyBoardRole.CHAIR, AssemblyBoardRole.OBSERVER_1, AssemblyBoardRole.OBSERVER_2, AssemblyBoardRole.SECRETARY],
} as const;

export const missingConfirmers = (
  required: readonly AssemblyBoardRole[],
  confirmations: Array<{ boardRole: AssemblyBoardRole; subjectVersion: number }>,
  version: number,
): AssemblyBoardRole[] => required.filter((role) => !confirmations.some((item) => item.boardRole === role && item.subjectVersion === version));

export const BOARD_ROLE_LABELS: Record<AssemblyBoardRole, string> = {
  CHAIR: 'رئیس جلسه',
  OBSERVER_1: 'ناظر اول',
  OBSERVER_2: 'ناظر دوم',
  SECRETARY: 'منشی',
};
