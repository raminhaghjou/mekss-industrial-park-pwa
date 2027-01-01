// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LandingPage } from './LandingPage';

vi.mock('../../services/api/public.api', () => ({
  publicApi: {
    getAnnouncements: () => Promise.resolve({ data: [] }),
    getFeaturedAdvertisements: () => Promise.resolve({ data: [] }),
    getMarketRates: () => Promise.resolve({ data: [] }),
  },
}));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let container;
let root;

const open = async (installed) => {
  window.matchMedia = vi.fn((query) => ({ matches: installed && query.includes('standalone'), addEventListener() {}, removeEventListener() {} }));
  container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
  await act(async () => root.render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/dashboard" element={<p>dashboard page</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  ));
};

afterEach(async () => { await act(async () => root.unmount()); container.remove(); localStorage.clear(); });

describe('LandingPage', () => {
  it('opens the panel when the installed app starts with a signed-in user', async () => {
    localStorage.setItem('accessToken', 'x');
    await open(true);
    expect(container.textContent).toContain('dashboard page');
  });

  it('stays on the introduction in a browser tab', async () => {
    localStorage.setItem('accessToken', 'x');
    await open(false);
    expect(container.textContent).not.toContain('dashboard page');
    expect(container.querySelector('h1')).not.toBeNull();
  });
});
