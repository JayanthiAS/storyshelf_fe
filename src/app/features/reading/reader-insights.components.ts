import { Component, inject, input, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ReadingService } from '../../core/services/domain.service';
import { NoteService } from '../../core/services/note.service';
import { BookNote, DailyReadingStats, ReaderBadge, ReadingStats } from '../../core/models/notification.model';
import {
  EmptyStateComponent,
  GuruCardComponent,
  PaginationComponent,
  SpinnerComponent,
} from '../../shared/layout/layout.components';
import { saveBlob } from '../books/book-history.component';

export function formatReadingTime(seconds: number): string {
  const minutes = Math.floor((seconds || 0) / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

@Component({
  selector: 'app-badge-list',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="d-flex flex-wrap gap-2">
      @for (badge of badges(); track badge.key) {
        <div class="border rounded p-2" [class.text-muted]="!badge.awardedAt" style="min-width: 140px">
          <div class="fw-semibold">{{ badge.title }}</div>
          @if (badge.awardedAt) {
            <div class="small">Earned {{ badge.awardedAt | date:'mediumDate' }}</div>
          } @else {
            <div class="small">{{ badge.requirement }}</div>
          }
        </div>
      }
    </div>
  `,
})
export class BadgeListComponent {
  badges = input.required<ReaderBadge[]>();
}

@Component({
  selector: 'app-reading-stats',
  standalone: true,
  imports: [CommonModule, RouterLink, GuruCardComponent, SpinnerComponent, BadgeListComponent],
  template: `
    <div class="d-flex justify-content-between align-items-center mb-3">
      <h2 class="mb-0">Reading statistics</h2>
      <a routerLink="/reading" class="btn btn-sm btn-outline-secondary">Continue reading</a>
    </div>
    <p class="text-muted">Times use UTC days. A streak counts a day after at least one minute of reading.</p>
    @if (loading()) { <app-spinner /> } @else if (error()) {
      <div class="alert alert-warning">{{ error() }} <button class="btn btn-sm btn-outline-secondary ms-2" (click)="load()">Retry</button></div>
    } @else if (stats()) {
      <div class="row g-3 mb-3">
        <div class="col-md-3"><app-guru-card title="Today"><strong>{{ time(stats()!.todaySeconds) }}</strong></app-guru-card></div>
        <div class="col-md-3"><app-guru-card title="This week"><strong>{{ time(stats()!.weekSeconds) }}</strong></app-guru-card></div>
        <div class="col-md-3"><app-guru-card title="All time"><strong>{{ time(stats()!.allTimeSeconds) }}</strong></app-guru-card></div>
        <div class="col-md-3"><app-guru-card title="Streak"><strong>{{ stats()!.currentStreakDays }} days</strong><div class="small text-muted">Longest {{ stats()!.longestStreakDays }}</div></app-guru-card></div>
      </div>
      <app-guru-card title="Badges">
        <app-badge-list [badges]="badges()" />
      </app-guru-card>
      <app-guru-card title="Last 30 days (UTC)">
        @if (!daily()?.days?.length) { <p class="text-muted mb-0">No reading days yet.</p> }
        @else {
          @for (day of daily()!.days; track day.date) {
            <div class="d-flex align-items-center gap-2 mb-1">
              <span class="small text-muted" style="width: 110px">{{ day.date }}</span>
              <div class="flex-grow-1 bg-light rounded" style="height: 12px">
                <div class="bg-primary rounded" [style.width.%]="bar(day.seconds)" style="height: 12px"></div>
              </div>
              <span class="small" style="width: 80px">{{ time(day.seconds) }}</span>
            </div>
          }
        }
      </app-guru-card>
      <app-guru-card title="By book">
        @if (!stats()!.books.length) { <p class="text-muted mb-0">No reading sessions yet.</p> }
        @else {
          <table class="table mb-0">
            <thead><tr><th>Book</th><th>Time</th><th>Completion</th></tr></thead>
            <tbody>
              @for (book of stats()!.books; track book.bookId) {
                <tr>
                  <td><a [routerLink]="['/books', book.bookId]">{{ book.title }}</a></td>
                  <td>{{ time(book.seconds) }}</td>
                  <td>{{ book.percentComplete === null ? 'Not measured' : book.percentComplete + '%' }}</td>
                </tr>
              }
            </tbody>
          </table>
        }
      </app-guru-card>
    }
  `,
})
export class ReadingStatsComponent implements OnInit {
  private reading = inject(ReadingService);
  loading = signal(true);
  error = signal('');
  stats = signal<ReadingStats | null>(null);
  daily = signal<DailyReadingStats | null>(null);
  badges = signal<ReaderBadge[]>([]);
  time = formatReadingTime;

  ngOnInit(): void { this.load(); }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.reading.getStats().subscribe({
      next: (stats) => {
        this.stats.set(stats);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Reading statistics could not be loaded.');
        this.loading.set(false);
      },
    });
    this.reading.getDailyStats().subscribe({
      next: (daily) => this.daily.set(daily),
      error: () => this.daily.set(null),
    });
    this.reading.getBadges().subscribe({
      next: (badges) => this.badges.set(badges),
      error: () => this.badges.set([]),
    });
  }

  bar(seconds: number): number {
    const peak = Math.max(...(this.daily()?.days.map((day) => day.seconds) ?? [1]), 1);
    return Math.round((seconds / peak) * 100);
  }
}

@Component({
  selector: 'app-account-notes',
  standalone: true,
  imports: [CommonModule, RouterLink, SpinnerComponent, EmptyStateComponent, PaginationComponent],
  template: `
    <div class="d-flex justify-content-between align-items-center mb-3">
      <h2 class="mb-0">Personal notes</h2>
      <div class="d-flex gap-2">
        <button class="btn btn-sm btn-outline-primary" type="button" (click)="exportNotes('md')">Export Markdown</button>
        <button class="btn btn-sm btn-outline-primary" type="button" (click)="exportNotes('txt')">Export text</button>
      </div>
    </div>
    @if (loading()) { <app-spinner /> } @else if (!notes().length) {
      <app-empty-state message="No notes yet. Open a book and write one while you read." />
    } @else {
      @for (note of notes(); track note._id) {
        <div class="border rounded p-3 mb-2">
          <div class="d-flex justify-content-between">
            <a [routerLink]="['/books', note.bookId, 'read']" [queryParams]="note.pageNumber ? { page: note.pageNumber } : {}">{{ note.bookTitle || 'Unavailable book' }}</a>
            <span class="text-muted small">{{ note.pageNumber ? 'Page ' + note.pageNumber : 'Book note' }} · {{ note.updatedAt | date:'medium' }}</span>
          </div>
          <p class="mb-0 mt-2">{{ note.body }}</p>
        </div>
      }
      <app-pagination [page]="page()" [totalPages]="totalPages()" (pageChange)="onPage($event)" />
    }
  `,
})
export class AccountNotesComponent implements OnInit {
  private notesApi = inject(NoteService);
  loading = signal(true);
  notes = signal<BookNote[]>([]);
  page = signal(1);
  totalPages = signal(1);

  ngOnInit(): void { this.load(); }

  load(): void {
    this.loading.set(true);
    this.notesApi.list({ page: this.page(), limit: 20 }).subscribe({
      next: (result) => {
        this.notes.set(result.items);
        this.totalPages.set(result.meta.totalPages);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  onPage(page: number): void {
    this.page.set(page);
    this.load();
  }

  exportNotes(format: 'md' | 'txt'): void {
    this.notesApi.export(format).subscribe({
      next: (blob) => saveBlob(blob, `storyshelf-notes.${format === 'txt' ? 'txt' : 'md'}`),
    });
  }
}
