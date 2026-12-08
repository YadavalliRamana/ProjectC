import { Component, ElementRef, effect, inject, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterOutlet } from '@angular/router';
import { ConfirmService } from './core/confirm.service';
import { ThemeService } from './core/theme.service';
import { ToastService } from './core/toast.service';
import { IconComponent } from './shared/icon.component';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, FormsModule, IconComponent],
  template: `
    <router-outlet />

    @if (cfm.dialog(); as d) {
      <div class="overlay" (click)="cfm.close(d.kind === 'confirm' ? false : null)" (keydown.escape)="cfm.close(d.kind === 'confirm' ? false : null)">
        <form class="modal sm" role="dialog" aria-modal="true" (click)="$event.stopPropagation()" (ngSubmit)="cfm.close(d.kind === 'confirm' ? true : d.value)">
          <div class="dlg-ico" [class.danger]="d.danger"><app-icon [name]="d.danger ? 'alert' : 'info'" /></div>
          <h2 style="font-size:18px;margin-bottom:6px">{{ d.title }}</h2>
          @if (d.message) { <p class="muted" style="margin:0 0 14px">{{ d.message }}</p> }
          @if (d.kind === 'prompt') {
            <label class="f">{{ d.label }}<input #pin name="v" [(ngModel)]="d.value" [placeholder]="d.placeholder ?? ''" maxlength="200" /></label>
          }
          <div class="row mt" style="justify-content:flex-end">
            <button type="button" class="btn ghost" (click)="cfm.close(d.kind === 'confirm' ? false : null)">Cancel</button>
            <button class="btn" [class.danger]="d.danger" [attr.autofocus]="d.kind === 'confirm' ? '' : null">{{ d.okText }}</button>
          </div>
        </form>
      </div>
    }

    <div class="toasts" aria-live="polite">
      @for (t of toast.toasts(); track t.id) {
        <div class="toast" [class.err]="t.kind === 'err'" role="status">
          <app-icon [name]="t.kind === 'err' ? 'alert' : 'check'" />
          <div class="msg">{{ t.text }}</div>
          <button class="x" (click)="toast.dismiss(t.id)" aria-label="Dismiss"><app-icon name="x" [size]="16" /></button>
          <span class="bar" [style.animation-duration.ms]="t.ms"></span>
        </div>
      }
    </div>`
})
export class AppComponent {
  toast = inject(ToastService);
  cfm = inject(ConfirmService);
  private theme = inject(ThemeService); // applies the saved theme at startup
  private pin = viewChild<ElementRef<HTMLInputElement>>('pin');
  constructor() { effect(() => this.pin()?.nativeElement.focus()); }
}
