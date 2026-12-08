import { Component, inject, input, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { MoneyPipe, openBlob } from '../core/format';
import { Invoice } from '../core/models';
import { ConfirmService } from '../core/confirm.service';
import { ToastService } from '../core/toast.service';
import { IconComponent } from '../shared/icon.component';

@Component({
  selector: 'app-invoice-detail',
  imports: [DatePipe, MoneyPipe, RouterLink, IconComponent],
  template: `
  <div class="page-head no-print"><a routerLink="/invoices" class="btn ghost"><app-icon name="left" /> Invoices</a>
    @if (inv(); as i) {
      <div class="row">
        <button class="btn" (click)="pdf(i)"><app-icon name="print" /> Print / PDF</button>
        @if (auth.isAdmin() && i.status === 'PAID') { <button class="btn danger ghost" (click)="cancel(i)">Cancel invoice</button> }
      </div>
    }</div>
  @if (inv(); as i) {
    <div class="card invoice-paper">
      <div class="ribbon"></div>
      @if (i.status === 'CANCELLED') { <div class="stamp">CANCELLED</div> }
      <div class="row" style="justify-content:space-between;align-items:flex-start;gap:20px">
        <div><div class="muted" style="font-size:11px;letter-spacing:.12em;font-weight:700">INVOICE</div>
          <h1 style="font-size:30px">{{ i.number }}</h1>
          <span class="badge dot" [class.green]="i.status === 'PAID'" [class.red]="i.status === 'CANCELLED'">{{ i.status }}</span></div>
        <div class="right"><strong style="font-size:17px">{{ i.shopName }}</strong><div class="muted">{{ i.shopAddress }}</div>
          <div class="muted">{{ i.shopPhone }}</div>@if (i.shopTaxId) { <div class="muted">{{ i.taxLabel }}: {{ i.shopTaxId }}</div> }</div>
      </div>
      <div class="meta-grid mt">
        <div><div class="k">Date</div>{{ i.createdAt | date: 'dd MMM yyyy, hh:mm a' }}</div>
        <div><div class="k">Customer</div>{{ i.customerName || 'Walk-in' }} {{ i.customerPhone }}</div>
        <div><div class="k">Payment / Served by</div>{{ i.paymentMode }} · {{ i.createdByName }}</div>
      </div>
      <div class="table-wrap mt" style="max-height:none;min-height:0;box-shadow:none"><table class="t">
        <thead><tr><th>Item</th><th>SKU</th><th>Size</th><th class="num">Qty</th><th class="num">Rate</th><th class="num">Amount</th></tr></thead>
        <tbody>@for (it of i.items; track it.sku + it.size) {
          <tr><td>{{ it.name }} <span class="muted">({{ it.type }})</span></td><td class="muted">{{ it.sku }}</td><td><span class="badge">{{ it.size }}</span></td>
            <td class="num">{{ it.quantity }}</td><td class="num">{{ it.unitPrice | money: i.currency }}</td><td class="num"><strong>{{ it.lineTotal | money: i.currency }}</strong></td></tr>
        }</tbody></table></div>
      <div class="totals mt" style="max-width:340px;margin-left:auto">
        <div><span>Subtotal</span><span>{{ i.subTotal | money: i.currency }}</span></div>
        @if (i.discountAmount > 0) { <div><span>Discount</span><span>− {{ i.discountAmount | money: i.currency }}</span></div> }
        @if (i.taxPercent > 0) { <div><span>{{ i.taxLabel }} ({{ i.taxPercent }}%)</span><span>{{ i.taxAmount | money: i.currency }}</span></div> }
        <div class="grand"><span>Total</span><span>{{ i.total | money: i.currency }}</span></div>
      </div>
      @if (i.status === 'CANCELLED') {
        <div class="alert-box mt"><app-icon name="alert" /><div>Cancelled by {{ i.cancelledByName }} on {{ i.cancelledAt | date: 'dd MMM yyyy, HH:mm' }}{{ i.cancelReason ? ': ' + i.cancelReason : '' }}. Stock was returned to inventory.</div></div>
      }
    </div>
  } @else {
    <div class="card invoice-paper"><div class="skel" style="height:28px;width:30%"></div><div class="skel" style="height:140px;margin-top:20px"></div></div>
  }`
})
export class InvoiceDetailComponent implements OnInit {
  id = input.required<string>();
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private cfm = inject(ConfirmService);
  auth = inject(AuthService);
  inv = signal<Invoice | null>(null);

  ngOnInit() { this.api.invoice(this.id()).subscribe({ next: i => this.inv.set(i), error: e => this.toast.err(e) }); }
  pdf(i: Invoice) { this.api.invoicePdf(i.id).subscribe(b => openBlob(b)); }
  async cancel(i: Invoice) {
    const reason = await this.cfm.prompt({ title: 'Cancel this invoice?', message: 'Stock will be returned to inventory.', label: 'Reason', placeholder: 'e.g. customer returned items', okText: 'Cancel invoice', danger: true });
    if (reason === null) return;
    this.api.cancelInvoice(i.id, reason).subscribe({
      next: r => { this.inv.set(r); this.toast.ok('Invoice cancelled, stock restored'); },
      error: e => this.toast.err(e)
    });
  }
}
