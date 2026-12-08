import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { downloadBlob, MoneyPipe, today } from '../core/format';
import { Invoice, SalesReport, SIZES, StockRow } from '../core/models';
import { ToastService } from '../core/toast.service';
import { Bar, BarChartComponent } from '../shared/bar-chart.component';
import { DonutChartComponent, Slice } from '../shared/donut-chart.component';
import { IconComponent } from '../shared/icon.component';

type Period = 'DAY' | 'WEEK' | 'MONTH' | 'YEAR' | 'CUSTOM';

@Component({
  selector: 'app-dashboard',
  imports: [FormsModule, RouterLink, DatePipe, MoneyPipe, BarChartComponent, DonutChartComponent, IconComponent],
  template: `
  <div class="page-head">
    <div><h1>{{ auth.isAdmin() ? 'Dashboard' : 'My dashboard' }}</h1>
      <div class="sub">@if (auth.isAdmin()) { Sales and stock reports for {{ auth.shop()?.shopName }} } @else { Your own sales at {{ auth.shop()?.shopName }}, {{ auth.user()?.name }} }</div></div>
    @if (auth.isAdmin()) { <div class="seg">
      <button [class.on]="tab() === 'sales'" (click)="tab.set('sales')"><app-icon name="trend" /> Sales</button>
      <button [class.on]="tab() === 'stock'" (click)="openStock()"><app-icon name="box" /> Stock</button>
    </div> }
  </div>

  @if (tab() === 'sales') {
    <div class="card mb" style="padding:14px 16px">
      <div class="row">
        <div class="seg">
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
        @if (report(); as r) { <span class="badge blue">{{ r.from }} → {{ r.to }}</span> }
        @if (auth.isAdmin()) { <button class="btn ghost sm" (click)="exportSales()"><app-icon name="download" /> Export Excel</button> }
      </div>
    </div>

    @if (report(); as r) {
      <div class="grid g4 mb">
        <div class="kpi"><span class="ico"><app-icon name="wallet" /></span><div class="l">Total sales</div><div class="v">{{ r.summary.totalSales | money: r.currency }}</div>
          <div class="foot">@if (dl(r.summary.totalSales, prev()?.summary?.totalSales); as d) { <span class="delta" [class.up]="d.dir === 'up'" [class.down]="d.dir === 'down'" [class.flat]="d.dir === 'flat'">{{ d.text }}</span> vs previous }</div></div>
        <div class="kpi"><span class="ico c2"><app-icon name="shirt" /></span><div class="l">Items sold</div><div class="v">{{ r.summary.unitsSold }}</div>
          <div class="foot">@if (dl(r.summary.unitsSold, prev()?.summary?.unitsSold); as d) { <span class="delta" [class.up]="d.dir === 'up'" [class.down]="d.dir === 'down'" [class.flat]="d.dir === 'flat'">{{ d.text }}</span> vs previous }</div></div>
        <div class="kpi"><span class="ico c3"><app-icon name="receipt" /></span><div class="l">Invoices</div><div class="v">{{ r.summary.invoices }}</div>
          <div class="foot">@if (r.summary.cancelledInvoices) { {{ r.summary.cancelledInvoices }} cancelled }
          @else { @if (dl(r.summary.invoices, prev()?.summary?.invoices); as d) { <span class="delta" [class.up]="d.dir === 'up'" [class.down]="d.dir === 'down'" [class.flat]="d.dir === 'flat'">{{ d.text }}</span> vs previous } }</div></div>
        <div class="kpi"><span class="ico c4"><app-icon name="zap" /></span><div class="l">Average bill</div><div class="v">{{ r.summary.avgBill | money: r.currency }}</div>
          <div class="foot">@if (dl(r.summary.avgBill, prev()?.summary?.avgBill); as d) { <span class="delta" [class.up]="d.dir === 'up'" [class.down]="d.dir === 'down'" [class.flat]="d.dir === 'flat'">{{ d.text }}</span> vs previous }</div></div>
      </div>

      <div class="split-2-1 mb">
        <div class="card"><div class="card-head"><h2>Sales trend <span class="muted" style="font-weight:500">({{ r.bucket === 'DAY' ? 'by day' : r.bucket === 'MONTH' ? 'by month' : 'by year' }})</span></h2>
          @if (peak(); as pk) { <span class="badge amber dot">Peak: {{ pk }}</span> }</div>
          <app-bar-chart [bars]="trendBars()" /></div>
        <div class="card"><div class="card-head"><h2>Payment modes</h2></div>
          <app-donut-chart [slices]="paySlices()" centerLabel="sales" /></div>
      </div>

      <div class="grid g2 mb">
        <div class="card pad0"><div class="card-head" style="padding:18px 20px 0"><h2>Top selling items</h2></div>
          <table class="t"><thead><tr><th>#</th><th>Item</th><th class="num">Units</th><th class="num">Sales</th></tr></thead>
            <tbody>@for (p of r.topProducts; track p.productId; let i = $index) {
              <tr><td><span class="rank" [class.r1]="i === 0">{{ i + 1 }}</span></td>
                <td>{{ p.name }}<div class="muted" style="font-size:12px">{{ p.sku }} · {{ p.type }}</div>
                  <div class="stockbar" style="max-width:140px"><i [style.width.%]="topPct(p.units)"></i></div></td>
                <td class="num">{{ p.units }}</td><td class="num">{{ p.sales | money: r.currency }}</td></tr>
            } @empty { <tr><td colspan="4" class="empty">No sales in this period</td></tr> }</tbody></table></div>
        <div class="grid" style="align-content:start">
          <div class="card"><div class="card-head"><h2>Items sold by size</h2></div>
            @for (s of r.bySize; track s.size) {
              <div class="hbar"><span class="name">{{ s.size }}</span><div class="track"><div class="fill" [style.width.%]="sizePct(s.units)"></div></div><span class="val">{{ s.units }}</span></div>
            } @empty { <div class="muted">No data</div> }</div>
          <div class="card"><div class="card-head"><h2>Sales by type</h2></div>
            <app-donut-chart [slices]="typeSlices()" centerLabel="sales" /></div>
        </div>
      </div>

      @if (auth.isAdmin()) {
        <div class="card pad0 mb"><div class="card-head" style="padding:18px 20px 0"><h2>Sales by staff</h2><span class="muted">Who billed what in this period</span></div>
          <table class="t"><thead><tr><th>Staff</th><th class="num">Invoices</th><th class="num">Items sold</th><th class="num">Sales</th><th>Share</th></tr></thead>
            <tbody>@for (s of r.byStaff; track s.userId) {
              <tr><td><div class="row" style="gap:10px;flex-wrap:nowrap"><span class="avatar sm">{{ ini(s.name) }}</span><strong>{{ s.name }}</strong></div></td>
                <td class="num">{{ s.invoices }}</td><td class="num">{{ s.units }}</td><td class="num"><strong>{{ s.sales | money: r.currency }}</strong></td>
                <td style="min-width:140px"><div class="stockbar"><i [style.width.%]="r.summary.totalSales ? s.sales / r.summary.totalSales * 100 : 0"></i></div></td></tr>
            } @empty { <tr><td colspan="5" class="empty">No sales in this period</td></tr> }</tbody></table></div>
      } @else {
        <div class="card pad0 mb"><div class="card-head" style="padding:18px 20px 0"><h2>My recent bills</h2></div>
          <table class="t"><thead><tr><th>Invoice</th><th>Date</th><th>Customer</th><th>Payment</th><th class="num">Total</th><th>Status</th></tr></thead>
            <tbody>@for (i of myBills(); track i.id) {
              <tr><td><a [routerLink]="['/invoices', i.id]"><strong>{{ i.number }}</strong></a></td><td class="nowrap">{{ i.createdAt | date: 'dd MMM, HH:mm' }}</td>
                <td>{{ i.customerName || 'Walk-in' }}</td><td><span class="badge">{{ i.paymentMode }}</span></td>
                <td class="num"><strong>{{ i.total | money: i.currency }}</strong></td>
                <td><span class="badge dot" [class.green]="i.status === 'PAID'" [class.red]="i.status === 'CANCELLED'">{{ i.status }}</span></td></tr>
            } @empty { <tr><td colspan="6" class="empty">You have not made any bills yet. <a routerLink="/billing">Create one</a></td></tr> }</tbody></table></div>
      }
    } @else if (loading()) {
      <div class="grid g4 mb">@for (n of [1,2,3,4]; track n) { <div class="kpi"><div class="skel" style="width:40%"></div><div class="skel" style="height:28px;width:70%;margin-top:12px"></div></div> }</div>
      <div class="card"><div class="skel" style="height:220px"></div></div>
    }
  }

  @if (tab() === 'stock') {
    <div class="grid g4 mb">
      <div class="kpi"><span class="ico"><app-icon name="layers" /></span><div class="l">Total stocked</div><div class="v">{{ stockTotals().stocked }}</div></div>
      <div class="kpi"><span class="ico c4"><app-icon name="box" /></span><div class="l">Remaining</div><div class="v">{{ stockTotals().remaining }}</div></div>
      <div class="kpi"><span class="ico c2"><app-icon name="cart" /></span><div class="l">Sold</div><div class="v">{{ stockTotals().sold }}</div></div>
      <div class="kpi" [class.alert]="stockTotals().low > 0"><span class="ico red"><app-icon name="alert" /></span><div class="l">Low stock items</div><div class="v">{{ stockTotals().low }}</div></div>
    </div>
    <div class="toolbar">
      <select class="inline" [(ngModel)]="stType" (ngModelChange)="loadStock()">
        <option value="">All types</option>@for (t of auth.shop()?.productTypes ?? []; track t) { <option [value]="t">{{ t }}</option> }</select>
      <label class="check red"><input type="checkbox" [(ngModel)]="stLow" (ngModelChange)="loadStock()" /> Low stock only</label>
      <span class="grow"></span>
      <button class="btn ghost sm" (click)="exportStock()"><app-icon name="download" /> Export Excel</button>
    </div>
    <div class="table-wrap"><table class="t">
      <thead><tr><th>SKU</th><th>Item</th><th>Type</th><th class="num">Total stocked</th><th class="num">Sold</th><th class="num">Remaining</th>
        @for (s of sizes; track s) { <th class="num">{{ s }}</th> }</tr></thead>
      <tbody>@for (r of stockRows(); track r.id) {
        <tr [class.low]="r.lowStock"><td class="nowrap">{{ r.sku }}</td><td><strong>{{ r.name }}</strong></td><td>{{ r.type }}</td>
          <td class="num">{{ r.stocked }}</td><td class="num">{{ r.sold }}</td>
          <td class="num"><strong>{{ r.remaining }}</strong><div class="stockbar" [class.low]="r.lowStock"><i [style.width.%]="r.stocked ? r.remaining / r.stocked * 100 : 0"></i></div></td>
          @for (s of sizes; track s) {
            <td class="num" [class.size-low]="r.stock[s] !== undefined && r.stock[s] <= r.lowStockThreshold" [class.size-na]="r.stock[s] === undefined"><span class="pill">{{ r.stock[s] ?? '–' }}</span></td>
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
  prev = signal<SalesReport | null>(null);
  myBills = signal<Invoice[]>([]);
  ini(n: string) { return n.trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase(); }
  private fetch(q: { period: string; date?: string; from?: string; to?: string }) { return this.auth.isAdmin() ? this.api.sales(q) : this.api.mySales(q); }
  loading = signal(false);
  stType = ''; stLow = false;
  stockRows = signal<StockRow[]>([]);

  trendBars = computed<Bar[]>(() => (this.report()?.trend ?? []).map(t => ({
    label: t.label, value: t.sales, tip: `${t.label}: ${t.invoices} invoices, ${t.units} items, ${t.sales.toFixed(2)}`
  })));
  private fmt = (v: number) => new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(v);
  paySlices = computed<Slice[]>(() => (this.report()?.byPayment ?? []).map(p => ({ label: p.mode, value: p.sales, sub: `${p.invoices} inv · ${this.fmt(p.sales)}` })));
  typeSlices = computed<Slice[]>(() => (this.report()?.byType ?? []).map(t => ({ label: t.type, value: t.sales, sub: `${t.units} pcs` })));
  peak = computed(() => {
    const t = this.report()?.trend ?? [];
    const best = t.reduce((m, x) => (x.sales > (m?.sales ?? 0) ? x : m), undefined as (typeof t)[number] | undefined);
    return best && best.sales > 0 ? best.label : '';
  });
  stockTotals = computed(() => {
    const r = this.stockRows();
    return { stocked: r.reduce((a, x) => a + x.stocked, 0), remaining: r.reduce((a, x) => a + x.remaining, 0), sold: r.reduce((a, x) => a + x.sold, 0), low: r.filter(x => x.lowStock).length };
  });
  private maxTop = computed(() => Math.max(1, ...(this.report()?.topProducts ?? []).map(p => p.units)));
  private maxSize = computed(() => Math.max(1, ...(this.report()?.bySize ?? []).map(s => s.units)));

  ngOnInit() {
    this.loadSales();
    if (!this.auth.isAdmin()) this.api.invoices({ size: 8 }).subscribe({ next: r => this.myBills.set(r.items), error: () => this.myBills.set([]) });
  }

  anchorLabel() { return { DAY: 'Date', WEEK: 'Week of', MONTH: 'Month of', YEAR: 'Year of', CUSTOM: '' }[this.period]; }
  topPct(u: number) { return (u / this.maxTop()) * 100; }
  dl(cur: number, prev: number | undefined | null): { text: string; dir: 'up' | 'down' | 'flat' } | null {
    if (prev === undefined || prev === null) return null;
    if (prev === 0) return cur > 0 ? { text: 'New', dir: 'up' } : { text: '0%', dir: 'flat' };
    const p = ((cur - prev) / prev) * 100;
    if (Math.abs(p) < 0.05) return { text: '0%', dir: 'flat' };
    return { text: `${p > 0 ? '▲' : '▼'} ${Math.abs(p).toFixed(1)}%`, dir: p > 0 ? 'up' : 'down' };
  }
  sizePct(u: number) { return (u / this.maxSize()) * 100; }
  setPeriod(p: Period) { this.period = p; this.loadSales(); }

  private query() {
    return this.period === 'CUSTOM' ? { period: 'CUSTOM', from: this.from, to: this.to } : { period: this.period, date: this.date };
  }

  private shift(iso: string, days = 0, months = 0, years = 0): string {
    const [y, m, d] = iso.split('-').map(Number);
    const base = new Date(y + years, m - 1 + months, 1);
    const last = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
    const r = new Date(base.getFullYear(), base.getMonth(), Math.min(d, last) + days);
    return `${r.getFullYear()}-${String(r.getMonth() + 1).padStart(2, '0')}-${String(r.getDate()).padStart(2, '0')}`;
  }
  private prevQuery() {
    switch (this.period) {
      case 'DAY': return { period: 'DAY', date: this.shift(this.date, -1) };
      case 'WEEK': return { period: 'WEEK', date: this.shift(this.date, -7) };
      case 'MONTH': return { period: 'MONTH', date: this.shift(this.date, 0, -1) };
      case 'YEAR': return { period: 'YEAR', date: this.shift(this.date, 0, 0, -1) };
      default: {
        const len = Math.round((Date.parse(this.to) - Date.parse(this.from)) / 86400000) + 1;
        const pt = this.shift(this.from, -1);
        return { period: 'CUSTOM', from: this.shift(pt, -(len - 1)), to: pt };
      }
    }
  }

  loadSales() {
    if (this.period === 'CUSTOM' && (!this.from || !this.to || this.to < this.from)) { this.toast.err(null, 'Choose a valid from/to range'); return; }
    this.loading.set(true);
    this.fetch(this.query()).subscribe({
      next: r => { this.report.set(r); this.loading.set(false); },
      error: e => { this.loading.set(false); this.toast.err(e); }
    });
    this.prev.set(null);
    this.fetch(this.prevQuery()).subscribe({ next: p => this.prev.set(p), error: () => this.prev.set(null) });
  }
  exportSales() { this.api.salesExport(this.query()).subscribe(b => downloadBlob(b, 'sales-report.xlsx')); }

  openStock() { this.tab.set('stock'); this.loadStock(); }
  loadStock() { this.api.stockReport({ type: this.stType, lowOnly: this.stLow }).subscribe({ next: r => this.stockRows.set(r), error: e => this.toast.err(e) }); }
  exportStock() { this.api.stockExport({ type: this.stType, lowOnly: this.stLow }).subscribe(b => downloadBlob(b, 'stock-report.xlsx')); }
}
