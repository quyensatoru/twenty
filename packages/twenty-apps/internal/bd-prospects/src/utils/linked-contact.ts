import { type BdContactType } from './bd-contact';

// The partner or merchant a call or an outreach entry belongs to.
export type LinkedContact = { type: BdContactType; id: string; name: string };

export type LinkedContactRow = {
  partner: { id: string; name: string | null } | null;
  prospect: {
    id: string;
    shopName: string | null;
    domain: string | null;
  } | null;
};

export const LINKED_CONTACT_SELECTION = {
  partner: { id: true, name: true },
  prospect: { id: true, shopName: true, domain: true },
};

export const toLinkedContact = ({
  partner,
  prospect,
}: LinkedContactRow): LinkedContact | null => {
  if (partner) {
    return { type: 'partner', id: partner.id, name: partner.name ?? '' };
  }

  return prospect
    ? {
        type: 'prospect',
        id: prospect.id,
        name: prospect.shopName || prospect.domain || '',
      }
    : null;
};
