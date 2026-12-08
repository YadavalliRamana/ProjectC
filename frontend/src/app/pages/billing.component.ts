import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { MoneyPipe, openBlob } from '../core/format';
import { CreateInvoice, DiscountType, Invoice, PaymentMode, Product, SIZES } from '../core/models';
import { ToastService } from '../core/toast.service';

interface Line { product: Product; size: string; qty: number; }

@Component({
  selector: 'app-billing',
  imports: [FormsModule, MoneyPipe, RouterLink],
  template: `
  <div class="page-head"><div><h1>New bill</h1><div class="muted">Search an item, tap a size to add it, then generate the invoice. Stock updates automatically.</div></div></div>
  <div class="pos">
    <section>
      <input placeholder="Search by name, SKU, brand or colour…" [(ngModel)]="q" (ngModelChange)="search()" autofocus />
      <div class="grid g2 mt">
        @for (p of results(); track p.id) {
          <div class="prod-card" [class.low]="p.lowStock">
            <div class="row" style="justify-content:space-between;align-items:flex-start">
              <div><strong>{{ p.name }}</strong><div class="muted">{{ p.sku }} · {{ p.type }}{{ p.color ? ' · ' + p.color : '' }}</div></div>
              <strong>{{ p.price | money }}</strong>
            </div>
            <div class="row mt" style="gap:6px">
              @for (s of sizes; track s) {
                @if (p.stock[s] !== undefined) {
                  <button class="size-btn" [class.low]="p.lowSizes.includes(s)" [disabled]="available(p, s) <= 0" (click)="add(p, s)"
                          [title]="available(p, s) + ' available'">{{ s }} <small>({{ available(p, s) }})</small></button>
                }
              }
            </div>
          </div>
        } @empty { <div class="empty" style="grid-column:1/-1">{{ searching() ? 'Searching…' : 'No items match.' }}</div> }
      </div>
    </section>

    <aside class="card">
      <h2>Bill</h2>
      @for (l of cart(); track l.product.id + l.size; let i = $index) {
        <div class="cart-line">
          <div><strong>{{ l.product.name }}</strong> <span class="badge">{{ l.size }}</span>
            <div class="muted">{{ l.product.price | money }} each</div></div>
          <div class="right"><strong>{{ l.product.price * l.qty | money }}</strong></div>
          <div class="stepper">
            <button type="button" (click)="change(i, -1)">−</button>
            <input type="number" min="1" [ngModel]="l.qty" (ngModelChange)="setQty(i, $event)" />
            <button type="button" (click)="change(i, 1)">+</button>
          </div>
          <div class="right"><button class="btn danger ghost sm" (click)="remove(i)">Remove</button></div>
        </div>
      } @empty { <div class="empty">Cart is empty</div> }

      <div class="grid mt">
        <div class="grid g2">
          <label class="f">Customer name<input [(ngModel)]="customerName" maxlength="80" /></label>
          <label class="f">Phone<input [(ngModel)]="customerPhone" maxlength="20" /></label>
        </div>
        <div class="grid g2">
          <label class="f">Discount
            <select [(ngModel)]="discountType"><option value="NONE">None</option><option value="PERCENT">Percent (%)</option><option value="AMOUNT">Amount</option></select></label>
          <label class="f">Value<input type="number" min="0" [(ngModel)]="discountValue" [disabled]="discountType === 'NONE'" /></label>
        </div>
        <label class="f">Payment
          <select [(ngModel)]="payment"><option value="CASH">Cash</option><option value="UPI">UPI</option><option value="CARD">Card</option><option value="OTHER">Other</option></select></label>
      </div>

      <div class="totals mt">
        <div><span>Subtotal</span><span>{{ subTotal() | money }}</span></div>
        @if (discount() > 0) { <div><span>Discount</span><span>− {{ discount() | money }}</span></div> }
        @if (taxPct() > 0) { <div><span>{{ auth.shop()?.taxLabel }} ({{ taxPct() }}%)</span><span>{{ tax() | money }}</span></div> }
        <div class="grand"><span>Total</span><span>{{ total() | money }}</span></div>
      </div>
      @if (error()) { <div class="err-text mt">{{ error() }}</div> }
      <button class="btn lg mt" style="width:100%" [disabled]="!cart().length || busy()" (click)="submit()">{{ busy() ? 'Generating…' : 'Generate invoice' }}</button>
    </aside>
  </div>

  @if (done(); as inv) {
    <div class="overlay"><div class="modal">
      <h2>Invoice {{ inv.number }} created ✓</h2>
      <p>Total <strong>{{ inv.total | money: inv.currency }}</strong> · {{ inv.paymentMode }}</p>
      <div class="row">
        <button class="btn" (click)="pdf(inv)">Print / view PDF</button>
        <a class="btn ghost" [routerLink]="['/invoices', inv.id]">Open invoice</a>
        <button class="btn ghost" (click)="done.set(null)">New bill</button>
      </div>
    </div></div>
  }`
})
export class BillingComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  auth = inject(AuthService);
  sizes = SIZES;
  q = '';
  results = signal<Product[]>([]);
  searching = signal(false);
  cart = signal<Line[]>([]);
  customerName = ''; customerPhone = '';
  discountType: DiscountType = 'NONE'; discountValue = 0;
  payment: PaymentMode = 'CASH';
  busy = signal(false);
  error = signal('');
  done = signal<Invoice | null>(null);
  private timer: ReturnType<typeof setTimeout> | undefined;

  // plain methods (not computed signals): discount fields are ngModel-bound properties
  taxPct() { return Number(this.auth.shop()?.taxPercent ?? 0); }
  subTotal() { return this.cart().reduce((a, l) => a + l.product.price * l.qty, 0); }
  discount() { return this.calcDiscount(); }
  tax() { return (this.subTotal() - this.discount()) * this.taxPct() / 100; }
  total() { return this.subTotal() - this.discount() + this.tax(); }

  ngOnInit() { this.load(); }
  search() { clearTimeout(this.timer); this.timer = setTimeout(() => this.load(), 250); }
  load() {
    this.searching.set(true);
    this.api.products({ q: this.q, size: 12 }).subscribe({
      next: r => { this.results.set(r.items); this.searching.set(false); },
      error: e => { this.searching.set(false); this.toast.err(e); }
    });
  }

  inCart(p: Product, s: string) { return this.cart().find(l => l.product.id === p.id && l.size === s)?.qty ?? 0; }
  available(p: Product, s: string) { return (p.stock[s] ?? 0) - this.inCart(p, s); }

  add(p: Product, s: string) {
    if (this.available(p, s) <= 0) return;
    const c = [...this.cart()];
    const i = c.findIndex(l => l.product.id === p.id && l.size === s);
    if (i >= 0) c[i] = { ...c[i], qty: c[i].qty + 1 }; else c.push({ product: p, size: s, qty: 1 });
    this.cart.set(c);
  }
  change(i: number, d: number) { this.setQty(i, this.cart()[i].qty + d); }
  setQty(i: number, v: number) {
    const c = [...this.cart()];
    const max = c[i].product.stock[c[i].size] ?? 0;
    const q = Math.max(1, Math.min(Math.floor(Number(v) || 1), max));
    c[i] = { ...c[i], qty: q };
    this.cart.set(c);
  }
  remove(i: number) { this.cart.set(this.cart().filter((_, j) => j !== i)); }

  private calcDiscount() {
    const sub = this.subTotal(); const v = Number(this.discountValue) || 0;
    if (this.discountType === 'PERCENT') return Math.min(sub, sub * Math.min(v, 100) / 100);
    if (this.discountType === 'AMOUNT') return Math.min(sub, v);
    return 0;
  }

  submit() {
    this.error.set(''); this.busy.set(true);
    const body: CreateInvoice = {
      customerName: this.customerName || undefined, customerPhone: this.customerPhone || undefined,
      items: this.cart().map(l => ({ productId: l.product.id, size: l.size, quantity: l.qty })),
      discountType: this.discountType, discountValue: this.discountType === 'NONE' ? 0 : Number(this.discountValue) || 0,
      paymentMode: this.payment
    };
    this.api.createInvoice(body).subscribe({
      next: inv => {
        this.busy.set(false); this.done.set(inv);
        this.cart.set([]); this.customerName = ''; this.customerPhone = ''; this.discountType = 'NONE'; this.discountValue = 0;
        this.load(); // refresh stock numbers
      },
      error: e => { this.busy.set(false); this.error.set(ToastService.message(e)); this.load(); }
    });
  }

  pdf(inv: Invoice) { this.api.invoicePdf(inv.id).subscribe(b => openBlob(b)); }
}
