import { Component, computed, ElementRef, HostListener, inject, OnInit, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { MoneyPipe, openBlob, typeColor, typeIcon } from '../core/format';
import { CreateInvoice, DiscountType, Invoice, PaymentMode, Product, SIZES } from '../core/models';
import { ToastService } from '../core/toast.service';
import { IconComponent } from '../shared/icon.component';

interface Line { product: Product; size: string; qty: number; }

@Component({
  selector: 'app-billing',
  imports: [FormsModule, MoneyPipe, RouterLink, IconComponent],
  template: `
  <div class="page-head"><div><h1>New bill</h1><div class="sub">Search an item, tap a size to add it, then generate the invoice. Stock updates automatically. Press <kbd>/</kbd> to search.</div></div></div>
  <div class="pos">
    <section>
      <div class="toolbar">
        <div class="search" style="max-width:none"><app-icon name="search" /><input #sb placeholder="Search by name, SKU, brand or colour…" [(ngModel)]="q" (ngModelChange)="search()" aria-label="Search items" /></div>
      </div>
      <div class="row mb" style="gap:8px">
        <button class="fchip" [class.on]="type() === ''" (click)="setType('')">All</button>
        @for (t of auth.shop()?.productTypes ?? []; track t) { <button class="fchip" [class.on]="type() === t" (click)="setType(t)">{{ t }}</button> }
      </div>
      <div class="grid g2">
        @for (p of results(); track p.id; let i = $index) {
          <div class="prod-card" [class.low]="p.lowStock" [style.--tc]="color(p.type)" [style.animation-delay.ms]="i * 25">
            <div class="row" style="justify-content:space-between;align-items:flex-start;flex-wrap:nowrap;gap:12px">
              <div class="row" style="flex-wrap:nowrap;gap:12px;min-width:0">
                <span class="swatch"><app-icon [name]="icon(p.type)" /></span>
                <div style="min-width:0"><strong>{{ p.name }}</strong><div class="muted" style="font-size:12px">{{ p.sku }} · {{ p.type }}{{ p.color ? ' · ' + p.color : '' }}</div></div>
              </div>
              <span class="price">{{ p.price | money }}</span>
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
        } @empty {
          <div class="empty-state" style="grid-column:1/-1">
            @if (searching()) { <div class="skel" style="width:60%;height:60px"></div> }
            @else { <span class="ill"><app-icon name="search" /></span><strong>No items match</strong>Try a different search or type filter. }
          </div>
        }
      </div>
    </section>

    <aside class="card pos-cart" id="cart">
      <div class="cart-head"><h2 style="margin:0">Bill</h2>
        <span class="badge blue">{{ cartCount() }} item{{ cartCount() === 1 ? '' : 's' }}</span></div>
      <div class="cart-body">
        @for (l of cart(); track l.product.id + l.size; let i = $index) {
          <div class="cart-line">
            <div><strong>{{ l.product.name }}</strong> <span class="badge">{{ l.size }}</span>
              <div class="muted" style="font-size:12px">{{ l.product.price | money }} each</div></div>
            <div class="right"><strong>{{ l.product.price * l.qty | money }}</strong></div>
            <div class="stepper">
              <button type="button" (click)="change(i, -1)" aria-label="Decrease">−</button>
              <input type="number" min="1" [ngModel]="l.qty" (ngModelChange)="setQty(i, $event)" aria-label="Quantity" />
              <button type="button" (click)="change(i, 1)" aria-label="Increase">+</button>
            </div>
            <div class="right"><button class="icon-btn danger" (click)="remove(i)" aria-label="Remove" data-tip="Remove"><app-icon name="trash" /></button></div>
          </div>
        } @empty { <div class="empty-state"><span class="ill"><app-icon name="cart" /></span><strong>Cart is empty</strong>Tap a size on any item to add it.</div> }
      </div>

      <div class="cart-foot">
        <div class="grid" style="gap:12px">
          <div class="grid g2" style="gap:10px">
            <label class="f">Customer name<input [(ngModel)]="customerName" maxlength="80" placeholder="Walk-in" /></label>
            <label class="f">Phone<input [(ngModel)]="customerPhone" maxlength="20" /></label>
          </div>
          <div class="grid g2" style="gap:10px">
            <label class="f">Discount
              <select [(ngModel)]="discountType"><option value="NONE">None</option><option value="PERCENT">Percent (%)</option><option value="AMOUNT">Amount</option></select></label>
            <label class="f">Value<input type="number" min="0" [(ngModel)]="discountValue" [disabled]="discountType === 'NONE'" /></label>
          </div>
          <div class="f" style="font-weight:600;font-size:12.5px;gap:6px;display:flex;flex-direction:column">Payment
            <div class="pay">
              @for (m of modes; track m.v) { <button type="button" [class.on]="payment === m.v" (click)="payment = m.v"><app-icon [name]="m.i" />{{ m.l }}</button> }
            </div></div>
        </div>
        <div class="totals mt">
          <div><span>Subtotal</span><span>{{ subTotal() | money }}</span></div>
          @if (discount() > 0) { <div><span>Discount</span><span>− {{ discount() | money }}</span></div> }
          @if (taxPct() > 0) { <div><span>{{ auth.shop()?.taxLabel }} ({{ taxPct() }}%)</span><span>{{ tax() | money }}</span></div> }
          <div class="grand"><span>Total</span><span>{{ total() | money }}</span></div>
        </div>
        @if (error()) { <div class="alert-box mt"><app-icon name="alert" />{{ error() }}</div> }
        <button class="btn lg block mt" [disabled]="!cart().length || busy()" (click)="submit()">{{ busy() ? 'Generating…' : 'Generate invoice' }}</button>
      </div>
    </aside>
  </div>

  @if (cart().length) {
    <button class="cart-fab" (click)="toCart()"><span>{{ cartCount() }} item{{ cartCount() === 1 ? '' : 's' }} in bill</span><span>{{ total() | money }} →</span></button>
  }

  @if (done(); as inv) {
    <div class="overlay"><div class="modal sm center">
      <div class="success-ring"><svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></div>
      <h2 style="font-size:19px">Invoice {{ inv.number }} created</h2>
      <p class="muted">Total <strong style="color:var(--text)">{{ inv.total | money: inv.currency }}</strong> · {{ inv.paymentMode }}</p>
      <div class="grid" style="gap:8px;margin-top:18px">
        <button class="btn" (click)="pdf(inv)"><app-icon name="print" /> Print / view PDF</button>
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
  type = signal('');
  color = typeColor;
  icon = typeIcon;
  modes: { v: PaymentMode; l: string; i: string }[] = [{ v: 'CASH', l: 'Cash', i: 'cash' }, { v: 'UPI', l: 'UPI', i: 'phone' }, { v: 'CARD', l: 'Card', i: 'card' }, { v: 'OTHER', l: 'Other', i: 'dots' }];
  private sb = viewChild<ElementRef<HTMLInputElement>>('sb');
  cartCount = computed(() => this.cart().reduce((a, l) => a + l.qty, 0));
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
  toCart() { document.getElementById('cart')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  setType(t: string) { this.type.set(t); this.load(); }
  @HostListener('document:keydown', ['$event'])
  slash(e: KeyboardEvent) {
    const el = e.target as HTMLElement;
    if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)) { e.preventDefault(); this.sb()?.nativeElement.focus(); }
  }
  search() { clearTimeout(this.timer); this.timer = setTimeout(() => this.load(), 250); }
  load() {
    this.searching.set(true);
    this.api.products({ q: this.q, type: this.type(), size: 12 }).subscribe({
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
