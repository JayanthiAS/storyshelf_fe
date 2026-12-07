import { Component, inject, input, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { BookService } from '../../core/services/catalog.service';
import { PublisherBookService } from '../../core/services/publisher.service';
import { BookRevisionRow } from '../../core/models/publisher.model';
import { GuruCardComponent, SpinnerComponent } from '../../shared/layout/layout.components';
import { ToastService } from '../../shared/services/toast.service';

function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

@Component({
  selector: 'app-book-history',
  standalone: true,
  imports: [CommonModule, GuruCardComponent, SpinnerComponent],
  template: `
    <app-guru-card title="Version history">
      @if (loading()) { <app-spinner /> }
      @else if (!rows().length) { <p class="text-muted mb-0">No earlier versions yet.</p> }
      @else {
        <table class="table table-sm mb-0">
          <thead><tr><th>#</th><th>When</th><th>Who</th><th>Change</th><th></th></tr></thead>
          <tbody>
            @for (row of rows(); track row._id) {
              <tr>
                <td>{{ row.revision }}</td>
                <td>{{ row.createdAt | date:'medium' }}</td>
                <td>{{ row.actorEmail }}</td>
                <td>{{ row.changeKind }}</td>
                <td>
                  @if (row.hasFile) {
                    <button class="btn btn-sm btn-outline-primary" type="button" (click)="download(row)">Download</button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      }
    </app-guru-card>
  `,
})
export class BookHistoryComponent implements OnInit {
  bookId = input.required<string>();
  scope = input<'admin' | 'publisher'>('publisher');
  private books = inject(BookService);
  private publisherBooks = inject(PublisherBookService);
  private toast = inject(ToastService);
  loading = signal(true);
  rows = signal<BookRevisionRow[]>([]);

  ngOnInit(): void {
    const request = this.scope() === 'admin'
      ? this.books.revisions(this.bookId())
      : this.publisherBooks.revisions(this.bookId());
    request.subscribe({
      next: (rows) => {
        this.rows.set(rows);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  download(row: BookRevisionRow): void {
    const request = this.scope() === 'admin'
      ? this.books.revisionFile(this.bookId(), row._id)
      : this.publisherBooks.revisionFile(this.bookId(), row._id);
    request.subscribe({
      next: (blob) => saveBlob(blob, `${row.title}-v${row.revision}`),
      error: () => this.toast.error('That version of the file is no longer on disk.'),
    });
  }
}

export { saveBlob };
