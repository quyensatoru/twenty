import { type ReactElement, useRef, useState } from 'react';
import { t } from 'twenty-sdk/front-component';
import { IconApps, IconUser, IconUserCircle } from 'twenty-ui/icon';

import { PARTNER_TYPE_OPTIONS } from '../../constants/partner-options';
import { type BdContactType, type BdMember } from '../../utils/bd-contact';
import { ANY } from '../../utils/contact-list-query';
import {
  fetchPipeline,
  moveCard,
  PIPELINE_STAGES,
  type PipelineCard,
  type PipelineColumn,
} from '../../utils/fetch-pipeline';
import { type LinkedContact } from '../../utils/linked-contact';
import { updateContact, updateDeal } from '../../utils/save-contact-changes';
import { useBdMembers } from '../hooks/use-bd-members';
import { useIsMobile } from '../hooks/use-is-mobile';
import { useLoad } from '../hooks/use-load';
import { useSave } from '../hooks/use-save';
import { createBdClient } from '../utils/bd-client';
import { BdButton } from './bd-button';
import { BdErrorState, BdSegments, BdSkeleton, BdToolbar } from './bd-layout';
import { BdMenu } from './bd-menu';
import { BdAvatar, type BdOption, BdOptionTag } from './bd-tag';
import { BdThemeRoot } from './bd-theme-root';
import {
  BD_TOKENS,
  ELLIPSIS_STYLE,
  spacing,
  THIN_SCROLLBAR_STYLE,
} from './bd-theme';
import { getOwnerFilterOptions } from './contact-list-filters';
import { ContactPanel } from './contact-panel';
import { FollowUpDate } from './follow-up-date';

const COLUMN_PAGE_SIZE = 25;
const COLUMN_WIDTH = 248;

export const PipelinePage = () => (
  <BdThemeRoot>
    <Pipeline />
  </BdThemeRoot>
);

const Pipeline = () => {
  const isMobile = useIsMobile();
  const { members, currentMemberId } = useBdMembers();
  const { save } = useSave();
  const [type, setType] = useState<BdContactType>('prospect');
  const [ownerId, setOwnerId] = useState(ANY);
  const [limits, setLimits] = useState<Record<string, number>>({});
  const [openedContact, setOpenedContact] = useState<LinkedContact | null>(
    null,
  );
  // Moves the server has not confirmed on screen yet.
  const [pendingMoves, setPendingMoves] = useState<Record<string, string>>({});
  const [draggedCardId, setDraggedCardId] = useState<string | null>(null);
  const [hoveredStage, setHoveredStage] = useState<string | null>(null);
  // The sandbox carries no dataTransfer, and a drop can arrive before the
  // state set on drag start has rendered.
  const draggedCardIdRef = useRef<string | null>(null);
  const { result, errorMessage, reload, isLoadingNewKey } = useLoad(
    JSON.stringify({ type, ownerId, limits }),
    async () => {
      const columns = await fetchPipeline(
        createBdClient(),
        type,
        ownerId,
        (stage) => limits[`${type}:${stage}`] ?? COLUMN_PAGE_SIZE,
      );

      setPendingMoves({});

      return { type, columns };
    },
    { shouldKeepPrevious: true },
  );
  const stages: readonly BdOption[] = PIPELINE_STAGES[type];
  const columns =
    result === null || result.type !== type
      ? null
      : Object.entries(pendingMoves).reduce<PipelineColumn[]>(
          (current, [cardId, stage]) => moveCard(current, cardId, stage),
          result.columns,
        );

  const move = async (cardId: string, stage: string) => {
    const isMoving =
      columns?.some(
        (column) =>
          column.stage !== stage &&
          column.cards.some(({ id }) => id === cardId),
      ) ?? false;

    if (!isMoving) {
      return;
    }

    setPendingMoves((current) => ({ ...current, [cardId]: stage }));

    const client = createBdClient();
    const isSaved = await save(
      () =>
        type === 'partner'
          ? updateContact(client, { type, id: cardId }, { status: stage })
          : updateDeal(client, cardId, { stage }),
      t('Moved to {stage}', {
        stage: t(stages.find(({ value }) => value === stage)?.label ?? ''),
      }),
    );

    if (isSaved) {
      reload();
    } else {
      setPendingMoves(({ [cardId]: _refused, ...rest }) => rest);
    }
  };
  const endDrag = () => {
    draggedCardIdRef.current = null;
    setDraggedCardId(null);
    setHoveredStage(null);
  };

  return (
    <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
      <div
        style={{
          display: 'flex',
          flex: 1,
          flexDirection: 'column',
          minWidth: 0,
        }}
      >
        <BdToolbar
          actions={
            <OwnerFilter
              ownerId={ownerId}
              members={members}
              onChange={setOwnerId}
            />
          }
        >
          <BdSegments
            ariaLabel={t('Pipeline')}
            value={type}
            onChange={(nextType) => {
              setType(nextType);
              setOpenedContact(null);
            }}
            segments={[
              { value: 'prospect', label: t('Merchant deals') },
              { value: 'partner', label: t('Partners') },
            ]}
          />
        </BdToolbar>
        {errorMessage !== null && (
          <BdErrorState message={errorMessage} onRetry={reload} />
        )}
        {columns === null && errorMessage === null && <BdSkeleton rows={10} />}
        {columns !== null && (
          <div
            style={{
              display: 'flex',
              flex: 1,
              gap: spacing(2),
              minHeight: 0,
              overflowX: 'auto',
              padding: spacing(3),
              ...THIN_SCROLLBAR_STYLE,
            }}
          >
            {columns.map((column) => (
              <PipelineColumnView
                key={column.stage}
                column={column}
                type={type}
                option={stages.find(({ value }) => value === column.stage)}
                stages={stages}
                isDropTarget={
                  hoveredStage === column.stage && draggedCardId !== null
                }
                draggedCardId={draggedCardId}
                isLoadingMore={isLoadingNewKey}
                onDragStart={(cardId) => {
                  draggedCardIdRef.current = cardId;
                  setDraggedCardId(cardId);
                }}
                onDragEnd={endDrag}
                onDragOver={() => {
                  if (hoveredStage !== column.stage) {
                    setHoveredStage(column.stage);
                  }
                }}
                onDrop={() => {
                  const cardId = draggedCardIdRef.current;

                  endDrag();

                  if (cardId !== null) {
                    void move(cardId, column.stage);
                  }
                }}
                onMove={(cardId, stage) => void move(cardId, stage)}
                onOpen={({ contactId, name }) => {
                  if (contactId !== null) {
                    setOpenedContact({ type, id: contactId, name });
                  }
                }}
                onLoadMore={() =>
                  setLimits((current) => ({
                    ...current,
                    [`${type}:${column.stage}`]:
                      (current[`${type}:${column.stage}`] ?? COLUMN_PAGE_SIZE) +
                      COLUMN_PAGE_SIZE,
                  }))
                }
              />
            ))}
          </div>
        )}
      </div>
      {openedContact !== null && (
        <ContactPanel
          key={openedContact.id}
          linkedContact={openedContact}
          currentMemberId={currentMemberId}
          isFullWidth={isMobile}
          onClose={() => setOpenedContact(null)}
          onChanged={reload}
        />
      )}
    </div>
  );
};

type OwnerFilterProps = {
  ownerId: string;
  members: BdMember[];
  onChange: (ownerId: string) => void;
};

const OwnerFilter = ({ ownerId, members, onChange }: OwnerFilterProps) => {
  const options = getOwnerFilterOptions(members);

  return (
    <BdMenu
      variant="chip"
      ariaLabel={t('Filter by {field}', { field: t('Owner') })}
      value={ownerId}
      isActive={ownerId !== ANY}
      options={options}
      onSelect={onChange}
    >
      {ownerId === ANY
        ? t('Owner')
        : `${t('Owner')}: ${options.find(({ value }) => value === ownerId)?.label ?? ''}`}
    </BdMenu>
  );
};

type PipelineColumnViewProps = {
  column: PipelineColumn;
  type: BdContactType;
  option: BdOption | undefined;
  stages: readonly BdOption[];
  isDropTarget: boolean;
  draggedCardId: string | null;
  isLoadingMore: boolean;
  onDragStart: (cardId: string) => void;
  onDragEnd: () => void;
  onDragOver: () => void;
  onDrop: () => void;
  onMove: (cardId: string, stage: string) => void;
  onOpen: (card: PipelineCard) => void;
  onLoadMore: () => void;
};

const PipelineColumnView = ({
  column,
  type,
  option,
  stages,
  isDropTarget,
  draggedCardId,
  isLoadingMore,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDrop,
  onMove,
  onOpen,
  onLoadMore,
}: PipelineColumnViewProps) => (
  <section
    aria-label={t(option?.label ?? '')}
    onDragOver={(event) => {
      event.preventDefault();
      onDragOver();
    }}
    onDrop={onDrop}
    style={{
      background: isDropTarget
        ? BD_TOKENS.backgroundSelected
        : BD_TOKENS.backgroundSecondary,
      borderRadius: BD_TOKENS.radius,
      boxSizing: 'border-box',
      display: 'flex',
      flexDirection: 'column',
      flexShrink: 0,
      minHeight: 0,
      width: COLUMN_WIDTH,
    }}
  >
    <header
      style={{
        alignItems: 'center',
        display: 'flex',
        flexShrink: 0,
        gap: spacing(2),
        padding: spacing(2),
      }}
    >
      <BdOptionTag options={stages} value={column.stage} />
      <span style={{ color: BD_TOKENS.textTertiary }}>
        {column.totalCount.toLocaleString()}
      </span>
    </header>
    <div
      style={{
        display: 'flex',
        flex: 1,
        flexDirection: 'column',
        gap: spacing(2),
        minHeight: 0,
        overflowY: 'auto',
        padding: `0 ${spacing(2)} ${spacing(2)}`,
        ...THIN_SCROLLBAR_STYLE,
      }}
    >
      {column.cards.length === 0 && (
        <span
          style={{
            color: BD_TOKENS.textLight,
            padding: spacing(2),
            textAlign: 'center',
          }}
        >
          {t('Drop a card here')}
        </span>
      )}
      {column.cards.map((card) => (
        <PipelineCardView
          key={card.id}
          card={card}
          type={type}
          stage={column.stage}
          stages={stages}
          isDragged={card.id === draggedCardId}
          onDragStart={() => onDragStart(card.id)}
          onDragEnd={onDragEnd}
          onMove={(stage) => onMove(card.id, stage)}
          onOpen={() => onOpen(card)}
        />
      ))}
      {column.cards.length < column.totalCount && (
        <BdButton
          variant="ghost"
          color="neutral"
          size="sm"
          disabled={isLoadingMore}
          onClick={onLoadMore}
        >
          {t('Load more')}
        </BdButton>
      )}
    </div>
  </section>
);

type PipelineCardViewProps = {
  card: PipelineCard;
  type: BdContactType;
  stage: string;
  stages: readonly BdOption[];
  isDragged: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  onMove: (stage: string) => void;
  onOpen: () => void;
};

const PipelineCardView = ({
  card,
  type,
  stage,
  stages,
  isDragged,
  onDragStart,
  onDragEnd,
  onMove,
  onOpen,
}: PipelineCardViewProps) => {
  const [isHovered, setIsHovered] = useState(false);

  return (
    <div
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{
        background: BD_TOKENS.background,
        border: `1px solid ${isHovered ? BD_TOKENS.borderStrong : BD_TOKENS.border}`,
        borderRadius: BD_TOKENS.radius,
        boxShadow: isHovered ? BD_TOKENS.shadowLight : 'none',
        cursor: isDragged ? 'grabbing' : 'grab',
        flexShrink: 0,
        opacity: isDragged ? 0.4 : 1,
        padding: spacing(2),
      }}
    >
      <button
        type="button"
        onClick={onOpen}
        style={{
          alignItems: 'center',
          background: 'none',
          border: 'none',
          color: BD_TOKENS.textPrimary,
          cursor: 'pointer',
          display: 'flex',
          fontFamily: BD_TOKENS.fontFamily,
          fontSize: BD_TOKENS.fontSizeMd,
          fontWeight: BD_TOKENS.fontWeightMedium,
          gap: spacing(2),
          padding: 0,
          textAlign: 'left',
          width: '100%',
        }}
      >
        <BdAvatar name={card.name} />
        <span style={ELLIPSIS_STYLE}>{card.name}</span>
      </button>
      <div
        style={{
          color: BD_TOKENS.textSecondary,
          display: 'flex',
          flexDirection: 'column',
          gap: spacing(1),
          marginTop: spacing(2),
        }}
      >
        {type === 'partner' && card.partnerType !== null && (
          <span>
            <BdOptionTag
              options={PARTNER_TYPE_OPTIONS}
              value={card.partnerType}
            />
          </span>
        )}
        {card.detail !== null && (
          <CardLine
            icon={
              type === 'partner' ? (
                <IconUser size={14} />
              ) : (
                <IconApps size={14} />
              )
            }
          >
            {card.detail}
          </CardLine>
        )}
        {card.ownerName !== null && (
          <CardLine icon={<IconUserCircle size={14} />}>
            {card.ownerName}
          </CardLine>
        )}
        <div
          style={{
            alignItems: 'center',
            display: 'flex',
            justifyContent: 'space-between',
          }}
        >
          <FollowUpDate day={card.followUpDay} emptyLabel={t('No follow-up')} />
          <BdMenu
            variant="plain"
            menuWidth={200}
            ariaLabel={t('Move {name}', { name: card.name })}
            value={stage}
            options={stages.map(({ value, label, color }) => ({
              value,
              label: t(label),
              color,
            }))}
            onSelect={onMove}
          >
            {t('Move to')}
          </BdMenu>
        </div>
      </div>
    </div>
  );
};

type CardLineProps = { icon: ReactElement; children: string };

const CardLine = ({ icon, children }: CardLineProps) => (
  <span
    style={{
      alignItems: 'center',
      display: 'flex',
      gap: spacing(1),
      minWidth: 0,
    }}
  >
    <span style={{ color: BD_TOKENS.textTertiary, display: 'inline-flex' }}>
      {icon}
    </span>
    <span style={ELLIPSIS_STYLE}>{children}</span>
  </span>
);
