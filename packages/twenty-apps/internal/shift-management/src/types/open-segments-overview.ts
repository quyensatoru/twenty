import {
  type OpenSegment,
  type TakenPiece,
} from '../utils/build-open-segments.util';
import { type OpenPiece } from '../utils/plan-takeover-split.util';

export type OpenSegmentView = Omit<
  OpenSegment,
  'freePieces' | 'takenPieces'
> & {
  holderName: string | null;
  isOwn: boolean;
  freePieces: (OpenPiece & { canClaim: boolean })[];
  takenPieces: (TakenPiece & { memberName: string | null })[];
};

// GET /cs-shift/open-segments
export type OpenSegmentsOverview = {
  segments: OpenSegmentView[];
  takeoverMinHours: number;
};
