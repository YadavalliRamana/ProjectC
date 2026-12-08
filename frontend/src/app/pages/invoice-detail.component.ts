import { Component, inject, input, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { MoneyPipe, openBlob } from '../core/format';
import { Invoice } from '../core/models';
import { ToastService } from '../core/toast.service';

@Component({
  selector: 'app-invoice-detail',
  imports: [DatePipe, MoneyPipe, RouterLink],
  template: `
  <div class="page-head"><a routerLink="/invoices" class="btn ghost">← Invoices</a>
    @if (inv(); as i) {
      <div class="row">
        <button class="btn" (click)="pdf(i)">Print / PDF</button>
        @if (auth.isAdmin() && i.status === 'PAID') { <button class="btn danger ghost" (click)="cancel(i)">Cancel invoice</button> }
      </div>
    }</div>
  @if (inv(); as i) {
    <div class="card" style="max-width:820px">
      <div class="row" style="justify-content:space-between;align-items:flex-start">
        <div><h1>{{ i.number }}</h1><span class="badge" [class.green]="i.status === 'PAID'" [class.red]="i.status === 'CANCELLED'">{{ i.status }}</span></div>
        <div class="right"><strong>{{ i.shopName }}</strong><div class="muted">{{ i.shopAddress }}</div>
          <div class="muted">{{ i.shopPhone }}</div>@if (i.shopTaxId) { <div class="muted">{{ i.taxLabel }}: {{ i.shopTaxId }}</div> }</div>
      </div>
      <div class="grid g3 mt">
        <div><div class="muted">Date</div>{{ i.createdAt | date: 'dd MMM yyyy, hh:mm a' }}</div>
        <div><div class="muted">Customer</div>{{ i.customerName || 'Walk-in' }} {{ i.customerPhone }}</div>
        <div><div class="muted">Payment / Served by</div>{{ i.paymentMode }} · {{ i.createdByName }}</div>
      </div>
      <div class="table-wrap mt"><table class="t">
        <thead><tr><th>Item</th><th>SKU</th><th>Size</th><th class="num">Qty</th><th class="num">Rate</th><th class="num">Amount</th></tr></thead>
        <tbody>@for (it of i.items; track it.sku + it.size) {
          <tr><td>{{ it.name }} <span class="muted">({{ it.type }})</span></td><td>{{ it.sku }}</td><td>{{ it.size }}</td>
            <td class="num">{{ it.quantity }}</td><td class="num">{{ it.unitPrice | money: i.currency }}</td><td class="num">{{ it.lineTotal | money: i.currency }}</td></tr>
        }</tbody></table></div>
      <div class="totals mt" style="max-width:320px;margin-left:auto">
        <div><span>Subtotal</span><span>{{ i.subTotal | money: i.currency }}</span></div>
        @if (i.discountAmount > 0) { <div><span>Discount</span><span>− {{ i.discountAmount | money: i.currency }}</span></div> }
        @if (i.taxPercent > 0) { <div><span>{{ i.taxLabel }} ({{ i.taxPercent }}%)</span><span>{{ i.taxAmount | money: i.currency }}</span></div> }
        <div class="grand"><span>Total</span><span>{{ i.total | money: i.currency }}</span></div>
      </div>
      @if (i.status === 'CANCELLED') {
        <p class="err-text mt">Cancelled by {{ i.cancelledByName }} on {{ i.cancelledAt | date: 'dd MMM yyyy, HH:mm' }}{{ i.cancelReason ? ': ' + i.cancelReason : '' }}. Stock was returned to inventory.</p>
      }
    </div>
  }`
})
export class InvoiceDetailComponent implements OnInit {
  id = input.required<string>();
  private api = inject(ApiService);
  private toast = inject(ToastService);
  auth = inject(AuthService);
  inv = signal<Invoice | null>(null);

  ngOnInit() { this.api.invoice(this.id()).subscribe({ next: i => this.inv.set(i), error: e => this.toast.err(e) }); }
  pdf(i: Invoice) { this.api.invoicePdf(i.id).subscribe(b => openBlob(b)); }
  cancel(i: Invoice) {
    const reason = prompt('Reason for cancelling this invoice? Stock will be returned to inventory.');
    if (reason === null) return;
    this.api.cancelInvoice(i.id, reason).subscribe({
      next: r => { this.inv.set(r); this.toast.ok('Invoice cancelled, stock restored'); },
      error: e => this.toast.err(e)
    });
  }
}
