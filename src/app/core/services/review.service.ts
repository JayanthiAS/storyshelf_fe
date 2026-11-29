import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import { ApiService } from '../http/api.service';
import { PaginationMeta, QueryParams } from '../models/api.model';
import {
  ReaderReview,
  ReaderReviewPage,
  ReviewTargetType,
  StaffReviewPage,
} from '../models/review.model';

@Injectable({ providedIn: 'root' })
export class ReviewService {
  private readonly api = inject(ApiService);

  list(targetType: ReviewTargetType, targetId: string, params?: QueryParams) {
    const root = targetType === 'book' ? 'books' : 'series';
    return this.api.get<ReaderReviewPage>(`/${root}/${targetId}/reviews`, params);
  }

  create(targetType: ReviewTargetType, targetId: string, body: { rating: number; body: string }) {
    const root = targetType === 'book' ? 'books' : 'series';
    return this.api.post<ReaderReview>(`/${root}/${targetId}/reviews`, body);
  }

  update(id: string, body: { rating: number; body: string }) {
    return this.api.patch<ReaderReview>(`/reviews/${id}`, body);
  }

  remove(id: string) {
    return this.api.delete<{ message: string }>(`/reviews/${id}`);
  }

  adminList(params?: QueryParams) {
    return this.staffList('/admin/reader-reviews', params);
  }

  adminReply(id: string, body: string) {
    return this.api.post<ReaderReview>(`/admin/reader-reviews/${id}/reply`, { body });
  }

  adminUpdateReply(id: string, body: string) {
    return this.api.patch<ReaderReview>(`/admin/reader-reviews/${id}/reply`, { body });
  }

  adminRemoveReply(id: string) {
    return this.api.delete<{ message: string }>(`/admin/reader-reviews/${id}/reply`);
  }

  adminRemove(id: string) {
    return this.api.delete<{ message: string }>(`/admin/reader-reviews/${id}`);
  }

  adminRestore(id: string) {
    return this.api.patch<ReaderReview>(`/admin/reader-reviews/${id}/restore`, {});
  }

  publisherList(params?: QueryParams) {
    return this.staffList('/publisher/reader-reviews', params);
  }

  publisherReply(id: string, body: string) {
    return this.api.post<ReaderReview>(`/publisher/reader-reviews/${id}/reply`, { body });
  }

  publisherUpdateReply(id: string, body: string) {
    return this.api.patch<ReaderReview>(`/publisher/reader-reviews/${id}/reply`, { body });
  }

  publisherRemoveReply(id: string) {
    return this.api.delete<{ message: string }>(`/publisher/reader-reviews/${id}/reply`);
  }

  private staffList(path: string, params?: QueryParams) {
    return this.api
      .get<{ data: ReaderReview[]; meta: PaginationMeta }>(path, params)
      .pipe(map((result): StaffReviewPage => ({ items: result.data, meta: result.meta })));
  }
}
