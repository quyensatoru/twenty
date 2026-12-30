import { AppPath, navigate } from 'twenty-sdk/front-component';

import { type BdContactType } from '../../utils/bd-contact';
import { CONTACT_OBJECTS } from '../../utils/bd-contact-rows';

export const openContactPage = (type: BdContactType, id: string) =>
  void navigate(AppPath.RecordShowPage, {
    objectNameSingular: CONTACT_OBJECTS[type].singular,
    objectRecordId: id,
  });

export const toExternalUrl = (url: string): string =>
  /^https?:\/\//i.test(url) ? url : `https://${url}`;

export const toDisplayUrl = (url: string): string =>
  url
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .replace(/\/$/, '');
