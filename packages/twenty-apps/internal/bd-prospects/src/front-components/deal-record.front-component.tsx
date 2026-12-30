import { defineFrontComponent } from 'twenty-sdk/define';
import { t, useRecordId } from 'twenty-sdk/front-component';

import { type Connection } from '../utils/api-types';
import { UPSELL_DEAL_PAGE_FRONT_COMPONENT_UID } from '../constants/universal-identifiers';
import { BdEmptyState, BdErrorState, BdSkeleton } from './components/bd-layout';
import { BdThemeRoot } from './components/bd-theme-root';
import { ContactPage } from './components/contact-page';
import { useLoad } from './hooks/use-load';
import { createBdClient } from './utils/bd-client';

const fetchProspectId = async (dealId: string): Promise<string | null> => {
  const { upsellDeals } = await createBdClient().query<{
    upsellDeals: Connection<{ prospectId: string | null }>;
  }>({
    upsellDeals: {
      __args: { filter: { id: { eq: dealId } }, first: 1 },
      edges: { node: { prospectId: true } },
    },
  });

  return upsellDeals.edges[0]?.node.prospectId ?? null;
};

// A deal is worked on its merchant's page, next to the merchant's other deals.
const DealMerchant = ({ dealId }: { dealId: string }) => {
  const { result, errorMessage, reload } = useLoad(dealId, async () => ({
    prospectId: await fetchProspectId(dealId),
  }));

  if (result !== null && result.prospectId !== null) {
    return <ContactPage type="prospect" id={result.prospectId} />;
  }

  return (
    <BdThemeRoot>
      {errorMessage !== null && (
        <BdErrorState message={errorMessage} onRetry={reload} />
      )}
      {result === null && errorMessage === null && <BdSkeleton rows={10} />}
      {result !== null && (
        <BdEmptyState>
          {t('This deal is not linked to a merchant.')}
        </BdEmptyState>
      )}
    </BdThemeRoot>
  );
};

const DealRecord = () => {
  const dealId = useRecordId();

  return dealId === null ? null : <DealMerchant dealId={dealId} />;
};

export default defineFrontComponent({
  universalIdentifier: UPSELL_DEAL_PAGE_FRONT_COMPONENT_UID,
  name: 'bd-deal-record',
  description: 'The merchant page behind an upsell deal.',
  component: DealRecord,
});
