// @vitest-environment jsdom

import { findByRole, getByRole, queryByRole } from '@testing-library/dom';
import userEvent from '@testing-library/user-event';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildTestPartner } from '../../../utils/__tests__/build-test-contact';
import { MyDayPage } from '../my-day-page';

const api = vi.hoisted(() => ({
  fetchMyDay: vi.fn(),
  mutation: vi.fn(async (_request: unknown) => ({})),
}));

vi.mock('twenty-client-sdk/core', () => ({
  CoreApiClient: class {
    mutation = api.mutation;
  },
}));
vi.mock('../../../utils/fetch-my-day', () => ({ fetchMyDay: api.fetchMyDay }));
// The locale and the colour scheme come from the host.
vi.mock('twenty-sdk/front-component', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  enqueueSnackbar: vi.fn(),
  useColorScheme: () => 'light',
  useLocale: () => 'en',
}));
vi.mock('../month-targets', () => ({ MonthTargets: () => null }));
vi.mock('../../hooks/use-bd-members', () => ({
  useBdMembers: () => ({
    members: [],
    currentMemberId: 'member-1',
    isLoaded: true,
  }),
}));

const emptyDay = { waiting: [], due: [], bounced: [], calls: [] };
const waitingDay = {
  ...emptyDay,
  waiting: [
    {
      contact: buildTestPartner(),
      receivedAt: '2026-12-29T00:00:00.000Z',
      subject: 'Re: Partnership',
    },
  ],
};

let root: Root;
let container: HTMLDivElement;

const renderPage = () => act(async () => root.render(createElement(MyDayPage)));

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  api.fetchMyDay.mockReset();
  api.mutation.mockClear();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe('MyDayPage', () => {
  it('marks a reply as answered and takes it off the list', async () => {
    api.fetchMyDay
      .mockResolvedValueOnce(waitingDay)
      .mockResolvedValueOnce(emptyDay);
    await renderPage();

    const group = await findByRole(container, 'region', {
      name: 'Waiting for your answer',
    });

    expect(group.textContent).toContain('Re: Partnership');
    await act(async () =>
      userEvent.click(getByRole(group, 'button', { name: 'Answered' })),
    );

    expect(api.mutation).toHaveBeenCalledWith(
      expect.objectContaining({ updateBdPartner: expect.anything() }),
    );
    await vi.waitFor(() =>
      expect(
        queryByRole(container, 'region', { name: 'Waiting for your answer' }),
      ).toBeNull(),
    );
    expect(container.textContent).toContain('Nothing to answer');
  });

  it("reads the whole team's day on Everyone", async () => {
    api.fetchMyDay.mockResolvedValue(emptyDay);
    await renderPage();
    expect(api.fetchMyDay.mock.lastCall?.[1]).toBe('member-1');

    await act(async () =>
      userEvent.click(getByRole(container, 'button', { name: 'Everyone' })),
    );

    await vi.waitFor(() =>
      expect(api.fetchMyDay.mock.lastCall?.[1]).toBeNull(),
    );
  });
});
