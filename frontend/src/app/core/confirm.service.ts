import { Injectable, signal } from '@angular/core';

export interface DialogState {
  kind: 'confirm' | 'prompt';
  title: string; message?: string; okText: string; danger: boolean;
  label?: string; placeholder?: string; value: string;
  resolve: (v: boolean | string | null) => void;
}

/** Styled replacement for window.confirm / window.prompt. */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  readonly dialog = signal<DialogState | null>(null);

  confirm(o: { title: string; message?: string; okText?: string; danger?: boolean }): Promise<boolean> {
    return new Promise(res => this.dialog.set({
      kind: 'confirm', title: o.title, message: o.message, okText: o.okText ?? 'Confirm', danger: !!o.danger, value: '',
      resolve: v => res(v === true)
    }));
  }
  prompt(o: { title: string; message?: string; label?: string; placeholder?: string; okText?: string; danger?: boolean }): Promise<string | null> {
    return new Promise(res => this.dialog.set({
      kind: 'prompt', title: o.title, message: o.message, label: o.label, placeholder: o.placeholder, okText: o.okText ?? 'Confirm', danger: !!o.danger, value: '',
      resolve: v => res(typeof v === 'string' ? v : null)
    }));
  }
  close(result: boolean | string | null) { const d = this.dialog(); this.dialog.set(null); d?.resolve(result); }
}
