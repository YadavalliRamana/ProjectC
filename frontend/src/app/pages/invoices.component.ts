import { Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../core/api.service';
import { MoneyPipe } from '../core/format';
import { Invoice } from '../core/models';
import { ToastService } from '../core/toast.service';

@Component({
  selector: 'app-invoices',
  imports: [FormsModule, RouterLink, DatePipe, MoneyPipe],
  template: `
  <div class="page-head"><h1>Invoices</h1><a routerLink="/billing" class="btn">+ New bill</a></div>
  <div class="row mb">
    <input class="inline" style="max-width:260px" placeholder="Invoice no., customer, phone" [(ngModel)]="q" (ngModelChange)="search()" />
    <label class="row" style="gap:6px">From <input class="inline" type="date" [(ngModel)]="from" (ngModelChange)="reset()" /></label>
    <label class="row" style="gap:6px">To <input class="inline" type="date" [(ngModel)]="to" (ngModelChange)="reset()" /></label>
    <select class="inline" [(ngModel)]="status" (ngModelChange)="reset()"><option value="">All</option><option value="PAID">Paid</option><option value="CANCELLED">Cancelled</option></select>
  </div>
  <div class="table-wrap"><table class="t">
    <thead><tr><th>Invoice</th><th>Date</th><th>Customer</th><th>Items</th><th>Payment</th><th class="num">Total</th><th>Status</th></tr></thead>
    <tbody>
      @for (i of items(); track i.id) {
        <tr>
          <td><a [routerLink]="['/invoices', i.id]">{{ i.number }}</a></td>
          <td class="nowrap">{{ i.createdAt | date: 'dd MMM yy, HH:mm' }}</td>
          <td>{{ i.customerName || 'Walk-in' }} <span class="muted">{{ i.customerPhone }}</span></td>
          <td>{{ units(i) }}</td><td>{{ i.paymentMode }}</td>
          <td class="num">{{ i.total | money: i.currency }}</td>
          <td><span class="badge" [class.green]="i.status === 'PAID'" [class.red]="i.status === 'CANCELLED'">{{ i.status }}</span></td>
        </tr>
      } @empty { <tr><td colspan="7" class="empty">No invoices found</td></tr> }
    </tbody></table></div>
  <div class="pager">
    <span class="muted">{{ total() }} invoices</span>
    <button class="btn ghost sm" [disabled]="page() === 0" (click)="go(page() - 1)">Prev</button>
    <span>Page {{ page() + 1 }} of {{ pages() }}</span>
    <button class="btn ghost sm" [disabled]="page() + 1 >= pages()" (click)="go(page() + 1)">Next</button>
  </div>`
})
export class InvoicesComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  items = signal<Invoice[]>([]); total = signal(0); page = signal(0); pages = signal(1);
  q = ''; from = ''; to = ''; status = '';
  private timer: ReturnType<typeof setTimeout> | undefined;

  ngOnInit() { this.load(); }
  search() { clearTimeout(this.timer); this.timer = setTimeout(() => this.reset(), 300); }
  reset() { this.page.set(0); this.load(); }
  go(p: number) { this.page.set(p); this.load(); }
  units(i: Invoice) { return i.items.reduce((a, x) => a + x.quantity, 0); }
  load() {
    this.api.invoices({ q: this.q, from: this.from, to: this.to, status: this.status, page: this.page(), size: 20 }).subscribe({
      next: r => { this.items.set(r.items); this.total.set(r.total); this.pages.set(Math.max(1, Math.ceil(r.total / 20))); },
      error: e => this.toast.err(e)
    });
  }
}
