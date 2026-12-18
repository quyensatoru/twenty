import { useEffect, useRef, useState } from 'react';
import { enqueueSnackbar, t } from 'twenty-sdk/front-component';
import { IconBell } from 'twenty-ui/icon';

import {
  CS_SHIFT_NOTIFICATIONS_MARK_READ_ROUTE_PATH,
  CS_SHIFT_NOTIFICATIONS_ROUTE_PATH,
} from '../../constants/route-paths';
import { SHIFT_SETTING_DEFAULTS } from '../../constants/shift-setting-defaults';
import { type CrispWaitingCustomer } from '../../types/crisp-overview';
import { type ShiftNotificationBellEntry } from '../../types/shift-notification-bell-entry';
import { formatIctDateTime } from '../../utils/format-ict-date-time.util';
import { getAppRoute, postAppRoute } from '../utils/post-app-route.util';
import { readErrorText } from '../utils/read-error-text.util';
import { NotificationBellWaitingList } from './notification-bell-waiting-list';
import { SHIFT_TOKENS } from './shift-tokens';

type NotificationBellProps = {
  onOpenLink: (link: string) => void;
};

type BellResult = {
  success: true;
  notifications: ShiftNotificationBellEntry[];
  unreadCount: number;
  waiting: CrispWaitingCustomer[];
  thresholds: { slowReplyMinutes: number; verySlowReplyMinutes: number };
};

const REFRESH_INTERVAL_MILLISECONDS = 60_000;

export const NotificationBell = ({ onOpenLink }: NotificationBellProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isTriggerHovered, setIsTriggerHovered] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<
    ShiftNotificationBellEntry[]
  >([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [waiting, setWaiting] = useState<CrispWaitingCustomer[]>([]);
  const [thresholds, setThresholds] = useState<BellResult['thresholds']>({
    slowReplyMinutes: SHIFT_SETTING_DEFAULTS.slowReplyMinutes,
    verySlowReplyMinutes: SHIFT_SETTING_DEFAULTS.verySlowReplyMinutes,
  });
  const [loadError, setLoadError] = useState<string | null>(null);
  const requestGeneration = useRef(0);

  const reload = async () => {
    const generation = ++requestGeneration.current;

    try {
      const result = await getAppRoute<BellResult>(
        CS_SHIFT_NOTIFICATIONS_ROUTE_PATH,
      );

      if (requestGeneration.current !== generation) {
        return;
      }

      setNotifications(result.notifications);
      setUnreadCount(result.unreadCount);
      setWaiting(result.waiting);
      setThresholds(result.thresholds);
      setLoadError(null);
    } catch (error) {
      if (requestGeneration.current === generation) {
        setLoadError(readErrorText(error));
      }
    }
  };

  useEffect(() => {
    void reload();
    const interval = setInterval(
      () => void reload(),
      REFRESH_INTERVAL_MILLISECONDS,
    );

    return () => clearInterval(interval);
  }, []);

  const markRead = async (body: { ids: string[] } | { all: true }) => {
    try {
      await postAppRoute(CS_SHIFT_NOTIFICATIONS_MARK_READ_ROUTE_PATH, body);
    } catch (error) {
      void enqueueSnackbar({ variant: 'error', message: readErrorText(error) });
    }
  };

  const openNotification = async (notificationId: string) => {
    const notification = notifications.find(
      (entry) => entry.id === notificationId,
    );

    if (notification === undefined) {
      return;
    }

    setIsOpen(false);

    if (notification.readAt === null) {
      setNotifications((current) =>
        current.map((entry) =>
          entry.id === notificationId
            ? { ...entry, readAt: new Date().toISOString() }
            : entry,
        ),
      );
      setUnreadCount((current) => Math.max(0, current - 1));
      await markRead({ ids: [notificationId] });
    }

    if (notification.linkPath !== null && notification.linkPath.length > 0) {
      onOpenLink(notification.linkPath);
    }

    void reload();
  };

  const markAllRead = async () => {
    await markRead({ all: true });
    await reload();
  };

  const toggle = () => {
    if (!isOpen) {
      void reload();
    }

    setIsOpen(!isOpen);
  };

  const badgeCount = unreadCount + waiting.length;

  // The sandbox can keep a handler's first closure; read the latest through refs.
  const handlers = useRef({ openNotification, markAllRead, toggle });

  handlers.current = { openNotification, markAllRead, toggle };

  return (
    <div style={{ position: 'relative' }}>
      <button
        type="button"
        aria-label={
          badgeCount > 0
            ? t('Notifications ({count} unread)', { count: badgeCount })
            : t('Notifications')
        }
        title={t('Notifications')}
        aria-expanded={isOpen}
        onClick={() => handlers.current.toggle()}
        onMouseEnter={() => setIsTriggerHovered(true)}
        onMouseLeave={() => setIsTriggerHovered(false)}
        style={{
          alignItems: 'center',
          background:
            isOpen || isTriggerHovered
              ? SHIFT_TOKENS.backgroundHover
              : 'transparent',
          border: 'none',
          borderRadius: SHIFT_TOKENS.radiusSmall,
          color: SHIFT_TOKENS.textSecondary,
          cursor: 'pointer',
          display: 'inline-flex',
          height: 32,
          justifyContent: 'center',
          position: 'relative',
          width: 32,
        }}
      >
        <IconBell size={18} />
        {badgeCount > 0 ? (
          <span
            key="unread-badge"
            aria-hidden
            style={{
              alignItems: 'center',
              background: SHIFT_TOKENS.red,
              borderRadius: 8,
              boxShadow: `0 0 0 2px ${SHIFT_TOKENS.background}`,
              boxSizing: 'border-box',
              color: '#ffffff',
              display: 'inline-flex',
              fontFamily: SHIFT_TOKENS.fontFamily,
              fontSize: 10,
              fontWeight: 700,
              height: 16,
              justifyContent: 'center',
              minWidth: 16,
              padding: '0 4px',
              position: 'absolute',
              right: 0,
              top: 0,
            }}
          >
            {badgeCount > 9 ? '9+' : badgeCount}
          </span>
        ) : null}
      </button>
      {isOpen ? (
        <div key="bell-backdrop">
          <div
            onClick={() => handlers.current.toggle()}
            style={{ inset: 0, position: 'fixed', zIndex: 50 }}
          />
          <div
            role="region"
            aria-label={t('Notifications')}
            style={{
              background: SHIFT_TOKENS.background,
              border: `1px solid ${SHIFT_TOKENS.border}`,
              borderRadius: SHIFT_TOKENS.radius,
              boxShadow: SHIFT_TOKENS.shadow,
              boxSizing: 'border-box',
              color: SHIFT_TOKENS.textPrimary,
              display: 'flex',
              flexDirection: 'column',
              fontFamily: SHIFT_TOKENS.fontFamily,
              fontSize: 13,
              maxHeight: 520,
              maxWidth: 'calc(100vw - 32px)',
              position: 'absolute',
              right: 0,
              top: 38,
              width: 420,
              zIndex: 51,
            }}
          >
            <div
              style={{
                alignItems: 'center',
                borderBottom: `1px solid ${SHIFT_TOKENS.borderLight}`,
                display: 'flex',
                justifyContent: 'space-between',
                padding: '10px 12px',
              }}
            >
              <span style={{ fontWeight: 600 }}>{t('Notifications')}</span>
              {unreadCount > 0 ? (
                <button
                  key="mark-all-read"
                  type="button"
                  onClick={() => void handlers.current.markAllRead()}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: SHIFT_TOKENS.accent,
                    cursor: 'pointer',
                    fontFamily: SHIFT_TOKENS.fontFamily,
                    fontSize: 12,
                    padding: 0,
                  }}
                >
                  {t('Mark all as read')}
                </button>
              ) : null}
            </div>
            <div style={{ overflowY: 'auto' }}>
              {waiting.length > 0 ? (
                <NotificationBellWaitingList
                  key="bell-waiting"
                  waiting={waiting}
                  slowReplyMinutes={thresholds.slowReplyMinutes}
                  verySlowReplyMinutes={thresholds.verySlowReplyMinutes}
                />
              ) : null}
              {loadError !== null ? (
                <p
                  key="bell-error"
                  role="alert"
                  style={{
                    color: SHIFT_TOKENS.textDanger,
                    margin: 0,
                    padding: 12,
                  }}
                >
                  {loadError}
                </p>
              ) : null}
              {notifications.length === 0 && loadError === null ? (
                <p
                  key="bell-empty"
                  style={{
                    color: SHIFT_TOKENS.textTertiary,
                    margin: 0,
                    padding: '24px 12px',
                    textAlign: 'center',
                  }}
                >
                  {t('No notifications yet.')}
                </p>
              ) : null}
              {notifications.map((notification) => {
                const isUnread = notification.readAt === null;

                return (
                  <button
                    key={notification.id}
                    type="button"
                    onClick={() =>
                      void handlers.current.openNotification(notification.id)
                    }
                    onMouseEnter={() => setHoveredId(notification.id)}
                    onMouseLeave={() => setHoveredId(null)}
                    style={{
                      background:
                        hoveredId === notification.id
                          ? SHIFT_TOKENS.backgroundHover
                          : isUnread
                            ? SHIFT_TOKENS.backgroundBlue
                            : 'transparent',
                      border: 'none',
                      borderBottom: `1px solid ${SHIFT_TOKENS.borderLight}`,
                      boxSizing: 'border-box',
                      color: SHIFT_TOKENS.textPrimary,
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      fontFamily: SHIFT_TOKENS.fontFamily,
                      gap: 4,
                      padding: '10px 12px',
                      textAlign: 'left',
                      width: '100%',
                    }}
                  >
                    <span
                      style={{
                        fontSize: 13,
                        fontWeight: isUnread ? 600 : 500,
                        overflowWrap: 'anywhere',
                      }}
                    >
                      {notification.title ?? ''}
                    </span>
                    {notification.body ? (
                      <span
                        style={{
                          color: SHIFT_TOKENS.textSecondary,
                          fontSize: 12,
                          lineHeight: '18px',
                          overflowWrap: 'anywhere',
                          whiteSpace: 'pre-line',
                        }}
                      >
                        {notification.body}
                      </span>
                    ) : null}
                    <span
                      style={{ color: SHIFT_TOKENS.textTertiary, fontSize: 11 }}
                    >
                      {formatIctDateTime(new Date(notification.createdAt))}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
