import { Injectable, signal } from '@angular/core';

export type Theme = 'light' | 'dark';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly theme = signal<Theme>(this.initial());
  constructor() { this.apply(this.theme()); }

  toggle() {
    const t: Theme = this.theme() === 'dark' ? 'light' : 'dark';
    this.theme.set(t); this.apply(t);
    try { localStorage.setItem('ws.theme', t); } catch { /* private mode */ }
  }
  private apply(t: Theme) { document.documentElement.setAttribute('data-theme', t); }
  private initial(): Theme {
    try {
      const s = localStorage.getItem('ws.theme');
      if (s === 'dark' || s === 'light') return s;
    } catch { /* ignore */ }
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
}
