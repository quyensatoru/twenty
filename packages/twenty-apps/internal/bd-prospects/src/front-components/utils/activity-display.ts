import { t } from 'twenty-sdk/front-component';
import {
  IconArrowBackUp,
  IconBrandLinkedin,
  IconMail,
  IconSend,
  IconMailX,
  IconInbox,
  IconNotes,
  IconPhone,
  IconCalendarRepeat,
  IconCalendarX,
} from 'twenty-ui/icon';

import { type ActivityEntry, type BdContact } from '../../utils/bd-contact';

type ActivityDisplay = {
  Icon: typeof IconMail;
  color: string;
  title: string;
  shortTitle: string;
};

// The person if we know who they are, the company otherwise.
export const getContactFirstName = (contact: BdContact): string =>
  (contact.type === 'partner' ? contact.contactName : null)
    ?.trim()
    .split(/\s+/)[0] ?? contact.name;

const getMessageDisplay = (
  entry: Extract<ActivityEntry, { type: 'message' }>,
  name: string,
): ActivityDisplay => {
  const isLinkedin = entry.channel === 'LINKEDIN';

  switch (entry.kind) {
    case 'REPLY':
      return {
        Icon: isLinkedin ? IconBrandLinkedin : IconInbox,
        color: 'green',
        title: isLinkedin
          ? t('{name} replied on LinkedIn', { name })
          : t('{name} replied', { name }),
        shortTitle: t('Replied'),
      };
    case 'INBOUND':
      return {
        Icon: isLinkedin ? IconBrandLinkedin : IconInbox,
        color: 'green',
        title: t('{name} wrote first', { name }),
        shortTitle: t('Wrote first'),
      };
    case 'BOUNCE':
      return {
        Icon: IconMailX,
        color: 'red',
        title: t('Email bounced'),
        shortTitle: t('Bounced'),
      };
    case 'OUR_ANSWER':
      return {
        Icon: isLinkedin ? IconBrandLinkedin : IconArrowBackUp,
        color: 'purple',
        title: isLinkedin ? t('We answered on LinkedIn') : t('We answered'),
        shortTitle: t('We answered'),
      };
    default:
  }

  if (isLinkedin) {
    return {
      Icon: IconBrandLinkedin,
      color: 'sky',
      title: t('LinkedIn message sent'),
      shortTitle: t('LinkedIn'),
    };
  }

  if (entry.kind === 'FOLLOW_UP') {
    return {
      Icon: IconSend,
      color: 'turquoise',
      title:
        entry.followUpNumber === null
          ? t('Follow-up sent')
          : t('Follow-up {number} sent', { number: entry.followUpNumber }),
      shortTitle:
        entry.followUpNumber === null
          ? t('Follow-up')
          : t('Follow-up {number}', { number: entry.followUpNumber }),
    };
  }

  return {
    Icon: IconMail,
    color: 'blue',
    title: t('First email sent'),
    shortTitle: t('First email'),
  };
};

const getCallDisplay = (
  entry: Extract<ActivityEntry, { type: 'call' }>,
): ActivityDisplay => {
  switch (entry.status) {
    case 'HELD':
      return {
        Icon: IconPhone,
        color: 'green',
        title: t('Call held'),
        shortTitle: t('Call held'),
      };
    case 'NO_SHOW':
      return {
        Icon: IconCalendarX,
        color: 'orange',
        title: t('Call, no show'),
        shortTitle: t('No show'),
      };
    case 'CANCELLED':
      return {
        Icon: IconCalendarX,
        color: 'gray',
        title: t('Call cancelled'),
        shortTitle: t('Call cancelled'),
      };
    case 'RESCHEDULED':
      return {
        Icon: IconCalendarRepeat,
        color: 'gray',
        title: t('Call rescheduled'),
        shortTitle: t('Call rescheduled'),
      };
    default:
      return {
        Icon: IconPhone,
        color: 'blue',
        title: t('Call scheduled'),
        shortTitle: t('Call scheduled'),
      };
  }
};

export const getActivityDisplay = (
  entry: ActivityEntry,
  contactName: string,
): ActivityDisplay => {
  if (entry.type === 'message') {
    return getMessageDisplay(entry, contactName);
  }

  return entry.type === 'call'
    ? getCallDisplay(entry)
    : {
        Icon: IconNotes,
        color: 'yellow',
        title:
          entry.authorName === null
            ? t('Note')
            : t('Note by {name}', { name: entry.authorName }),
        shortTitle: t('Note'),
      };
};
