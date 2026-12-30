import { useState } from 'react';
import { t } from 'twenty-sdk/front-component';

import { type BdContactType, type CallEntry } from '../../utils/bd-contact';
import { updateCall } from '../../utils/save-contact-changes';
import { useBdContact } from '../hooks/use-bd-contact';
import { useBdMembers } from '../hooks/use-bd-members';
import { useSave } from '../hooks/use-save';
import { createBdClient } from '../utils/bd-client';
import { BdEmptyState, BdErrorState, BdSkeleton } from './bd-layout';
import { BdThemeRoot } from './bd-theme-root';
import { BD_TOKENS, spacing, THIN_SCROLLBAR_STYLE } from './bd-theme';
import { ContactActivityFeed } from './contact-activity-feed';
import { MerchantDetails, PartnerDetails } from './contact-details';
import { ContactHeader } from './contact-header';
import { ContactLogger, type LogType } from './contact-logger';
import { ContactTrail } from './contact-trail';
import { type SaveChange } from './merchant-deals';

type ContactPageProps = { type: BdContactType; id: string };

export const ContactPage = ({ type, id }: ContactPageProps) => (
  <BdThemeRoot>
    <div
      style={{
        display: 'flex',
        flex: 1,
        flexDirection: 'column',
        minHeight: 0,
        overflowY: 'auto',
        ...THIN_SCROLLBAR_STYLE,
      }}
    >
      <ContactPageContent key={id} type={type} id={id} />
    </div>
  </BdThemeRoot>
);

const ContactPageContent = ({ type, id }: ContactPageProps) => {
  const { result, errorMessage, reload } = useBdContact(type, id);
  const { members, currentMemberId } = useBdMembers();
  const { save } = useSave();
  const [logType, setLogType] = useState<LogType>('call');
  // Counts the "Log call" clicks: each one brings the text field back in focus.
  const [focusRequest, setFocusRequest] = useState(0);

  if (errorMessage !== null && result === null) {
    return <BdErrorState message={errorMessage} onRetry={reload} />;
  }

  if (result === null) {
    return <BdSkeleton rows={10} />;
  }

  const { contact, entries, isPartial } = result;

  if (contact === null) {
    return (
      <BdEmptyState>
        {t('This record was deleted, or you do not have access to it.')}
      </BdEmptyState>
    );
  }

  const saveChange: SaveChange = async (write, successMessage) => {
    const isSaved = await save(write, successMessage);

    if (isSaved) {
      reload();
    }

    return isSaved;
  };
  const details = { members, currentMemberId, saveChange };

  return (
    <>
      <ContactHeader
        contact={contact}
        saveChange={saveChange}
        onLogCall={() => {
          setLogType('call');
          setFocusRequest(focusRequest + 1);
        }}
      />
      <ContactTrail contact={contact} entries={entries} />
      <div
        style={{
          borderTop: `1px solid ${BD_TOKENS.borderLight}`,
          display: 'flex',
          // Wraps by the width of the widget, which the side panel narrows
          // without changing the window.
          flex: '1 0 auto',
          flexWrap: 'wrap',
          marginTop: spacing(5),
        }}
      >
        <div
          style={{
            boxSizing: 'border-box',
            flex: '999 1 440px',
            minWidth: 0,
            padding: `${spacing(4)} ${spacing(6)} ${spacing(8)}`,
          }}
        >
          <ContactLogger
            contact={contact}
            ownerId={currentMemberId}
            type={logType}
            onTypeChange={setLogType}
            onSaved={reload}
            focusRequest={focusRequest}
          />
          <ContactActivityFeed
            contact={contact}
            entries={entries}
            isPartial={isPartial}
            onCallStatusChange={(call: CallEntry, status) =>
              void saveChange(
                () => updateCall(createBdClient(), call.id, { status }),
                t('Call updated'),
              )
            }
          />
        </div>
        <aside
          aria-label={t('Details')}
          style={{
            borderLeft: `1px solid ${BD_TOKENS.borderLight}`,
            boxSizing: 'border-box',
            flex: '1 1 304px',
            minWidth: 0,
            padding: `${spacing(4)} ${spacing(5)}`,
          }}
        >
          {contact.type === 'partner' ? (
            <PartnerDetails contact={contact} {...details} />
          ) : (
            <MerchantDetails contact={contact} {...details} />
          )}
        </aside>
      </div>
    </>
  );
};
