import {
  type ActivityEntry,
  type BdContact,
  type BdContactType,
} from '../../utils/bd-contact';
import {
  fetchBdContact,
  fetchContactActivity,
} from '../../utils/fetch-bd-contact';
import { createBdClient } from '../utils/bd-client';
import { useLoad } from './use-load';

export type LoadedContact = {
  contact: BdContact | null;
  entries: ActivityEntry[];
  isPartial: boolean;
};

export const useBdContact = (type: BdContactType, id: string) =>
  useLoad<LoadedContact>(`${type}:${id}`, async () => {
    const client = createBdClient();
    const contact = await fetchBdContact(client, type, id);

    return contact === null
      ? { contact, entries: [], isPartial: false }
      : { contact, ...(await fetchContactActivity(client, contact)) };
  });
