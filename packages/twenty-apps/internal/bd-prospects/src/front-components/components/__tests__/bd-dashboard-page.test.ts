// @vitest-environment jsdom

import { findByRole, getByRole, queryByRole } from '@testing-library/dom';
import userEvent from '@testing-library/user-event';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BdDashboardPage } from '../bd-dashboard-page';

const api = vi.hoisted(() => ({ fetchBdMetrics: vi.fn() }));

vi.mock('twenty-client-sdk/core', () => ({ CoreApiClient: class {} }));
vi.mock('../../../utils/fetch-bd-metrics', () => api);

const metrics = (merchantMessages: number) => ({
  merchantMessages,
  merchantReplies: 0,
  merchantMeetings: 2,
  merchantsOnboarded: 0,
  newPartnersContacted: 0,
  partnerMeetings: 0,
  partnersRegistered: 0,
});

let root: Root;
let container: HTMLDivElement;

const renderPage = () =>
  act(async () => root.render(createElement(BdDashboardPage)));

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  api.fetchBdMetrics.mockReset();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe('BdDashboardPage', () => {
  it('compares the month with the previous one and the target', async () => {
    api.fetchBdMetrics
      .mockResolvedValueOnce(metrics(1100))
      .mockResolvedValueOnce(metrics(1300));
    await renderPage();

    const row = await findByRole(container, 'row', {
      name: /Merchants contacted/,
    });

    expect(row.textContent).toContain('1,100');
    expect(row.textContent).toContain('-200');
    expect(row.textContent).toContain('1,100 / 2,200');
    expect(row.textContent).toContain('50%');
  });

  it('measures a week against the whole month', async () => {
    api.fetchBdMetrics.mockResolvedValue(metrics(0));
    await renderPage();
    api.fetchBdMetrics
      .mockResolvedValueOnce(metrics(100))
      .mockResolvedValueOnce(metrics(50))
      .mockResolvedValueOnce(metrics(550));
    await act(async () =>
      userEvent.click(getByRole(container, 'button', { name: 'Week' })),
    );

    const row = await findByRole(container, 'row', {
      name: /Merchants contacted/,
    });

    expect(row.textContent).toContain('+50');
    expect(row.textContent).toContain('550 / 2,200');
  });

  it('shows the error instead of zeros when loading fails', async () => {
    api.fetchBdMetrics.mockRejectedValue(new Error('No permission'));
    await renderPage();

    expect((await findByRole(container, 'alert')).textContent).toContain(
      'No permission',
    );
    expect(queryByRole(container, 'table')).toBeNull();
  });
});
