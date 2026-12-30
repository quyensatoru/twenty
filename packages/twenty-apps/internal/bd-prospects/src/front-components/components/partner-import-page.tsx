import { useState } from 'react';
import { CoreApiClient } from 'twenty-client-sdk/core';
import {
  copyToClipboard,
  enqueueSnackbar,
  t,
} from 'twenty-sdk/front-component';
import { IconCheck, IconCopy, IconFileImport, IconTable } from 'twenty-ui/icon';

import {
  PARTNER_DEFAULT_STATUS,
  PARTNER_STATUS_OPTIONS,
  PARTNER_TYPE_OPTIONS,
} from '../../constants/partner-options';
import { chunk } from '../../utils/chunk';
import {
  parsePartnerCsv,
  PARTNER_CSV_COLUMNS,
  type ParsedPartnerRow,
} from '../../utils/parse-partner-csv';
import { type ProspectCsvRowError } from '../../utils/parse-prospect-csv';
import {
  type ExistingPartner,
  planPartnerImport,
} from '../../utils/plan-partner-import';
import { ProspectButton, ProspectInput } from './prospect-controls';
import { ProspectImportSummary } from './prospect-import-summary';
import {
  ProspectLoadingState,
  ProspectNotice,
  ProspectPreviewTable,
  ProspectSection,
  ProspectTransferLayout,
} from './prospect-transfer-layout';
import { PROSPECT_TOKENS as TOKENS } from './prospect-ui-tokens';

// Two filters per lookup, one record at most per value: a page of 100 always
// holds every match of 50 values.
const LOOKUP_CHUNK_SIZE = 50;
const LOOKUP_PAGE_SIZE = 100;
const WRITE_BATCH_SIZE = 50;
const MAX_ISSUES_SHOWN = 50;
const PREVIEW_ROW_COUNT = 10;

const TEMPLATE = `${PARTNER_CSV_COLUMNS.join(',')}\nAcme Agency,acme.com,Jo Tran,CEO,jo@acme.com,linkedin.com/in/jo,Agency,Interested,15/01/2027,no\n`;

type PartnerNode = {
  name: string | null;
  email: { primaryEmail: string | null } | null;
  website: { primaryLinkUrl: string | null } | null;
};

type PartnerImportClient = {
  query: (
    request: Record<string, unknown>,
  ) => Promise<{ bdPartners?: { edges?: { node: PartnerNode }[] } }>;
  mutation: (request: Record<string, unknown>) => Promise<unknown>;
};

type Preview = {
  newRows: ParsedPartnerRow[];
  duplicates: ProspectCsvRowError[];
  errors: ProspectCsvRowError[];
  ignoredColumns: string[];
};

type Phase =
  | { kind: 'editing' }
  | { kind: 'checking' }
  | { kind: 'previewed'; preview: Preview }
  | { kind: 'importing' }
  | { kind: 'done'; createdCount: number }
  | { kind: 'failed'; message: string; createdCount: number };

const createClient = () =>
  new CoreApiClient() as unknown as PartnerImportClient;

const readMessage = (error: unknown): string =>
  error instanceof Error ? error.message : t('Import failed');

const isFilled = (value: string | null): value is string => value !== null;

const fetchExistingPartners = async (
  client: PartnerImportClient,
  rows: ParsedPartnerRow[],
): Promise<ExistingPartner[]> => {
  const filters = [
    ...chunk(
      rows.map((row) => row.email).filter(isFilled),
      LOOKUP_CHUNK_SIZE,
    ).map((emails) => ({ email: { primaryEmail: { in: emails } } })),
    ...chunk(
      rows.map((row) => row.website).filter(isFilled),
      LOOKUP_CHUNK_SIZE,
    ).map((websites) => ({ website: { primaryLinkUrl: { in: websites } } })),
  ];
  const partners: ExistingPartner[] = [];

  for (const filter of filters) {
    const { bdPartners } = await client.query({
      bdPartners: {
        __args: { filter, first: LOOKUP_PAGE_SIZE },
        edges: {
          node: {
            name: true,
            email: { primaryEmail: true },
            website: { primaryLinkUrl: true },
          },
        },
      },
    });

    for (const { node } of bdPartners?.edges ?? []) {
      partners.push({
        name: node.name,
        email: node.email?.primaryEmail ?? null,
        website: node.website?.primaryLinkUrl ?? null,
      });
    }
  }

  return partners;
};

const toPartnerInput = (row: ParsedPartnerRow, importedAt: string) => ({
  name: row.company,
  contactName: row.contact,
  jobTitle: row.jobTitle,
  partnerType: row.type,
  status: row.status ?? PARTNER_DEFAULT_STATUS,
  nextFollowUpAt: row.nextFollowUp,
  isRegistered: row.isRegistered,
  importedAt,
  ...(row.email === null ? {} : { email: { primaryEmail: row.email } }),
  ...(row.website === null ? {} : { website: { primaryLinkUrl: row.website } }),
  ...(row.linkedin === null
    ? {}
    : { linkedin: { primaryLinkUrl: row.linkedin } }),
});

const readOptionLabel = (
  options: readonly { value: string; label: string }[],
  value: string | null,
): string => options.find((option) => option.value === value)?.label ?? '';

export const PartnerImportPage = () => {
  const [phase, setPhase] = useState<Phase>({ kind: 'editing' });
  const [text, setText] = useState('');
  const isBusy = phase.kind === 'checking' || phase.kind === 'importing';

  const checkRows = async () => {
    setPhase({ kind: 'checking' });

    try {
      const { rows, errors, ignoredColumns } = parsePartnerCsv(text);
      const existingPartners = await fetchExistingPartners(
        createClient(),
        rows,
      );

      setPhase({
        kind: 'previewed',
        preview: {
          ...planPartnerImport(rows, existingPartners),
          errors,
          ignoredColumns,
        },
      });
    } catch (error) {
      setPhase({
        kind: 'failed',
        message: readMessage(error),
        createdCount: 0,
      });
    }
  };

  const importRows = async (rows: ParsedPartnerRow[]) => {
    setPhase({ kind: 'importing' });

    const client = createClient();
    const importedAt = new Date().toISOString();
    let createdCount = 0;

    try {
      for (const batch of chunk(rows, WRITE_BATCH_SIZE)) {
        await client.mutation({
          createBdPartners: {
            __args: {
              data: batch.map((row) => toPartnerInput(row, importedAt)),
            },
            id: true,
          },
        });
        createdCount += batch.length;
      }

      setPhase({ kind: 'done', createdCount });
    } catch (error) {
      setPhase({ kind: 'failed', message: readMessage(error), createdCount });
    }
  };

  const copyTemplate = async () => {
    try {
      await copyToClipboard(TEMPLATE);
      await enqueueSnackbar({
        message: t('CSV template copied'),
        variant: 'success',
      });
    } catch {
      await enqueueSnackbar({
        message: t('Could not copy the CSV template.'),
        variant: 'error',
      });
    }
  };

  const actions =
    phase.kind === 'done' ? (
      <ProspectButton
        key="again"
        variant="primary"
        size="compact"
        onClick={() => {
          setText('');
          setPhase({ kind: 'editing' });
        }}
      >
        <IconFileImport size={15} />
        {t('Import more partners')}
      </ProspectButton>
    ) : phase.kind === 'previewed' ? (
      <>
        <ProspectButton
          key="edit"
          size="compact"
          onClick={() => setPhase({ kind: 'editing' })}
        >
          {t('Edit data')}
        </ProspectButton>
        <ProspectButton
          key="confirm"
          variant="primary"
          size="compact"
          isDisabled={phase.preview.newRows.length === 0}
          onClick={() => void importRows(phase.preview.newRows)}
        >
          <IconCheck size={15} />
          {t('Confirm import')}
        </ProspectButton>
      </>
    ) : (
      <ProspectButton
        key="check"
        variant="primary"
        size="compact"
        isDisabled={text.trim() === '' || isBusy}
        onClick={() => void checkRows()}
      >
        <IconFileImport size={15} />
        {phase.kind === 'checking'
          ? t('Checking…')
          : phase.kind === 'importing'
            ? t('Importing…')
            : t('Check rows')}
      </ProspectButton>
    );

  return (
    <ProspectTransferLayout
      title={t('Import partners')}
      description={t('Copy the rows from the sheet and paste them here')}
      icon={<IconFileImport size={16} />}
      actions={actions}
    >
      {phase.kind === 'failed' && (
        <div key="failed" style={{ marginBottom: 20 }}>
          <ProspectNotice tone="danger">
            {phase.message}
            {phase.createdCount > 0 && (
              <div>
                {t(
                  '{count} partners were created before the error. Check the rows again to import the rest.',
                  { count: phase.createdCount },
                )}
              </div>
            )}
          </ProspectNotice>
        </div>
      )}
      {phase.kind === 'done' && (
        <ProspectNotice key="done" tone="success">
          {t('Partners created: {count}.', { count: phase.createdCount })}
        </ProspectNotice>
      )}
      {isBusy && (
        <ProspectLoadingState
          key="busy"
          label={
            phase.kind === 'importing'
              ? t('Importing partners. Keep this page open until it is done.')
              : t('Checking rows and looking for duplicates…')
          }
        />
      )}
      {(phase.kind === 'editing' || phase.kind === 'failed') && (
        <ProspectSection
          key="editing"
          title={t('Partner data')}
          icon={<IconFileImport size={16} />}
          description={t(
            'Paste from Google Sheets, Excel or a CSV, including the header row.',
          )}
          action={
            <ProspectButton
              variant="ghost"
              size="compact"
              onClick={() => void copyTemplate()}
            >
              <IconCopy size={14} />
              {t('Copy template')}
            </ProspectButton>
          }
        >
          <ProspectInput
            multiline
            ariaLabel={t('Partner rows')}
            placeholder={TEMPLATE}
            value={text}
            onChange={(value) => setText(value)}
          />
          <p
            style={{
              color: TOKENS.muted,
              fontSize: 11,
              lineHeight: 1.6,
              margin: '10px 0 0',
            }}
          >
            {t(
              'Every row needs a company and an email or a website. A partner whose email or website is already in the CRM is skipped, not updated.',
            )}
          </p>
        </ProspectSection>
      )}
      {phase.kind === 'previewed' && (
        <PartnerImportPreview key="preview" preview={phase.preview} />
      )}
    </ProspectTransferLayout>
  );
};

const PartnerImportPreview = ({ preview }: { preview: Preview }) => {
  const { newRows, duplicates, errors, ignoredColumns } = preview;
  const issues = [...duplicates, ...errors].sort(
    (left, right) => left.lineNumber - right.lineNumber,
  );

  return (
    <ProspectSection
      title={t('Import preview')}
      icon={<IconTable size={16} />}
      description={t('Review the changes before confirming.')}
    >
      <ProspectImportSummary
        values={[
          { label: t('New partners'), value: newRows.length },
          { label: t('Duplicates'), value: duplicates.length },
          { label: t('Rows with errors'), value: errors.length },
        ]}
      />
      {ignoredColumns.length > 0 && (
        <div style={{ marginTop: 16 }}>
          <ProspectNotice>
            {t('Ignored columns: {columns}', {
              columns: ignoredColumns.join(', '),
            })}
          </ProspectNotice>
        </div>
      )}
      {issues.length > 0 && (
        <div style={{ marginTop: 16 }}>
          <ProspectPreviewTable
            columns={[t('Line'), t('Skipped because')]}
            rows={issues
              .slice(0, MAX_ISSUES_SHOWN)
              .map(({ lineNumber, message }) => [String(lineNumber), message])}
          />
          {issues.length > MAX_ISSUES_SHOWN && (
            <p style={{ color: TOKENS.muted, fontSize: 11 }}>
              {t('{count} more skipped rows are not shown.', {
                count: issues.length - MAX_ISSUES_SHOWN,
              })}
            </p>
          )}
        </div>
      )}
      <div style={{ marginTop: 16 }}>
        <ProspectPreviewTable
          columns={[
            t('Company'),
            t('Website'),
            t('Contact'),
            t('Email'),
            t('Type'),
            t('Status'),
            t('Next follow-up'),
          ]}
          rows={newRows
            .slice(0, PREVIEW_ROW_COUNT)
            .map((row) => [
              row.company,
              row.website ?? '',
              row.contact ?? '',
              row.email ?? '',
              readOptionLabel(PARTNER_TYPE_OPTIONS, row.type),
              readOptionLabel(
                PARTNER_STATUS_OPTIONS,
                row.status ?? PARTNER_DEFAULT_STATUS,
              ),
              row.nextFollowUp ?? '',
            ])}
          emptyTitle={t('No new partners to import')}
          emptyDescription={t('Every row is a duplicate or has an error.')}
        />
        {newRows.length > PREVIEW_ROW_COUNT && (
          <p style={{ color: TOKENS.muted, fontSize: 11, marginBottom: 0 }}>
            {t('Showing the first {shown} of {count} new partners.', {
              shown: PREVIEW_ROW_COUNT,
              count: newRows.length,
            })}
          </p>
        )}
      </div>
    </ProspectSection>
  );
};
