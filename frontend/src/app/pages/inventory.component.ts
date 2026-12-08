import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { MoneyPipe } from '../core/format';
import { Movement, Product, SIZES, StockSummary } from '../core/models';
import { ToastService } from '../core/toast.service';

@Component({
  selector: 'app-inventory',
  imports: [FormsModule, RouterLink, MoneyPipe, DatePipe],
  template: `
  <div class="page-head">
    <div><h1>Inventory</h1><div class="muted">Stock per size. Red means a size has reached its low-stock threshold.</div></div>
    <div class="row">
      <a class="btn ghost" routerLink="/inventory/bulk">Bulk upload</a>
      <a class="btn" routerLink="/inventory/new">+ Add item</a>
    </div>
  </div>

  @if (summary(); as s) {
    <div class="grid g4 mb">
      <div class="kpi"><div class="l">Products</div><div class="v">{{ s.products }}</div></div>
      <div class="kpi"><div class="l">Units in stock</div><div class="v">{{ s.unitsInStock }}</div></div>
      <div class="kpi"><div class="l">Units sold (all time)</div><div class="v">{{ s.unitsSold }}</div></div>
      <div class="kpi" [class.alert]="s.lowStockProducts > 0"><div class="l">Low stock items</div><div class="v">{{ s.lowStockProducts }}</div></div>
    </div>
  }

  <div class="row mb">
    <input class="inline" style="max-width:280px" placeholder="Search name, SKU, brand, colour" [(ngModel)]="q" (ngModelChange)="search()" />
    <select class="inline" [(ngModel)]="type" (ngModelChange)="reset()">
      <option value="">All types</option>
      @for (t of auth.shop()?.productTypes ?? []; track t) { <option [value]="t">{{ t }}</option> }
    </select>
    <label class="row" style="gap:6px"><input type="checkbox" [(ngModel)]="lowOnly" (ngModelChange)="reset()" /> Low stock only</label>
  </div>

  <div class="table-wrap">
    <table class="t">
      <thead><tr>
        <th>SKU</th><th>Item</th><th>Type</th><th class="num">Price</th>
        @for (s of sizes; track s) { <th class="num">{{ s }}</th> }
        <th class="num">Left</th><th class="num">Sold</th><th></th>
      </tr></thead>
      <tbody>
        @for (p of items(); track p.id) {
          <tr [class.low]="p.lowStock">
            <td class="nowrap">{{ p.sku }}</td>
            <td><strong>{{ p.name }}</strong>
              @if (p.brand || p.color) { <div class="muted">{{ sub(p) }}</div> }</td>
            <td>{{ p.type }}</td>
            <td class="num">{{ p.price | money }}</td>
            @for (s of sizes; track s) {
              <td class="num" [class.size-low]="p.lowSizes.includes(s)" [class.size-na]="p.stock[s] === undefined">
                {{ p.stock[s] === undefined ? '–' : p.stock[s] }}
              </td>
            }
            <td class="num"><strong>{{ p.totalStock }}</strong></td>
            <td class="num">{{ p.totalSold }}</td>
            <td class="nowrap">
              <button class="btn ghost sm" (click)="openRestock(p)">Restock</button>
              <a class="btn ghost sm" [routerLink]="['/inventory', p.id, 'edit']">Edit</a>
              <button class="btn ghost sm" (click)="openHistory(p)">History</button>
              @if (auth.isAdmin()) { <button class="btn danger ghost sm" (click)="remove(p)">Delete</button> }
            </td>
          </tr>
        } @empty {
          <tr><td colspan="13" class="empty">{{ loading() ? 'Loading…' : 'No items found. Add an item or use bulk upload.' }}</td></tr>
        }
      </tbody>
    </table>
  </div>
  <div class="pager">
    <span class="muted">{{ total() }} items</span>
    <button class="btn ghost sm" [disabled]="page() === 0" (click)="go(page() - 1)">Prev</button>
    <span>Page {{ page() + 1 }} of {{ pages() }}</span>
    <button class="btn ghost sm" [disabled]="page() + 1 >= pages()" (click)="go(page() + 1)">Next</button>
  </div>

  @if (restock(); as p) {
    <div class="overlay" (click)="restock.set(null)"><div class="modal" (click)="$event.stopPropagation()">
      <div class="modal-head"><h2>Restock: {{ p.name }}</h2><button class="btn ghost sm" (click)="restock.set(null)">✕</button></div>
      <div class="grid g2">
        <label class="f">Size
          <select [(ngModel)]="rsSize">@for (s of sizes; track s) { <option [value]="s">{{ s }} (now {{ p.stock[s] ?? 'not carried' }})</option> }</select></label>
        <label class="f">Quantity to add<input type="number" min="1" [(ngModel)]="rsQty" /></label>
        <label class="f" style="grid-column:1/-1">Note<input [(ngModel)]="rsNote" maxlength="100" placeholder="e.g. supplier delivery" /></label>
      </div>
      <div class="row mt" style="justify-content:flex-end"><button class="btn" [disabled]="rsQty < 1" (click)="doRestock(p)">Add stock</button></div>
    </div></div>
  }

  @if (history(); as h) {
    <div class="overlay" (click)="history.set(null)"><div class="modal wide" (click)="$event.stopPropagation()">
      <div class="modal-head"><h2>Stock history: {{ h.p.name }}</h2><button class="btn ghost sm" (click)="history.set(null)">✕</button></div>
      <div class="table-wrap"><table class="t">
        <thead><tr><th>When</th><th>Size</th><th>Type</th><th class="num">Change</th><th>Ref</th><th>By</th></tr></thead>
        <tbody>
          @for (m of h.rows; track m.id) {
            <tr><td class="nowrap">{{ m.createdAt | date: 'dd MMM yy, HH:mm' }}</td><td>{{ m.size }}</td><td>{{ m.type }}</td>
              <td class="num" [style.color]="m.delta < 0 ? 'var(--red)' : 'var(--green)'">{{ m.delta > 0 ? '+' : '' }}{{ m.delta }}</td>
              <td>{{ m.reference }}</td><td>{{ m.userName }}</td></tr>
          } @empty { <tr><td colspan="6" class="empty">No movements yet</td></tr> }
        </tbody></table></div>
    </div></div>
  }`
})
export class InventoryComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  auth = inject(AuthService);
  sizes = SIZES;

  items = signal<Product[]>([]);
  total = signal(0);
  page = signal(0);
  pages = signal(1);
  loading = signal(false);
  summary = signal<StockSummary | null>(null);
  q = ''; type = ''; lowOnly = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private readonly size = 20;

  restock = signal<Product | null>(null);
  rsSize = 'M'; rsQty = 1; rsNote = '';
  history = signal<{ p: Product; rows: Movement[] } | null>(null);

  ngOnInit() { this.load(); }
  sub(p: Product) { return [p.brand, p.color].filter(x => !!x).join(' · '); }

  search() { clearTimeout(this.timer); this.timer = setTimeout(() => this.reset(), 300); }
  reset() { this.page.set(0); this.load(); }
  go(p: number) { this.page.set(p); this.load(); }

  load() {
    this.loading.set(true);
    this.api.productSummary().subscribe(s => this.summary.set(s));
    this.api.products({ q: this.q, type: this.type, lowStock: this.lowOnly || undefined, page: this.page(), size: this.size }).subscribe({
      next: r => { this.items.set(r.items); this.total.set(r.total); this.pages.set(Math.max(1, Math.ceil(r.total / this.size))); this.loading.set(false); },
      error: e => { this.loading.set(false); this.toast.err(e); }
    });
  }

  openRestock(p: Product) { this.rsSize = Object.keys(p.stock)[0] ?? 'M'; this.rsQty = 1; this.rsNote = ''; this.restock.set(p); }
  doRestock(p: Product) {
    this.api.restock(p.id, this.rsSize, this.rsQty, this.rsNote).subscribe({
      next: () => { this.toast.ok('Stock added'); this.restock.set(null); this.load(); },
      error: e => this.toast.err(e)
    });
  }
  openHistory(p: Product) { this.api.movements(p.id).subscribe(rows => this.history.set({ p, rows })); }
  remove(p: Product) {
    if (!confirm(`Delete "${p.name}"? Past invoices keep their records.`)) return;
    this.api.deleteProduct(p.id).subscribe({ next: () => { this.toast.ok('Deleted'); this.load(); }, error: e => this.toast.err(e) });
  }
}
