import { PaginationMeta } from './api.model';

export type ReviewTargetType = 'book' | 'series';

export interface ReviewAuthor {
  displayName: string;
  firstName: string;
  lastName: string;
  email?: string;
}

export interface ReviewReply {
  _id: string;
  body: string;
  createdAt: string;
  editedAt: string | null;
  author: ReviewAuthor;
  organizationName: string | null;
  label: string;
}

export interface ReaderReview {
  _id: string;
  targetType: ReviewTargetType;
  targetId: string;
  rating: number;
  body: string;
  createdAt: string;
  editedAt: string | null;
  deletedAt?: string | null;
  author: ReviewAuthor;
  reply: ReviewReply | null;
  targetTitle?: string;
}

export interface ReviewSummary {
  averageRating: number | null;
  count: number;
}

export interface ReaderReviewPage {
  items: ReaderReview[];
  meta: PaginationMeta;
  summary: ReviewSummary;
  mine: ReaderReview | null;
}

export interface StaffReviewPage {
  items: ReaderReview[];
  meta: PaginationMeta;
}
