import { useEffect, useRef, useState } from 'react';
import { enqueueSnackbar, t } from 'twenty-sdk/front-component';
import { IconPlus, IconSettings } from 'twenty-ui/icon';

import {
  CS_SHIFT_BONUS_CLOSE_ROUTE_PATH,
  CS_SHIFT_BONUS_DISPUTE_ROUTE_PATH,
  CS_SHIFT_BONUS_ITEM_DECIDE_ROUTE_PATH,
  CS_SHIFT_BONUS_ITEM_SAVE_ROUTE_PATH,
  CS_SHIFT_BONUS_MONTH_SAVE_ROUTE_PATH,
  CS_SHIFT_BONUS_REVIEW_SAVE_ROUTE_PATH,
  CS_SHIFT_BONUS_ROUTE_PATH,
} from '../../../constants/route-paths';
import { type BonusConfig } from '../../../types/bonus-config';
import {
  type BonusItemRow,
  type BonusMemberInput,
} from '../../../types/bonus-rows';
import { type BonusScreenOverview } from '../../../types/bonus-screen-overview';
import {
  type BonusAbsentShift,
  type BonusLine,
} from '../../../types/bonus-sheet';
import { isViolationKind } from '../../../utils/bonus-item-rules.util';
import {
  addMonthsToMonthValue,
  getIctMonthValue,
} from '../../../utils/shift-calendar.util';
import { CsvDownloadFrame } from '../../components/csv-download-frame';
import { ShiftButton } from '../../components/shift-button';
import { ShiftModal } from '../../components/shift-modal';
import { ShiftNoteModal } from '../../components/shift-note-modal';
import { ShiftStateMessage } from '../../components/shift-state-message';
import { formatMonthHeading } from '../../utils/format-month-heading.util';
import { getAppRoute, postAppRoute } from '../../utils/post-app-route.util';
import { readErrorText } from '../../utils/read-error-text.util';
import { BonusCloseStep } from './bonus-close-step';
import { BonusConfigModal } from './bonus-config-modal';
import { BonusDisputeStep } from './bonus-dispute-step';
import { BonusItemModal, type BonusItemPreset } from './bonus-item-modal';
import { BonusItemStep, type BonusLineAction } from './bonus-item-step';
import {
  readLineDetail,
  readLineKindLabel,
  readMemberNotes,
} from './bonus-labels';
import { BonusMemberModal } from './bonus-member-modal';
import { BonusOwnView } from './bonus-own-view';
import { BonusReviewModal } from './bonus-review-modal';
import { type BonusReviewPatch, BonusReviewStep } from './bonus-review-step';
import { BonusStepBar, BonusToolbar } from './bonus-toolbar';
import {
  type BonusStepKey,
  buildBonusCsv,
  pickFirstStep,
} from './utils/bonus-view.util';

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; overview: BonusScreenOverview };

type Modal =
  | {
      kind: 'ITEM';
      group: 'BONUS' | 'VIOLATION';
      item: BonusItemRow | null;
      preset?: BonusItemPreset;
    }
  | { kind: 'REVIEW' }
  | { kind: 'CONFIG' }
  | { kind: 'MEMBER'; memberId: string }
  | { kind: 'CONFIRM_CLOSE' }
  | { kind: 'NOTE'; action: 'REJECT' | 'KEEP' | 'DISPUTE'; line: BonusLine };

type CsvExport = { key: number; csv: string; fileName: string };

const readNoteTexts = (action: 'REJECT' | 'KEEP' | 'DISPUTE') => {
  switch (action) {
    case 'REJECT':
      return {
        title: t('Reject the item'),
        noteLabel: t('Reason for the CS (required)'),
        submitLabel: t('Reject'),
      };
    case 'KEEP':
      return {
        title: t('Keep the deduction'),
        noteLabel: t('Reply to the CS (required)'),
        submitLabel: t('Keep deduction'),
      };
    case 'DISPUTE':
      return {
        title: t('Dispute the deduction'),
        noteLabel: t('What is wrong (required)'),
        submitLabel: t('Send dispute'),
      };
  }
};

export const BonusScreen = ({
  opensConfig = false,
}: {
  // Coming from the rules, to change them.
  opensConfig?: boolean;
}) => {
  const [month, setMonth] = useState(() => getIctMonthValue(new Date()));
  const [load, setLoad] = useState<LoadState>({ status: 'loading' });
  const [step, setStep] = useState<BonusStepKey>('REVIEWS');
  const [modal, setModal] = useState<Modal | null>(
    opensConfig ? { kind: 'CONFIG' } : null,
  );
  const [csvExport, setCsvExport] = useState<CsvExport | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  // State lags a fast double click; the ref refuses the second one at once.
  const busyRef = useRef(false);
  const requestGeneration = useRef(0);
  const reviewSaves = useRef(0);

  const loadOverview = async (
    nextMonth: string,
    { isRefresh }: { isRefresh: boolean },
  ) => {
    const generation = ++requestGeneration.current;

    if (!isRefresh) {
      setLoad({ status: 'loading' });
    }

    try {
      const overview = await getAppRoute<
        BonusScreenOverview & { success: true }
      >(CS_SHIFT_BONUS_ROUTE_PATH, { month: nextMonth });

      if (requestGeneration.current !== generation) {
        return;
      }

      setLoad({ status: 'ready', overview });

      if (!isRefresh) {
        setStep(pickFirstStep(overview));
      }
    } catch (error) {
      if (requestGeneration.current !== generation) {
        return;
      }

      if (isRefresh) {
        void enqueueSnackbar({
          variant: 'error',
          message: readErrorText(error),
        });
      } else {
        setLoad({ status: 'error', message: readErrorText(error) });
      }
    }
  };

  useEffect(() => {
    void loadOverview(month, { isRefresh: false });
  }, []);

  const stepMonth = (months: number) => {
    const nextMonth = addMonthsToMonthValue(month, months);

    setMonth(nextMonth);
    setCsvExport(null);
    setModal(null);
    void loadOverview(nextMonth, { isRefresh: false });
  };

  // Either way the screen reloads: a refusal may come from a change this
  // screen has not seen yet. A refused modal stays open with what was typed.
  const runAction = async (work: () => Promise<void>, message: string) => {
    if (busyRef.current) {
      return;
    }

    busyRef.current = true;
    setIsBusy(true);

    try {
      await work();
      setCsvExport(null);
      setModal(null);
      void enqueueSnackbar({ variant: 'success', message });
    } catch (error) {
      void enqueueSnackbar({ variant: 'error', message: readErrorText(error) });
    }

    await loadOverview(month, { isRefresh: true });
    busyRef.current = false;
    setIsBusy(false);
  };

  // A manager goes through dozens of reviews, so a choice shows at once and
  // the month reloads only after the last save in flight.
  const saveReview = async (reviewId: string, patch: BonusReviewPatch) => {
    requestGeneration.current += 1;
    reviewSaves.current += 1;
    setCsvExport(null);
    setLoad((current) =>
      current.status === 'ready'
        ? {
            status: 'ready',
            overview: {
              ...current.overview,
              reviews: current.overview.reviews.map((review) =>
                review.id === reviewId ? { ...review, ...patch } : review,
              ),
            },
          }
        : current,
    );

    try {
      await postAppRoute(CS_SHIFT_BONUS_REVIEW_SAVE_ROUTE_PATH, {
        reviewId,
        ...patch,
      });
    } catch (error) {
      void enqueueSnackbar({ variant: 'error', message: readErrorText(error) });
    }

    reviewSaves.current -= 1;

    if (reviewSaves.current === 0) {
      await loadOverview(handlers.current.month, { isRefresh: true });
    }
  };

  const addReview = (body: Record<string, unknown>) =>
    void runAction(async () => {
      await postAppRoute(CS_SHIFT_BONUS_REVIEW_SAVE_ROUTE_PATH, body);
    }, t('The review is added.'));

  const saveItem = (body: Record<string, unknown>, itemMonth: string) =>
    void runAction(
      async () => {
        await postAppRoute(CS_SHIFT_BONUS_ITEM_SAVE_ROUTE_PATH, body);
      },
      itemMonth === month
        ? t('Saved.')
        : t('Saved. It counts in {month}.', {
            month: formatMonthHeading(itemMonth),
          }),
    );

  const decideItem = (
    line: BonusLine,
    decision: 'APPROVED' | 'REJECTED' | 'CANCELLED',
    decisionNote?: string,
  ) =>
    void runAction(async () => {
      await postAppRoute(CS_SHIFT_BONUS_ITEM_DECIDE_ROUTE_PATH, {
        id: line.itemId,
        decision,
        decisionNote,
      });
    }, t('Saved.'));

  const sendDispute = (body: Record<string, unknown>, message: string) =>
    void runAction(async () => {
      await postAppRoute(CS_SHIFT_BONUS_DISPUTE_ROUTE_PATH, { month, ...body });
    }, message);

  const saveFhrt = (
    memberInputs: Record<string, BonusMemberInput>,
    onSaved: () => void,
  ) =>
    void runAction(async () => {
      await postAppRoute(CS_SHIFT_BONUS_MONTH_SAVE_ROUTE_PATH, {
        month,
        memberInputs,
      });
      // Rows fall back to the loaded figures, so those must be fresh first.
      await loadOverview(month, { isRefresh: true });
      onSaved();
    }, t('FHRT saved.'));

  const saveConfig = (config: BonusConfig) =>
    void runAction(async () => {
      await postAppRoute(CS_SHIFT_BONUS_MONTH_SAVE_ROUTE_PATH, {
        month,
        config,
      });
    }, t('Saved.'));

  const setClosed = (action: 'CLOSE' | 'REOPEN') =>
    void runAction(
      async () => {
        await postAppRoute(CS_SHIFT_BONUS_CLOSE_ROUTE_PATH, { month, action });
      },
      action === 'CLOSE'
        ? t('The month is closed.')
        : t('The month is reopened.'),
    );

  const exportCsv = (overview: BonusScreenOverview) =>
    setCsvExport({
      key: Date.now(),
      csv: buildBonusCsv(overview.members, readMemberNotes),
      fileName: `bang-thuong-cs-${overview.month}${overview.closedAt === null ? '-tam-tinh' : ''}.csv`,
    });

  const actOnLine = (action: BonusLineAction, line: BonusLine) => {
    switch (action) {
      case 'APPROVE':
        return decideItem(line, 'APPROVED');
      case 'CANCEL':
        return decideItem(line, 'CANCELLED');
      case 'WAIVE':
        return sendDispute(
          { lineKey: line.key, status: 'ACCEPTED' },
          t('The deduction is dropped.'),
        );
      case 'REJECT':
      case 'KEEP':
      case 'DISPUTE':
        return setModal({ kind: 'NOTE', action, line });
      case 'EDIT': {
        const item =
          load.status === 'ready'
            ? load.overview.items.find((entry) => entry.id === line.itemId)
            : undefined;

        return item === undefined
          ? undefined
          : setModal({
              kind: 'ITEM',
              group: isViolationKind(item.kind) ? 'VIOLATION' : 'BONUS',
              item,
            });
      }
    }
  };

  const submitNote = (
    action: 'REJECT' | 'KEEP' | 'DISPUTE',
    line: BonusLine,
    note: string,
  ) => {
    switch (action) {
      case 'REJECT':
        return decideItem(line, 'REJECTED', note);
      case 'KEEP':
        return sendDispute(
          { lineKey: line.key, status: 'REJECTED', reply: note },
          t('Reply saved.'),
        );
      case 'DISPUTE':
        return sendDispute(
          { lineKey: line.key, reason: note },
          t('Your dispute is sent to the managers.'),
        );
    }
  };

  const waiveAbsence = (shift: BonusAbsentShift) =>
    sendDispute(
      { lineKey: `absence:${shift.shiftId}`, status: 'ACCEPTED' },
      t('This shift is not deducted.'),
    );

  const logAbsence = (shift: BonusAbsentShift) =>
    setModal({
      kind: 'ITEM',
      group: 'VIOLATION',
      item: null,
      preset: {
        kind: 'ABSENCE',
        memberId: shift.memberId,
        occurredOn: shift.date,
        shiftId: shift.shiftId,
        manualAmount: shift.suggestedAmount,
      },
    });

  const current = {
    month,
    loadOverview,
    stepMonth,
    saveReview,
    addReview,
    saveItem,
    saveFhrt,
    saveConfig,
    setClosed,
    exportCsv,
    actOnLine,
    submitNote,
    waiveAbsence,
    logAbsence,
    setStep,
    setModal,
  };
  // The sandbox can keep a handler's first closure; read the latest through a ref.
  const handlers = useRef(current);

  handlers.current = current;

  if (load.status === 'loading') {
    return <ShiftStateMessage key="loading" message={t('Loading…')} />;
  }

  if (load.status === 'error') {
    return (
      <ShiftStateMessage
        key="error"
        message={load.message}
        action={
          <ShiftButton
            variant="primary"
            onClick={() =>
              void handlers.current.loadOverview(handlers.current.month, {
                isRefresh: false,
              })
            }
          >
            {t('Retry')}
          </ShiftButton>
        }
      />
    );
  }

  const { overview } = load;
  const { canManage } = overview;
  const isOpen = overview.closedAt === null;
  const canEdit = canManage && isOpen;

  const renderStep = () => {
    switch (step) {
      case 'REVIEWS':
        return (
          <BonusReviewStep
            key="reviews"
            overview={overview}
            canEdit={canEdit}
            onSave={(reviewId, patch) =>
              void handlers.current.saveReview(reviewId, patch)
            }
            onAdd={() => handlers.current.setModal({ kind: 'REVIEW' })}
            onNext={() => handlers.current.setStep('ITEMS')}
          />
        );
      case 'ITEMS':
        return (
          <BonusItemStep
            key="items"
            overview={overview}
            canEdit={canEdit}
            isBusy={isBusy}
            onSaveFhrt={(memberInputs, onSaved) =>
              handlers.current.saveFhrt(memberInputs, onSaved)
            }
            onLineAction={(action, line) =>
              handlers.current.actOnLine(action, line)
            }
            onAdd={(group) =>
              handlers.current.setModal({ kind: 'ITEM', group, item: null })
            }
            onLogAbsence={(shift) => handlers.current.logAbsence(shift)}
            onWaiveAbsence={(shift) => handlers.current.waiveAbsence(shift)}
          />
        );
      case 'DISPUTES':
        return (
          <BonusDisputeStep
            key="disputes"
            overview={overview}
            canEdit={canEdit}
            isBusy={isBusy}
            onLineAction={(action, line) =>
              handlers.current.actOnLine(action, line)
            }
          />
        );
      case 'CLOSE':
        return (
          <BonusCloseStep
            key="close"
            overview={overview}
            isBusy={isBusy}
            download={
              csvExport === null ? null : (
                <CsvDownloadFrame
                  key={`csv-${csvExport.key}`}
                  csv={csvExport.csv}
                  fileName={csvExport.fileName}
                  label={t('Download the file')}
                  width={130}
                />
              )
            }
            onGoTo={(next) => handlers.current.setStep(next)}
            onClose={() => handlers.current.setModal({ kind: 'CONFIRM_CLOSE' })}
            onReopen={() => handlers.current.setClosed('REOPEN')}
            onExport={() => handlers.current.exportCsv(overview)}
            onOpenMember={(memberId) =>
              handlers.current.setModal({ kind: 'MEMBER', memberId })
            }
          />
        );
    }
  };

  const closeModal = () => handlers.current.setModal(null);

  const renderModal = () => {
    switch (modal?.kind) {
      case 'ITEM':
        return (
          <BonusItemModal
            key={`item-${modal.item?.id ?? modal.preset?.shiftId ?? modal.group}`}
            overview={overview}
            item={modal.item}
            group={modal.group}
            preset={modal.preset}
            isBusy={isBusy}
            onClose={closeModal}
            onSubmit={(body, itemMonth) =>
              handlers.current.saveItem(body, itemMonth)
            }
          />
        );
      case 'REVIEW':
        return (
          <BonusReviewModal
            key="review"
            people={overview.people}
            isBusy={isBusy}
            onClose={closeModal}
            onSubmit={(body) => handlers.current.addReview(body)}
          />
        );
      case 'CONFIG':
        return (
          <BonusConfigModal
            key={`config-${overview.month}`}
            overview={overview}
            canEdit={canEdit}
            isBusy={isBusy}
            onClose={closeModal}
            onSubmit={(config) => handlers.current.saveConfig(config)}
          />
        );
      case 'MEMBER': {
        const member = overview.members.find(
          (entry) => entry.memberId === modal.memberId,
        );

        return member === undefined ? null : (
          <BonusMemberModal
            key={`member-${member.memberId}`}
            member={member}
            lines={overview.lines.filter(
              (line) => line.memberId === member.memberId,
            )}
            onClose={closeModal}
          />
        );
      }
      case 'CONFIRM_CLOSE':
        return (
          <ShiftModal
            key="confirm-close"
            title={t('Close {month}?', {
              month: formatMonthHeading(overview.month),
            })}
            subtitle={t(
              'The figures are frozen and every CS on the table is told. You can reopen the month until a later one is closed.',
            )}
            onClose={closeModal}
            footer={
              <>
                <ShiftButton onClick={closeModal}>{t('Cancel')}</ShiftButton>
                <ShiftButton
                  variant="primary"
                  isDisabled={isBusy}
                  onClick={() => handlers.current.setClosed('CLOSE')}
                >
                  {t('Close the month')}
                </ShiftButton>
              </>
            }
          >
            {null}
          </ShiftModal>
        );
      case 'NOTE':
        return (
          <ShiftNoteModal
            key={`note-${modal.action}-${modal.line.key}`}
            {...readNoteTexts(modal.action)}
            subtitle={`${readLineKindLabel(modal.line.kind)} · ${readLineDetail(modal.line)}`}
            isBusy={isBusy}
            onClose={closeModal}
            onSubmit={(note) =>
              handlers.current.submitNote(modal.action, modal.line, note)
            }
          />
        );
      default:
        return null;
    }
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
        padding: '20px 24px 40px',
      }}
    >
      <BonusToolbar
        overview={overview}
        onStepMonth={(months) => handlers.current.stepMonth(months)}
        actions={
          canManage ? (
            <ShiftButton
              key="config"
              startIcon={<IconSettings size={14} />}
              onClick={() => handlers.current.setModal({ kind: 'CONFIG' })}
            >
              {t('KPI & amounts')}
            </ShiftButton>
          ) : isOpen ? (
            <ShiftButton
              key="submit"
              variant="primary"
              startIcon={<IconPlus size={14} />}
              onClick={() =>
                handlers.current.setModal({
                  kind: 'ITEM',
                  group: 'BONUS',
                  item: null,
                })
              }
            >
              {t('Submit a bonus')}
            </ShiftButton>
          ) : null
        }
      />
      {canManage ? (
        <div
          key="manager"
          style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
        >
          <BonusStepBar
            overview={overview}
            activeStep={step}
            onSelect={(next) => handlers.current.setStep(next)}
          />
          {renderStep()}
        </div>
      ) : (
        <BonusOwnView
          key="own"
          overview={overview}
          isBusy={isBusy}
          onLineAction={(action, line) =>
            handlers.current.actOnLine(action, line)
          }
        />
      )}
      {renderModal()}
    </div>
  );
};
