import { type Connection } from './api-types';
import { type BdPeriod } from './bd-period';
import { executeWithRetry } from './execute-with-retry';
import { type OutreachClient } from './outreach-client';

export type BdMetricKey =
  | 'merchantMessages'
  | 'merchantReplies'
  | 'merchantMeetings'
  | 'merchantsOnboarded'
  | 'newPartnersContacted'
  | 'partnerMeetings'
  | 'partnersRegistered';

export type BdMetrics = Record<BdMetricKey, number>;

const PAGE_SIZE = 200;

const isIn = (field: string, { start, end }: BdPeriod) => [
  { [field]: { gte: start } },
  { [field]: { lt: end } },
];

const isLinkedTo = (field: 'prospectId' | 'partnerId') => ({
  [field]: { is: 'NOT_NULL' },
});

const count = async (
  client: OutreachClient,
  objectNamePlural: string,
  conditions: Record<string, unknown>[],
): Promise<number> => {
  const result = await executeWithRetry(() =>
    client.query<Record<string, { totalCount: number }>>({
      [objectNamePlural]: {
        __args: { filter: { and: conditions }, first: 1 },
        totalCount: true,
      },
    }),
  );

  return result[objectNamePlural].totalCount;
};

// Counts merchants, not messages: one merchant answering five times is one.
const countRepliedMerchants = async (
  client: OutreachClient,
  period: BdPeriod,
): Promise<number> => {
  const prospectIds = new Set<string>();
  let after: string | undefined;

  do {
    const { bdOutreaches } = await executeWithRetry(() =>
      client.query<{ bdOutreaches: Connection<{ prospectId: string }> }>({
        bdOutreaches: {
          __args: {
            filter: {
              and: [
                { kind: { eq: 'REPLY' } },
                isLinkedTo('prospectId'),
                ...isIn('sentAt', period),
              ],
            },
            first: PAGE_SIZE,
            after,
            orderBy: [{ id: 'AscNullsLast' }],
          },
          edges: { node: { prospectId: true } },
          pageInfo: { hasNextPage: true, endCursor: true },
        },
      }),
    );

    bdOutreaches.edges.forEach(({ node }) => prospectIds.add(node.prospectId));
    after = bdOutreaches.pageInfo.hasNextPage
      ? bdOutreaches.pageInfo.endCursor
      : undefined;
  } while (after !== undefined);

  return prospectIds.size;
};

export const fetchBdMetrics = async (
  client: OutreachClient,
  period: BdPeriod,
): Promise<BdMetrics> => {
  const isHeld = [{ status: { eq: 'HELD' } }, ...isIn('heldAt', period)];
  const [
    merchantMessages,
    merchantReplies,
    merchantMeetings,
    merchantsOnboarded,
    newPartnersContacted,
    partnerMeetings,
    partnersRegistered,
  ] = await Promise.all([
    count(client, 'bdOutreaches', [
      { kind: { in: ['FIRST_CONTACT', 'FOLLOW_UP'] } },
      isLinkedTo('prospectId'),
      ...isIn('sentAt', period),
    ]),
    countRepliedMerchants(client, period),
    count(client, 'bdCalls', [isLinkedTo('prospectId'), ...isHeld]),
    count(client, 'upsellDeals', [
      { stage: { eq: 'CONVERTED' } },
      ...isIn('convertedAt', period),
    ]),
    count(client, 'bdOutreaches', [
      { kind: { eq: 'FIRST_CONTACT' } },
      isLinkedTo('partnerId'),
      ...isIn('sentAt', period),
    ]),
    count(client, 'bdCalls', [isLinkedTo('partnerId'), ...isHeld]),
    count(client, 'bdPartners', [
      { isRegistered: { eq: true } },
      ...isIn('registeredAt', period),
    ]),
  ]);

  return {
    merchantMessages,
    merchantReplies,
    merchantMeetings,
    merchantsOnboarded,
    newPartnersContacted,
    partnerMeetings,
    partnersRegistered,
  };
};
