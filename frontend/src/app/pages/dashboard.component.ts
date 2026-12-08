import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { downloadBlob, MoneyPipe, today } from '../core/format';
import { SalesReport, SIZES, StockRow } from '../core/models';
import { ToastService } from '../core/toast.service';
import { Bar, BarChartComponent } from '../shared/bar-chart.component';

type Period = 'DAY' | 'WEEK' | 'MONTH' | 'YEAR' | 'CUSTOM';

@Component({
  selector: 'app-dashboard',
  imports: [FormsModule, RouterLink, MoneyPipe, BarChartComponent],
  template: `
  <div class="page-head">
    <div><h1>Dashboard</h1><div class="muted">Sales and stock reports for {{ auth.shop()?.shopName }}</div></div>
    <div class="tabs">
      <button [class.on]="tab() === 'sales'" (click)="tab.set('sales')">Sales</button>
      <button [class.on]="tab() === 'stock'" (click)="openStock()">Stock</button>
    </div>
  </div>

  @if (tab() === 'sales') {
    <div class="card mb">
      <div class="row">
        <div class="tabs">
          @for (p of periods; track p.v) { <button [class.on]="period === p.v" (click)="setPeriod(p.v)">{{ p.l }}</button> }
        </div>
        @if (period === 'CUSTOM') {
          <label class="row" style="gap:6px">From <input class="inline" type="date" [(ngModel)]="from" [max]="to || todayStr" /></label>
          <label class="row" style="gap:6px">To <input class="inline" type="date" [(ngModel)]="to" [min]="from" [max]="todayStr" /></label>
          <button class="btn sm" (click)="loadSales()">Apply</button>
        } @else {
          <label class="row" style="gap:6px">{{ anchorLabel() }} <input class="inline" type="date" [(ngModel)]="date" (ngModelChange)="loadSales()" [max]="todayStr" /></label>
        }
        <span class="grow"></span>
        @if (report(); as r) { <span class="muted">{{ r.from }} → {{ r.to }}</span> }
        <button class="btn ghost sm" (click)="exportSales()">Export Excel</button>
      </div>
    </div>

    @if (report(); as r) {
      <div class="grid g4 mb">
        <div class="kpi"><div class="l">Total sales</div><div class="v">{{ r.summary.totalSales | money: r.currency }}</div></div>
        <div class="kpi"><div class="l">Items sold</div><div class="v">{{ r.summary.unitsSold }}</div></div>
        <div class="kpi"><div class="l">Invoices</div><div class="v">{{ r.summary.invoices }}</div>
          @if (r.summary.cancelledInvoices) { <div class="muted">{{ r.summary.cancelledInvoices }} cancelled</div> }</div>
        <div class="kpi"><div class="l">Average bill</div><div class="v">{{ r.summary.avgBill | money: r.currency }}</div></div>
      </div>

      <div class="grid g2 mb" style="grid-template-columns:2fr 1fr">
        <div class="card"><h2>Sales trend ({{ r.bucket === 'DAY' ? 'by day' : r.bucket === 'MONTH' ? 'by month' : 'by year' }})</h2>
          <app-bar-chart [bars]="trendBars()" /></div>
        <div class="card"><h2>Items sold by size</h2>
          @for (s of r.bySize; track s.size) {
            <div class="hbar"><span class="name">{{ s.size }}</span><div class="track"><div class="fill" [style.width.%]="sizePct(s.units)"></div></div><span class="val">{{ s.units }}</span></div>
          }</div>
      </div>

      <div class="grid g2 mb">
        <div class="card"><h2>Top selling items</h2>
          <table class="t"><thead><tr><th>Item</th><th class="num">Units</th><th class="num">Sales</th></tr></thead>
            <tbody>@for (p of r.topProducts; track p.productId) {
              <tr><td>{{ p.name }}<div class="muted">{{ p.sku }} · {{ p.type }}</div></td><td class="num">{{ p.units }}</td><td class="num">{{ p.sales | money: r.currency }}</td></tr>
            } @empty { <tr><td colspan="3" class="empty">No sales in this period</td></tr> }</tbody></table></div>
        <div class="grid" style="align-content:start">
          <div class="card"><h2>By type</h2>
            <table class="t"><thead><tr><th>Type</th><th class="num">Units</th><th class="num">Sales</th></tr></thead>
              <tbody>@for (t of r.byType; track t.type) { <tr><td>{{ t.type }}</td><td class="num">{{ t.units }}</td><td class="num">{{ t.sales | money: r.currency }}</td></tr> }
                @empty { <tr><td colspan="3" class="empty">–</td></tr> }</tbody></table></div>
          <div class="card"><h2>By payment mode</h2>
            <table class="t"><thead><tr><th>Mode</th><th class="num">Invoices</th><th class="num">Sales</th></tr></thead>
              <tbody>@for (t of r.byPayment; track t.mode) { <tr><td>{{ t.mode }}</td><td class="num">{{ t.invoices }}</td><td class="num">{{ t.sales | money: r.currency }}</td></tr> }
                @empty { <tr><td colspan="3" class="empty">–</td></tr> }</tbody></table></div>
        </div>
      </div>
    } @else if (loading()) { <div class="empty">Loading…</div> }
  }

  @if (tab() === 'stock') {
    <div class="row mb">
      <select class="inline" [(ngModel)]="stType" (ngModelChange)="loadStock()">
        <option value="">All types</option>@for (t of auth.shop()?.productTypes ?? []; track t) { <option [value]="t">{{ t }}</option> }</select>
      <label class="row" style="gap:6px"><input type="checkbox" [(ngModel)]="stLow" (ngModelChange)="loadStock()" /> Low stock only</label>
      <span class="grow"></span>
      <button class="btn ghost sm" (click)="exportStock()">Export Excel</button>
    </div>
    <div class="table-wrap"><table class="t">
      <thead><tr><th>SKU</th><th>Item</th><th>Type</th><th class="num">Total stocked</th><th class="num">Sold</th><th class="num">Remaining</th>
        @for (s of sizes; track s) { <th class="num">{{ s }}</th> }</tr></thead>
      <tbody>@for (r of stockRows(); track r.id) {
        <tr [class.low]="r.lowStock"><td>{{ r.sku }}</td><td>{{ r.name }}</td><td>{{ r.type }}</td>
          <td class="num">{{ r.stocked }}</td><td class="num">{{ r.sold }}</td><td class="num"><strong>{{ r.remaining }}</strong></td>
          @for (s of sizes; track s) {
            <td class="num" [class.size-low]="r.stock[s] !== undefined && r.stock[s] <= r.lowStockThreshold" [class.size-na]="r.stock[s] === undefined">{{ r.stock[s] ?? '–' }}</td>
          }</tr>
      } @empty { <tr><td colspan="9" class="empty">Nothing to show</td></tr> }</tbody></table></div>
    <p class="muted mt">Total stocked = remaining + sold. <a routerLink="/inventory">Manage inventory</a></p>
  }`
})
export class DashboardComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  auth = inject(AuthService);
  sizes = SIZES;
  periods: { v: Period; l: string }[] = [{ v: 'DAY', l: 'Daily' }, { v: 'WEEK', l: 'Weekly' }, { v: 'MONTH', l: 'Monthly' }, { v: 'YEAR', l: 'Yearly' }, { v: 'CUSTOM', l: 'Custom range' }];
  todayStr = today();
  tab = signal<'sales' | 'stock'>('sales');
  period: Period = 'DAY';
  date = today(); from = today(); to = today();
  report = signal<SalesReport | null>(null);
  loading = signal(false);
  stType = ''; stLow = false;
  stockRows = signal<StockRow[]>([]);

  trendBars = computed<Bar[]>(() => (this.report()?.trend ?? []).map(t => ({
    label: t.label, value: t.sales, tip: `${t.label}: ${t.invoices} invoices, ${t.units} items, ${t.sales.toFixed(2)}`
  })));
  private maxSize = computed(() => Math.max(1, ...(this.report()?.bySize ?? []).map(s => s.units)));

  ngOnInit() { this.loadSales(); }

  anchorLabel() { return { DAY: 'Date', WEEK: 'Week of', MONTH: 'Month of', YEAR: 'Year of', CUSTOM: '' }[this.period]; }
  sizePct(u: number) { return (u / this.maxSize()) * 100; }
  setPeriod(p: Period) { this.period = p; this.loadSales(); }

  private query() {
    return this.period === 'CUSTOM' ? { period: 'CUSTOM', from: this.from, to: this.to } : { period: this.period, date: this.date };
  }

  loadSales() {
    if (this.period === 'CUSTOM' && (!this.from || !this.to || this.to < this.from)) { this.toast.err(null, 'Choose a valid from/to range'); return; }
    this.loading.set(true);
    this.api.sales(this.query()).subscribe({
      next: r => { this.report.set(r); this.loading.set(false); },
      error: e => { this.loading.set(false); this.toast.err(e); }
    });
  }
  exportSales() { this.api.salesExport(this.query()).subscribe(b => downloadBlob(b, 'sales-report.xlsx')); }

  openStock() { this.tab.set('stock'); this.loadStock(); }
  loadStock() { this.api.stockReport({ type: this.stType, lowOnly: this.stLow }).subscribe({ next: r => this.stockRows.set(r), error: e => this.toast.err(e) }); }
  exportStock() { this.api.stockExport({ type: this.stType, lowOnly: this.stLow }).subscribe(b => downloadBlob(b, 'stock-report.xlsx')); }
}
