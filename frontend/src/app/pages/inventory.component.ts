import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { ConfirmService } from '../core/confirm.service';
import { MoneyPipe, typeColor } from '../core/format';
import { Movement, Product, SIZES, StockSummary } from '../core/models';
import { ToastService } from '../core/toast.service';
import { IconComponent } from '../shared/icon.component';

@Component({
  selector: 'app-inventory',
  imports: [FormsModule, RouterLink, MoneyPipe, DatePipe, IconComponent],
  template: `
  <div class="page-head">
    <div><h1>Inventory</h1><div class="sub">Stock per size. Red means a size has reached its low-stock threshold.@if (!auth.isAdmin()) { You can view stock and add new items.}</div></div>
    <div class="row">
      @if (auth.isAdmin()) { <a class="btn ghost" routerLink="/inventory/bulk"><app-icon name="upload" /> Bulk upload</a> }
      <a class="btn" routerLink="/inventory/new"><app-icon name="plus" /> Add item</a>
    </div>
  </div>

  @if (summary(); as s) {
    <div class="grid g4 mb">
      <div class="kpi"><span class="ico"><app-icon name="layers" /></span><div class="l">Products</div><div class="v">{{ s.products }}</div></div>
      <div class="kpi"><span class="ico c4"><app-icon name="box" /></span><div class="l">Units in stock</div><div class="v">{{ s.unitsInStock }}</div></div>
      <div class="kpi"><span class="ico c2"><app-icon name="trend" /></span><div class="l">Units sold (all time)</div><div class="v">{{ s.unitsSold }}</div></div>
      <div class="kpi" [class.alert]="s.lowStockProducts > 0"><span class="ico red"><app-icon name="alert" /></span><div class="l">Low stock items</div><div class="v">{{ s.lowStockProducts }}</div>
        @if (s.lowStockProducts > 0) { <div class="foot"><button class="btn soft sm" (click)="lowOnly = true; reset()">Show only these</button></div> }</div>
    </div>
  }

  <div class="toolbar">
    <div class="search"><app-icon name="search" /><input placeholder="Search name, SKU, brand, colour" [(ngModel)]="q" (ngModelChange)="search()" aria-label="Search" /></div>
    <button class="fchip" [class.on]="type === ''" (click)="type = ''; reset()">All</button>
    @for (t of auth.shop()?.productTypes ?? []; track t) { <button class="fchip" [class.on]="type === t" (click)="type = t; reset()">{{ t }}</button> }
    <span class="grow"></span>
    <label class="check red"><input type="checkbox" [(ngModel)]="lowOnly" (ngModelChange)="reset()" /> <app-icon name="alert" [size]="15" /> Low stock only</label>
  </div>

  <div class="table-wrap">
    <table class="t">
      <thead><tr>
        <th>SKU</th>
        <th class="sortable" (click)="sortBy('name')">Item {{ arrow('name') }}</th><th>Type</th>
        <th class="num sortable" (click)="sortBy('price')">Price {{ arrow('price') }}</th>
        @for (s of sizes; track s) { <th class="num">{{ s }}</th> }
        <th class="num sortable" (click)="sortBy('totalStock')">Left {{ arrow('totalStock') }}</th>
        <th class="num sortable" (click)="sortBy('totalSold')">Sold {{ arrow('totalSold') }}</th><th></th>
      </tr></thead>
      <tbody>
        @if (loading() && !items().length) {
          @for (n of [1,2,3,4,5,6]; track n) { <tr>@for (c of [1,2,3,4,5,6,7,8,9,10,11,12,13]; track c) { <td><div class="skel"></div></td> }</tr> }
        }
        @for (p of sorted(); track p.id) {
          <tr [class.low]="p.lowStock">
            <td class="nowrap muted">{{ p.sku }}</td>
            <td><strong>{{ p.name }}</strong>
              @if (p.brand || p.color) { <div class="muted" style="font-size:12px">{{ sub(p) }}</div> }</td>
            <td><span class="type-badge" [style.--tc]="color(p.type)">{{ p.type }}</span></td>
            <td class="num">{{ p.price | money }}</td>
            @for (s of sizes; track s) {
              <td class="num" [class.size-low]="p.lowSizes.includes(s)" [class.size-na]="p.stock[s] === undefined"><span class="pill">{{ p.stock[s] === undefined ? '–' : p.stock[s] }}</span></td>
            }
            <td class="num"><strong>{{ p.totalStock }}</strong>
              <div class="stockbar" [class.low]="p.lowStock"><i [style.width.%]="barPct(p)"></i></div></td>
            <td class="num">{{ p.totalSold }}</td>
            <td class="nowrap">
              @if (auth.isAdmin()) {
                <button class="icon-btn" (click)="openRestock(p)" aria-label="Restock" data-tip="Restock"><app-icon name="plus" /></button>
                <a class="icon-btn" [routerLink]="['/inventory', p.id, 'edit']" aria-label="Edit" data-tip="Edit"><app-icon name="edit" /></a>
              }
              <button class="icon-btn" (click)="openHistory(p)" aria-label="History" data-tip="History"><app-icon name="history" /></button>
              @if (auth.isAdmin()) { <button class="icon-btn danger" (click)="remove(p)" aria-label="Delete" data-tip="Delete"><app-icon name="trash" /></button> }
            </td>
          </tr>
        } @empty {
          @if (!loading()) {
            <tr><td colspan="13"><div class="empty-state"><span class="ill"><app-icon name="box" /></span><strong>No items found</strong>
              Add an item to get started.<div class="row" style="justify-content:center;margin-top:8px"><a class="btn sm" routerLink="/inventory/new">Add item</a>@if (auth.isAdmin()) { <a class="btn ghost sm" routerLink="/inventory/bulk">Bulk upload</a> }</div></div></td></tr>
          }
        }
      </tbody>
    </table>
  </div>
  <div class="pager">
    <span class="muted">{{ total() }} items</span>
    <button class="btn ghost sm" [disabled]="page() === 0" (click)="go(page() - 1)"><app-icon name="left" /> Prev</button>
    <span>Page {{ page() + 1 }} of {{ pages() }}</span>
    <button class="btn ghost sm" [disabled]="page() + 1 >= pages()" (click)="go(page() + 1)">Next <app-icon name="right" /></button>
  </div>

  @if (restock(); as p) {
    <div class="drawer-wrap" (click)="restock.set(null)"><form class="drawer" (click)="$event.stopPropagation()" (ngSubmit)="doRestock(p)">
      <div class="modal-head"><h2>Restock: {{ p.name }}</h2><button type="button" class="icon-btn" (click)="restock.set(null)" aria-label="Close"><app-icon name="x" /></button></div>
      <p class="muted">Current stock</p>
      <div class="row" style="margin-bottom:16px">@for (s of sizes; track s) { @if (p.stock[s] !== undefined) { <span class="pill" [class.low]="p.lowSizes.includes(s)">{{ s }}: {{ p.stock[s] }}</span> } }</div>
      <div class="grid g2">
        <label class="f">Size
          <select name="rsSize" [(ngModel)]="rsSize">@for (s of sizes; track s) { <option [value]="s">{{ s }} (now {{ p.stock[s] ?? 'not carried' }})</option> }</select></label>
        <label class="f">Quantity to add<input type="number" name="rsQty" min="1" [(ngModel)]="rsQty" /></label>
        <label class="f span-all">Note<input name="rsNote" [(ngModel)]="rsNote" maxlength="100" placeholder="e.g. supplier delivery" /></label>
      </div>
      <div class="row mt" style="justify-content:flex-end"><button type="button" class="btn ghost" (click)="restock.set(null)">Cancel</button><button class="btn" [disabled]="rsQty < 1">Add stock</button></div>
    </form></div>
  }

  @if (history(); as h) {
    <div class="drawer-wrap" (click)="history.set(null)"><div class="drawer wide" (click)="$event.stopPropagation()">
      <div class="modal-head"><h2>Stock history: {{ h.p.name }}</h2><button class="icon-btn" (click)="history.set(null)" aria-label="Close"><app-icon name="x" /></button></div>
      <div class="table-wrap" style="max-height:none"><table class="t">
        <thead><tr><th>When</th><th>Size</th><th>Type</th><th class="num">Change</th><th>Ref</th><th>By</th></tr></thead>
        <tbody>
          @for (m of h.rows; track m.id) {
            <tr><td class="nowrap">{{ m.createdAt | date: 'dd MMM yy, HH:mm' }}</td><td>{{ m.size }}</td><td>{{ m.type }}</td>
              <td class="num"><span class="badge" [class.red]="m.delta < 0" [class.green]="m.delta > 0">{{ m.delta > 0 ? '+' : '' }}{{ m.delta }}</span></td>
              <td>{{ m.reference }}</td><td>{{ m.userName }}</td></tr>
          } @empty { <tr><td colspan="6" class="empty">No movements yet</td></tr> }
        </tbody></table></div>
    </div></div>
  }`
})
export class InventoryComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private cfm = inject(ConfirmService);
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

  sortKey = signal<'name' | 'price' | 'totalStock' | 'totalSold' | ''>('');
  sortDir = signal<1 | -1>(1);
  sorted = computed(() => {
    const k = this.sortKey(), d = this.sortDir(), a = [...this.items()];
    if (!k) return a;
    return a.sort((x, y) => (k === 'name' ? x.name.localeCompare(y.name) : (x[k] as number) - (y[k] as number)) * d);
  });
  private maxLeft = computed(() => Math.max(1, ...this.items().map(p => p.totalStock)));
  color = typeColor;
  barPct(p: Product) { return (p.totalStock / this.maxLeft()) * 100; }
  sortBy(k: 'name' | 'price' | 'totalStock' | 'totalSold') {
    if (this.sortKey() === k) this.sortDir.set(this.sortDir() === 1 ? -1 : 1); else { this.sortKey.set(k); this.sortDir.set(1); }
  }
  arrow(k: string) { return this.sortKey() === k ? (this.sortDir() === 1 ? '▲' : '▼') : ''; }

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
  async remove(p: Product) {
    const ok = await this.cfm.confirm({ title: `Delete "${p.name}"?`, message: 'Past invoices keep their records. This cannot be undone.', okText: 'Delete', danger: true });
    if (!ok) return;
    this.api.deleteProduct(p.id).subscribe({ next: () => { this.toast.ok('Deleted'); this.load(); }, error: e => this.toast.err(e) });
  }
}
