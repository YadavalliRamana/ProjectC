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
