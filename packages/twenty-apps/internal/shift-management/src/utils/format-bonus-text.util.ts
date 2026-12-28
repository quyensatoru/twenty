import { type BonusItemKind } from '../types/bonus-rows';

// Bell and Mattermost text is Vietnamese and built on the server.
export const BONUS_ITEM_KIND_NAMES: Record<BonusItemKind, string> = {
  UPSELL: 'Upsell',
  TESTIMONIAL: 'Testimonial',
  BAD_REVIEW_DELETED: 'Xử lý bad review: khách xoá review',
  BAD_REVIEW_UPDATED: 'Xử lý bad review: khách sửa lên 5★',
  NOT_RESOLVED: 'Không xử lý vấn đề của khách',
  NOT_FOLLOWED_UP: 'Không follow up',
  NO_REPLY: 'Không react/trả lời tin nhắn',
  ABSENCE: 'Nghỉ không báo',
};

export const formatMonthName = (month: string): string => {
  const [year, monthNumber] = month.split('-');

  return `tháng ${Number(monthNumber)}/${year}`;
};
