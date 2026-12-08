import { Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../core/api.service';
import { MoneyPipe } from '../core/format';
import { Invoice } from '../core/models';
import { ToastService } from '../core/toast.service';
import { IconComponent } from '../shared/icon.component';

@Component({
  selector: 'app-invoices',
  imports: [FormsModule, RouterLink, DatePipe, MoneyPipe, IconComponent],
  template: `
  <div class="page-head"><div><h1>Invoices</h1><div class="sub">Search, filter and open any bill. Click an invoice to view or print it.</div></div>
    <a routerLink="/billing" class="btn"><app-icon name="plus" /> New bill</a></div>
  <div class="toolbar">
    <div class="search"><app-icon name="search" /><input placeholder="Invoice no., customer, phone" [(ngModel)]="q" (ngModelChange)="search()" aria-label="Search invoices" /></div>
    <label class="row" style="gap:6px">From <input class="inline" type="date" [(ngModel)]="from" (ngModelChange)="reset()" /></label>
    <label class="row" style="gap:6px">To <input class="inline" type="date" [(ngModel)]="to" (ngModelChange)="reset()" /></label>
    <div class="seg">
      <button [class.on]="status === ''" (click)="status = ''; reset()">All</button>
      <button [class.on]="status === 'PAID'" (click)="status = 'PAID'; reset()">Paid</button>
      <button [class.on]="status === 'CANCELLED'" (click)="status = 'CANCELLED'; reset()">Cancelled</button>
    </div>
    @if (from || to || q || status) { <button class="btn ghost sm" (click)="clear()"><app-icon name="x" /> Clear</button> }
  </div>
  <div class="table-wrap"><table class="t">
    <thead><tr><th>Invoice</th><th>Date</th><th>Customer</th><th class="num">Items</th><th>Payment</th><th class="num">Total</th><th>Status</th><th></th></tr></thead>
    <tbody>
      @if (loading() && !items().length) { @for (n of [1,2,3,4,5]; track n) { <tr>@for (c of [1,2,3,4,5,6,7,8]; track c) { <td><div class="skel"></div></td> }</tr> } }
      @for (i of items(); track i.id) {
        <tr>
          <td><a [routerLink]="['/invoices', i.id]"><strong>{{ i.number }}</strong></a></td>
          <td class="nowrap">{{ i.createdAt | date: 'dd MMM yy, HH:mm' }}</td>
          <td><div class="row" style="gap:10px;flex-wrap:nowrap"><span class="avatar sm" style="background:var(--brand-soft);color:var(--brand-ink)">{{ (i.customerName || 'W').charAt(0).toUpperCase() }}</span>
            <div>{{ i.customerName || 'Walk-in' }}<div class="muted" style="font-size:12px">{{ i.customerPhone }}</div></div></div></td>
          <td class="num">{{ units(i) }}</td>
          <td><span class="badge">{{ i.paymentMode }}</span></td>
          <td class="num"><strong>{{ i.total | money: i.currency }}</strong></td>
          <td><span class="badge dot" [class.green]="i.status === 'PAID'" [class.red]="i.status === 'CANCELLED'">{{ i.status }}</span></td>
          <td><a class="icon-btn" [routerLink]="['/invoices', i.id]" aria-label="Open" data-tip="Open"><app-icon name="right" /></a></td>
        </tr>
      } @empty { @if (!loading()) { <tr><td colspan="8"><div class="empty-state"><span class="ill"><app-icon name="receipt" /></span><strong>No invoices found</strong>Bills you create will appear here.</div></td></tr> } }
    </tbody></table></div>
  <div class="pager">
    <span class="muted">{{ total() }} invoices</span>
    <button class="btn ghost sm" [disabled]="page() === 0" (click)="go(page() - 1)"><app-icon name="left" /> Prev</button>
    <span>Page {{ page() + 1 }} of {{ pages() }}</span>
    <button class="btn ghost sm" [disabled]="page() + 1 >= pages()" (click)="go(page() + 1)">Next <app-icon name="right" /></button>
  </div>`
})
export class InvoicesComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  items = signal<Invoice[]>([]); total = signal(0); page = signal(0); pages = signal(1);
  loading = signal(true);
  q = ''; from = ''; to = ''; status = '';
  private timer: ReturnType<typeof setTimeout> | undefined;

  ngOnInit() { this.load(); }
  search() { clearTimeout(this.timer); this.timer = setTimeout(() => this.reset(), 300); }
  reset() { this.page.set(0); this.load(); }
  clear() { this.q = ''; this.from = ''; this.to = ''; this.status = ''; this.reset(); }
  go(p: number) { this.page.set(p); this.load(); }
  units(i: Invoice) { return i.items.reduce((a, x) => a + x.quantity, 0); }
  load() {
    this.api.invoices({ q: this.q, from: this.from, to: this.to, status: this.status, page: this.page(), size: 20 }).subscribe({
      next: r => { this.loading.set(false); this.items.set(r.items); this.total.set(r.total); this.pages.set(Math.max(1, Math.ceil(r.total / 20))); },
      error: e => { this.loading.set(false); this.toast.err(e); }
    });
  }
}
