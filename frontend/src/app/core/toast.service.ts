import { Injectable, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';

export interface Toast { id: number; kind: 'ok' | 'err'; text: string; ms: number; }

@Injectable({ providedIn: 'root' })
export class ToastService {
  readonly toasts = signal<Toast[]>([]);
  private n = 0;

  ok(text: string) { this.push('ok', text); }
  err(e: unknown, fallback = 'Something went wrong') { this.push('err', ToastService.message(e, fallback)); }
  dismiss(id: number) { this.toasts.update(t => t.filter(x => x.id !== id)); }

  static message(e: unknown, fallback = 'Something went wrong'): string {
    if (e instanceof HttpErrorResponse) {
      if (e.status === 0) return 'Cannot reach the server. Check your connection.';
      const m = e.error?.message;
      const f = e.error?.fields;
      if (f && typeof f === 'object') return Object.entries(f).map(([k, v]) => `${k}: ${v}`).join('; ');
      if (typeof m === 'string' && m) return m;
    }
    return fallback;
  }

  private push(kind: 'ok' | 'err', text: string) {
    const id = ++this.n;
    const ms = kind === 'err' ? 6000 : 3200;
    this.toasts.update(t => [...t.slice(-3), { id, kind, text, ms }]);
    setTimeout(() => this.dismiss(id), ms);
  }
}
