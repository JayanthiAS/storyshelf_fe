import { Component, Input, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { Role } from '../../core/models/enums.model';
import { ReaderReview, ReviewSummary, ReviewTargetType } from '../../core/models/review.model';
import { PublisherService } from '../../core/services/publisher.service';
import { ReviewService } from '../../core/services/review.service';
import { formatDate } from '../../core/utils/helpers';
import {
  EmptyStateComponent,
  GuruCardComponent,
  PaginationComponent,
  SpinnerComponent,
} from '../../shared/layout/layout.components';
import { ToastService } from '../../shared/services/toast.service';

@Component({
  selector: 'app-reader-reviews',
  standalone: true,
  imports: [DatePipe, FormsModule, RouterLink, GuruCardComponent, SpinnerComponent, PaginationComponent, EmptyStateComponent],
  template: `
    <app-guru-card title="Reviews">
      @if (loading()) {
        <app-spinner />
      } @else {
        <div class="d-flex justify-content-between align-items-center mb-3">
          <div>
            @if (summary().count) {
              <span class="me-2">{{ stars(summary().averageRating || 0) }}</span>
              <strong>{{ summary().averageRating }}</strong>
              <span class="text-muted"> · {{ summary().count }} {{ summary().count === 1 ? 'review' : 'reviews' }}</span>
            } @else {
              <span class="text-muted">No reviews yet</span>
            }
          </div>
        </div>

        @if (showSignIn()) {
          <p class="mb-3">
            <a routerLink="/login">Sign in</a> to leave a review.
            <a routerLink="/register" class="ms-2">Create an account</a>
          </p>
        } @else if (showVerify()) {
          <p class="mb-3"><a routerLink="/verify-email">Verify your email</a> to leave a review.</p>
        } @else if (showComposer()) {
          <form class="mb-4" (ngSubmit)="submit()">
            <div class="mb-2" role="group" aria-label="Rating">
              @for (star of starScale; track star) {
                <button type="button" class="btn btn-link p-0 me-1 fs-4 text-warning" (click)="rating.set(star)" [attr.aria-label]="star + ' stars'">
                  {{ star <= rating() ? '★' : '☆' }}
                </button>
              }
            </div>
            <textarea class="form-control mb-2" rows="3" name="body" [(ngModel)]="body" maxlength="2000" placeholder="What did you think?" required></textarea>
            <div class="d-flex gap-2">
              <button class="btn btn-primary" [disabled]="saving() || rating() < 1 || !body.trim()">
                {{ mine() ? 'Update review' : 'Post review' }}
              </button>
              @if (mine()) {
                <button type="button" class="btn btn-outline-danger" [disabled]="saving()" (click)="removeMine()">Delete review</button>
              }
            </div>
          </form>
        }

        @if (!items().length) {
          <app-empty-state message="Be the first to review this title" />
        } @else {
          @for (review of items(); track review._id) {
            <article class="border-top py-3">
              <div class="d-flex justify-content-between gap-3">
                <div>
                  <strong>{{ review.author.displayName }}</strong>
                  <span class="text-warning ms-2">{{ stars(review.rating) }}</span>
                </div>
                <small class="text-muted">
                  {{ review.createdAt | date:'mediumDate' }}
                  @if (review.editedAt) { · Edited }
                </small>
              </div>
              <p class="mb-2 mt-2">{{ review.body }}</p>
              @if (review.reply) {
                <div class="bg-light rounded p-3">
                  <div class="d-flex justify-content-between gap-3">
                    <strong>{{ review.reply.label }}</strong>
                    <small class="text-muted">
                      {{ review.reply.author.displayName }}
                      · {{ review.reply.createdAt | date:'mediumDate' }}
                      @if (review.reply.editedAt) { · Edited }
                    </small>
                  </div>
                  <p class="mb-0 mt-2">{{ review.reply.body }}</p>
                </div>
              }
            </article>
          }
          <app-pagination [page]="page()" [totalPages]="totalPages()" (pageChange)="onPage($event)" />
        }
      }
    </app-guru-card>
  `,
})
export class ReaderReviewsComponent implements OnInit {
  @Input({ required: true }) targetType!: ReviewTargetType;
  @Input({ required: true }) targetId!: string;

  private reviews = inject(ReviewService);
  auth = inject(AuthService);
  readonly starScale = [1, 2, 3, 4, 5];
  loading = signal(true);
  saving = signal(false);
  items = signal<ReaderReview[]>([]);
  mine = signal<ReaderReview | null>(null);
  summary = signal<ReviewSummary>({ averageRating: null, count: 0 });
  page = signal(1);
  totalPages = signal(1);
  rating = signal(0);
  body = '';
  private prefilledId: string | null = null;

  ngOnInit(): void {
    this.load();
  }

  stars(value: number): string {
    const filled = Math.round(value);
    return '★★★★★☆☆☆☆☆'.slice(5 - filled, 10 - filled);
  }

  showSignIn(): boolean {
    return !this.auth.isAuthenticated() || this.auth.isGuest();
  }

  showVerify(): boolean {
    return this.auth.currentUser()?.role === Role.User && !this.auth.isEmailVerified();
  }

  showComposer(): boolean {
    return this.auth.currentUser()?.role === Role.User && this.auth.isEmailVerified();
  }

  onPage(next: number): void {
    this.page.set(next);
    this.load();
  }

  submit(): void {
    const text = this.body.trim();
    if (this.rating() < 1 || !text || this.saving()) return;
    this.saving.set(true);
    const payload = { rating: this.rating(), body: text };
    const current = this.mine();
    const request = current
      ? this.reviews.update(current._id, payload)
      : this.reviews.create(this.targetType, this.targetId, payload);
    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.load();
      },
      error: () => this.saving.set(false),
    });
  }

  removeMine(): void {
    const current = this.mine();
    if (!current || !confirm('Delete your review?')) return;
    this.saving.set(true);
    this.reviews.remove(current._id).subscribe({
      next: () => {
        this.rating.set(0);
        this.body = '';
        this.prefilledId = null;
        this.saving.set(false);
        this.load();
      },
      error: () => this.saving.set(false),
    });
  }

  private load(): void {
    this.loading.set(true);
    this.reviews.list(this.targetType, this.targetId, { page: this.page(), limit: 10 }).subscribe({
      next: (result) => {
        this.items.set(result.items);
        this.summary.set(result.summary);
        this.mine.set(result.mine);
        this.totalPages.set(result.meta.totalPages);
        if (result.mine && this.prefilledId !== result.mine._id) {
          this.rating.set(result.mine.rating);
          this.body = result.mine.body;
          this.prefilledId = result.mine._id;
        }
        if (!result.mine) this.prefilledId = null;
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}

@Component({
  selector: 'app-staff-reader-reviews',
  standalone: true,
  imports: [FormsModule, RouterLink, GuruCardComponent, SpinnerComponent, PaginationComponent, EmptyStateComponent],
  template: `
    <h2 class="mb-3">Reader reviews</h2>
    @if (scope === 'publisher' && !canReply()) {
      <p class="text-muted">You can read reviews for your house. Owners and editors of an active house can reply.</p>
    }
    <div class="row g-2 mb-3">
      @if (scope === 'admin') {
        <div class="col-md-2">
          <select class="form-select" name="targetType" [(ngModel)]="targetType" (change)="applyFilters()">
            <option value="">Books and series</option>
            <option value="book">Books</option>
            <option value="series">Series</option>
          </select>
        </div>
        <div class="col-md-2">
          <select class="form-select" name="deleted" [(ngModel)]="deleted" (change)="applyFilters()">
            <option value="false">Live</option>
            <option value="true">Removed</option>
          </select>
        </div>
      }
      <div class="col-md-2">
        <select class="form-select" name="rating" [(ngModel)]="rating" (change)="applyFilters()">
          <option value="">Any rating</option>
          @for (star of starScale; track star) { <option [value]="star">{{ star }} stars</option> }
        </select>
      </div>
      <div class="col-md-2">
        <select class="form-select" name="hasReply" [(ngModel)]="hasReply" (change)="applyFilters()">
          <option value="">Reply or not</option>
          <option value="true">Has reply</option>
          <option value="false">Needs reply</option>
        </select>
      </div>
      <div class="col-md-3">
        <input class="form-control" name="search" [(ngModel)]="search" placeholder="Search review text" (keyup.enter)="applyFilters()" />
      </div>
    </div>
    @if (loading()) {
      <app-spinner />
    } @else if (!items().length) {
      <app-empty-state message="No reader reviews" />
    } @else {
      <app-guru-card>
        <table class="table table-hover align-middle">
          <thead>
            <tr>
              <th>Title</th>
              <th>Reviewer</th>
              <th>Rating</th>
              <th>Review</th>
              <th>Reply</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (review of items(); track review._id) {
              <tr>
                <td>
                  <div class="text-muted small">{{ review.targetType }}</div>
                  <a [routerLink]="review.targetType === 'book' ? ['/books', review.targetId] : ['/series', review.targetId]">{{ review.targetTitle }}</a>
                  <div class="text-muted small">{{ formatDate(review.createdAt) }}</div>
                </td>
                <td>
                  {{ review.author.displayName }}
                  @if (review.author.email) { <div class="text-muted small">{{ review.author.email }}</div> }
                </td>
                <td>{{ review.rating }}</td>
                <td style="max-width: 240px">{{ review.body }}</td>
                <td style="max-width: 240px">
                  @if (replyFor() === review._id) {
                    <textarea class="form-control mb-2" rows="3" name="replyBody" [(ngModel)]="replyBody" maxlength="2000"></textarea>
                    <button class="btn btn-sm btn-primary me-1" [disabled]="saving() || !replyBody.trim()" (click)="saveReply(review)">Save</button>
                    <button class="btn btn-sm btn-outline-secondary" (click)="replyFor.set(null)">Cancel</button>
                  } @else {
                    {{ review.reply?.body || '—' }}
                  }
                </td>
                <td class="text-nowrap">
                  @if (!review.deletedAt && canReply()) {
                    <button class="btn btn-sm btn-outline-primary me-1" (click)="startReply(review)">
                      {{ review.reply ? 'Edit reply' : 'Reply' }}
                    </button>
                    @if (review.reply) {
                      <button class="btn btn-sm btn-outline-secondary me-1" (click)="removeReply(review)">Remove reply</button>
                    }
                  }
                  @if (scope === 'admin' && review.deletedAt) {
                    <button class="btn btn-sm btn-outline-success" (click)="restore(review)">Restore</button>
                  } @else if (scope === 'admin') {
                    <button class="btn btn-sm btn-outline-danger" (click)="removeReview(review)">Remove</button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
        <app-pagination [page]="page()" [totalPages]="totalPages()" (pageChange)="onPage($event)" />
      </app-guru-card>
    }
  `,
})
export class StaffReaderReviewsComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private reviews = inject(ReviewService);
  private publishers = inject(PublisherService);
  private toast = inject(ToastService);
  scope: 'admin' | 'publisher' = this.route.snapshot.data['scope'] === 'publisher' ? 'publisher' : 'admin';
  readonly starScale = [1, 2, 3, 4, 5];
  formatDate = formatDate;
  loading = signal(true);
  saving = signal(false);
  canReply = signal(this.scope === 'admin');
  items = signal<ReaderReview[]>([]);
  page = signal(1);
  totalPages = signal(1);
  targetType = '';
  deleted = 'false';
  rating = '';
  hasReply = '';
  search = '';
  replyFor = signal<string | null>(null);
  replyBody = '';

  ngOnInit(): void {
    if (this.scope === 'publisher') {
      this.publishers.me().subscribe({
        next: (session) => {
          const role = session.membership?.orgRole;
          const active = session.organization?.status !== 'suspended';
          this.canReply.set(active && (role === 'owner' || role === 'editor'));
        },
        error: () => this.canReply.set(false),
      });
    }
    this.load();
  }

  applyFilters(): void {
    this.page.set(1);
    this.replyFor.set(null);
    this.load();
  }

  onPage(next: number): void {
    this.page.set(next);
    this.replyFor.set(null);
    this.load();
  }

  startReply(review: ReaderReview): void {
    this.replyFor.set(review._id);
    this.replyBody = review.reply?.body ?? '';
  }

  saveReply(review: ReaderReview): void {
    const body = this.replyBody.trim();
    if (!body || this.saving()) return;
    this.saving.set(true);
    const update = !!review.reply;
    const request = this.scope === 'admin'
      ? update
        ? this.reviews.adminUpdateReply(review._id, body)
        : this.reviews.adminReply(review._id, body)
      : update
        ? this.reviews.publisherUpdateReply(review._id, body)
        : this.reviews.publisherReply(review._id, body);
    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.replyFor.set(null);
        this.toast.success(update ? 'Reply updated' : 'Reply posted');
        this.load();
      },
      error: () => this.saving.set(false),
    });
  }

  removeReply(review: ReaderReview): void {
    if (!confirm('Remove this reply?')) return;
    const request = this.scope === 'admin'
      ? this.reviews.adminRemoveReply(review._id)
      : this.reviews.publisherRemoveReply(review._id);
    request.subscribe({
      next: () => {
        this.toast.success('Reply removed');
        this.load();
      },
    });
  }

  removeReview(review: ReaderReview): void {
    if (!confirm('Remove this review from the public page?')) return;
    this.reviews.adminRemove(review._id).subscribe({
      next: () => {
        this.toast.success('Review removed');
        this.load();
      },
    });
  }

  restore(review: ReaderReview): void {
    this.reviews.adminRestore(review._id).subscribe({
      next: () => {
        this.toast.success('Review restored');
        this.load();
      },
    });
  }

  private load(): void {
    this.loading.set(true);
    const params = {
      page: this.page(),
      limit: 20,
      targetType: this.scope === 'admin' ? this.targetType || undefined : undefined,
      rating: this.rating || undefined,
      hasReply: this.hasReply || undefined,
      search: this.search.trim() || undefined,
      deleted: this.scope === 'admin' ? this.deleted : undefined,
    };
    const request = this.scope === 'admin' ? this.reviews.adminList(params) : this.reviews.publisherList(params);
    request.subscribe({
      next: (result) => {
        this.items.set(result.items);
        this.totalPages.set(result.meta.totalPages);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}
