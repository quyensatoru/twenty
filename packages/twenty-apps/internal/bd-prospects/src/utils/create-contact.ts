import { CONTACT_OBJECTS } from './bd-contact-rows';
import { type BdContactType } from './bd-contact';
import { createRecordId } from './create-record-id';
import { normalizeDomain } from './normalize-domain';
import { type OutreachClient } from './outreach-client';
import { computeProspectId } from './prospect-id';

export type NewContact = {
  name: string;
  website: string;
  contactName: string;
  email: string;
  linkedinUrl: string;
  // Partner type or Shopify plan.
  category: string | null;
  ownerId: string | null;
};

const buildPartnerData = (contact: NewContact) => ({
  id: createRecordId(),
  name: contact.name.trim(),
  contactName: contact.contactName.trim(),
  email: { primaryEmail: contact.email.trim().toLowerCase() },
  ...(contact.website.trim() === ''
    ? {}
    : {
        website: {
          primaryLinkUrl: `https://${normalizeDomain(contact.website)}`,
        },
      }),
  ...(contact.linkedinUrl.trim() === ''
    ? {}
    : { linkedin: { primaryLinkUrl: contact.linkedinUrl.trim() } }),
  partnerType: contact.category,
  ownerId: contact.ownerId,
});

// The id comes from the domain, like the merchant sync and the import do, so
// all of them land on the same record.
const buildProspectData = (contact: NewContact) => ({
  id: computeProspectId(contact.website),
  domain: normalizeDomain(contact.website),
  shopName: contact.name.trim(),
  email: { primaryEmail: contact.email.trim().toLowerCase() },
  ...(contact.linkedinUrl.trim() === ''
    ? {}
    : { linkedinPage: { primaryLinkUrl: contact.linkedinUrl.trim() } }),
  shopifyPlan: contact.category,
  ownerId: contact.ownerId,
});

export const createContact = async (
  client: OutreachClient,
  type: BdContactType,
  contact: NewContact,
): Promise<string> => {
  const data =
    type === 'partner' ? buildPartnerData(contact) : buildProspectData(contact);

  await client.mutation({
    [CONTACT_OBJECTS[type].createMutation]: { __args: { data }, id: true },
  });

  return data.id ?? '';
};
