import { Injectable, inject } from '@angular/core';
import { ApiService } from '../http/api.service';
import { PaginatedData, QueryParams } from '../models/api.model';
import { BookNote } from '../models/notification.model';

@Injectable({ providedIn: 'root' })
export class NoteService {
  private readonly api = inject(ApiService);

  forBook(bookId: string) {
    return this.api.get<BookNote[]>('/reading/notes', { bookId });
  }

  list(params?: QueryParams) {
    return this.api.getPaginated<BookNote>('/reading/notes', params);
  }

  create(body: { bookId: string; body: string; pageNumber?: number; quote?: string; anchor?: string }) {
    return this.api.post<BookNote>('/reading/notes', body);
  }

  update(id: string, body: { body?: string; pageNumber?: number }) {
    return this.api.patch<BookNote>(`/reading/notes/${id}`, body);
  }

  remove(id: string) {
    return this.api.delete<{ message: string }>(`/reading/notes/${id}`);
  }

  export(format: 'md' | 'txt') {
    return this.api.getBlob(`/reading/notes/export?format=${format}`);
  }
}
