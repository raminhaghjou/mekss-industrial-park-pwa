import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
vi.mock('../../../providers/NotificationProvider', () => ({ useNotification: () => ({ showNotification: () => {} }) }));
import { AssemblyApiContext } from '../AssemblyContext';
import { BallotPanel } from './BallotPanel';

const seat = (id) => ({ attendanceId: id, type: 'PRINCIPAL', member: { name: `عضو ${id}`, memberCode: id }, votes: '60' });
const round = (id, ballot, mine) => ({ id, agendaItemId: 'i', roundNo: 1, status: 'OPEN', fixedText: 'متن', fixedTextHash: 'abc', ballot, deadlineAt: new Date().toISOString(), mine });

describe('ballot panel', () => {
  it('renders resolution and election ballots and sends one vote with a request id', async () => {
    /** @type {import('vitest').Mock<(...args: any[]) => Promise<any>>} */
    const vote = vi.fn(() => Promise.resolve({ data: { ok: true } }));
    const ballots = {
      sessionStatus: 'OPEN',
      seats: [seat('s1'), seat('s2')],
      rounds: [
        round('r1', { mode: 'RESOLUTION', title: 'تصویب', threshold: { num: 1, den: 2, strict: true } }, [{ attendanceId: 's1', voted: false, choice: null, candidateIds: [], revision: 0 }]),
        round('r2', { mode: 'ELECTION', title: 'بازرس', seatsToFill: 1, cumulative: false, candidates: [{ id: 'c1', name: 'الف' }, { id: 'c2', name: 'ب' }] }, [{ attendanceId: 's2', voted: true, choice: null, candidateIds: ['c2'], revision: 2 }]),
      ],
    };
    const api = /** @type {any} */ ({ ballots: () => Promise.resolve({ data: ballots }), vote });
    const errors = [];
    const spy = vi.spyOn(console, 'error').mockImplementation((...a) => errors.push(a.join(' ')));
    const el = document.createElement('div'); document.body.appendChild(el);
    const root = createRoot(el);
    await act(async () => { root.render(<QueryClientProvider client={new QueryClient()}><AssemblyApiContext.Provider value={{ api, portal: true }}><BallotPanel assemblyId="a" portal /></AssemblyApiContext.Provider></QueryClientProvider>); });
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    expect(el.textContent).toContain('برگه رأی من');
    expect(el.textContent).toContain('ثبت شد (تغییر ۱)');
    const forButton = /** @type {HTMLButtonElement} */ ([...el.querySelectorAll('button')].find((b) => b.textContent.includes('موافق')));
    await act(async () => { forButton.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    expect(vote).toHaveBeenCalledTimes(1);
    expect(vote.mock.calls[0][2]).toMatchObject({ attendanceId: 's1', choice: 'FOR' });
    expect(vote.mock.calls[0][2].requestId).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
    spy.mockRestore();
    expect(errors).toEqual([]);
    act(() => root.unmount());
  });
});
