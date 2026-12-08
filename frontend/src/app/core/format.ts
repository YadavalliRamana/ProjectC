import { Pipe, PipeTransform, inject } from '@angular/core';
import { AuthService } from './auth.service';

@Pipe({ name: 'money', standalone: true, pure: false })
export class MoneyPipe implements PipeTransform {
  private auth = inject(AuthService);
  transform(v: number | null | undefined, currency?: string): string {
    const cur = currency || this.auth.shop()?.currency || 'INR';
    try {
      return new Intl.NumberFormat(undefined, { style: 'currency', currency: cur }).format(v ?? 0);
    } catch {
      return `${cur} ${(v ?? 0).toFixed(2)}`;
    }
  }
}

export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function openBlob(blob: Blob) {
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank');
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

const TYPE_COLORS = ['#6366f1', '#06b6d4', '#f59e0b', '#10b981', '#ec4899', '#8b5cf6'];
/** Stable colour per product type. */
export function typeColor(t: string): string {
  let h = 0;
  for (const ch of t.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TYPE_COLORS[h % TYPE_COLORS.length];
}
export function typeIcon(t: string): string {
  const x = t.toLowerCase();
  return x.includes('short') || x.includes('boxer') || x.includes('brief') ? 'shorts' : x.includes('pant') || x.includes('jean') || x.includes('trouser') ? 'pants' : x.includes('shirt') || x.includes('vest') || x.includes('hoodie') || x.includes('sweater') || x.includes('jacket') || x.includes('blazer') || x.includes('kurta') ? 'shirt' : 'tag';
}
