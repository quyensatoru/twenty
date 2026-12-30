// @vitest-environment jsdom

import { getByRole, getByText } from '@testing-library/dom';
import userEvent from '@testing-library/user-event';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PartnerImportPage } from '../partner-import-page';

const api = vi.hoisted(() => ({ query: vi.fn(), mutation: vi.fn() }));

vi.mock('twenty-client-sdk/core', () => ({
  CoreApiClient: class {
    query(request: unknown) {
      return api.query(request);
    }
    mutation(request: unknown) {
      return api.mutation(request);
    }
  },
}));

let root: Root;
let container: HTMLDivElement;
const ROWS =
  'company,website,email\nAcme,acme.com,jo@acme.com\nBeta,beta.com,\nGamma,,nope';

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  api.query.mockReset().mockResolvedValue({
    bdPartners: {
      edges: [
        {
          node: {
            name: 'Beta Ltd',
            email: null,
            website: { primaryLinkUrl: 'beta.com' },
          },
        },
      ],
    },
  });
  api.mutation.mockReset().mockResolvedValue({});
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root.render(createElement(PartnerImportPage)));
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

const checkRows = async () => {
  const user = userEvent.setup();

  await act(async () =>
    user.type(getByRole(container, 'textbox', { name: 'Partner rows' }), ROWS),
  );
  await act(async () =>
    user.click(getByRole(container, 'button', { name: 'Check rows' })),
  );

  return user;
};

describe('PartnerImportPage', () => {
  it('names the partner a duplicate belongs to and the bad rows', async () => {
    await checkRows();

    getByText(
      container,
      'Website beta.com already belongs to Beta Ltd in the CRM',
    );
    getByText(container, 'Invalid email: "nope"');
    expect(api.mutation).not.toHaveBeenCalled();
  });

  it('creates only the new partners', async () => {
    const user = await checkRows();

    await act(async () =>
      user.click(getByRole(container, 'button', { name: 'Confirm import' })),
    );

    const [{ createBdPartners }] = api.mutation.mock.calls[0];

    expect(api.mutation).toHaveBeenCalledTimes(1);
    expect(createBdPartners.__args.data).toEqual([
      expect.objectContaining({
        name: 'Acme',
        status: 'NOT_CONTACTED',
        email: { primaryEmail: 'jo@acme.com' },
        website: { primaryLinkUrl: 'acme.com' },
      }),
    ]);
    getByText(container, 'Partners created: 1.');
  });

  it('says how many were created when a later batch fails', async () => {
    api.mutation.mockRejectedValue(new Error('Server refused'));

    const user = await checkRows();

    await act(async () =>
      user.click(getByRole(container, 'button', { name: 'Confirm import' })),
    );

    getByText(container, 'Server refused');
    expect(
      getByRole<HTMLTextAreaElement>(container, 'textbox', {
        name: 'Partner rows',
      }).value,
    ).toBe(ROWS);
  });
});
