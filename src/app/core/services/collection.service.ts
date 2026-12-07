import { Injectable, inject } from '@angular/core';
import { ApiService } from '../http/api.service';
import { QueryParams } from '../models/api.model';
import { Book } from '../models/book.model';

export interface BookCollection {
  _id: string;
  title: string;
  slug: string;
  description: string;
  isPublished?: boolean;
  bookIds?: string[];
  books?: Array<Book & { hiddenFromPublic?: boolean }>;
}

@Injectable({ providedIn: 'root' })
export class CollectionService {
  private readonly api = inject(ApiService);

  listPublic() {
    return this.api.get<BookCollection[]>('/collections');
  }

  getPublic(slug: string) {
    return this.api.get<BookCollection>(`/collections/${slug}`);
  }

  adminList(params?: QueryParams) {
    return this.api.getPaginated<BookCollection>('/admin/collections', params);
  }

  adminGet(id: string) {
    return this.api.get<BookCollection>(`/admin/collections/${id}`);
  }

  create(body: { title: string; description?: string; bookIds?: string[]; isPublished?: boolean }) {
    return this.api.post<BookCollection>('/admin/collections', body);
  }

  update(id: string, body: { title?: string; description?: string; bookIds?: string[]; isPublished?: boolean }) {
    return this.api.patch<BookCollection>(`/admin/collections/${id}`, body);
  }

  remove(id: string) {
    return this.api.delete<{ message: string }>(`/admin/collections/${id}`);
  }
}
