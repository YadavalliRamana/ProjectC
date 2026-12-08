import { Component, computed, input } from '@angular/core';

export interface Bar { label: string; value: number; tip?: string; }

/** Dependency-free bar chart: y-axis grid, compact tick labels, animated bars, hover tooltips. */
@Component({
  selector: 'app-bar-chart',
  template: `
    @if (bars().length === 0 || max() === 0) {
      <div class="empty-state" [style.height.px]="height()"><span class="ill"><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg></span><strong>No data yet</strong>Nothing was sold in this period.</div>
    } @else {
      <div class="bc">
        <div class="y" [style.height.px]="height()">
          @for (t of ticks(); track t.v) { <span [style.bottom.%]="t.p">{{ t.l }}</span> }
        </div>
        <div class="plot">
          <div class="area" [style.height.px]="height()">
            @for (t of ticks(); track t.v) { <i class="grid" [style.bottom.%]="t.p"></i> }
            <div class="cols">
              @for (b of bars(); track b.label; let i = $index) {
                <div class="col" [class.max]="b.value === max()">
                  <div class="bar" [style.height.%]="pct(b.value)" [style.animation-delay.ms]="i * 18"></div>
                  <div class="tip"><strong>{{ b.label }}</strong><span>{{ b.tip ?? b.value }}</span></div>
                </div>
              }
            </div>
          </div>
          <div class="x">
            @for (b of bars(); track b.label; let i = $index) { <span>{{ showLabel(i) ? short(b.label) : '' }}</span> }
          </div>
        </div>
      </div>
    }`,
  styles: [`
    .bc { display: flex; gap: 8px; }
    .y { position: relative; width: 38px; flex-shrink: 0; margin-bottom: 0; }
    .y span { position: absolute; right: 0; transform: translateY(50%); font-size: 10.5px; color: var(--muted); font-variant-numeric: tabular-nums; }
    .plot { flex: 1; min-width: 0; }
    .area { position: relative; }
    .grid { position: absolute; left: 0; right: 0; height: 0; border-top: 1px dashed var(--line); }
    .cols { position: absolute; inset: 0; display: flex; align-items: flex-end; gap: 4px; padding: 0 2px; }
    .col { flex: 1; min-width: 0; height: 100%; display: flex; align-items: flex-end; position: relative; }
    .bar { width: 100%; max-width: 72px; margin: 0 auto; background: linear-gradient(180deg, #8b5cf6, #6366f1); border-radius: 6px 6px 2px 2px; min-height: 2px; transform-origin: bottom; animation: grow .6s var(--ease) both; transition: filter .15s; }
    .col.max .bar { background: linear-gradient(180deg, #f59e0b, #ef8a0b); }
    .col:hover .bar { filter: brightness(1.15); }
    .tip { position: absolute; bottom: calc(100% + 4px); left: 50%; transform: translateX(-50%); background: #0f172a; color: #fff; border-radius: 10px; padding: 7px 10px; font-size: 11.5px; display: none; flex-direction: column; gap: 2px; white-space: nowrap; z-index: 5; pointer-events: none; box-shadow: 0 8px 20px rgba(0,0,0,.3); }
    .col:hover .tip { display: flex; } .col:hover { z-index: 6; }
    .col:first-child .tip { left: 0; transform: none; } .col:last-child .tip { left: auto; right: 0; transform: none; }
    .x { display: flex; gap: 4px; padding: 6px 2px 0; } .x span { flex: 1; min-width: 0; text-align: center; font-size: 10.5px; color: var(--muted); white-space: nowrap; overflow: visible; }
  `]
})
export class BarChartComponent {
  bars = input.required<Bar[]>();
  height = input(220);
  max = computed(() => Math.max(0, ...this.bars().map(b => b.value)));
  private niceMax = computed(() => {
    const m = this.max(); if (m <= 0) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(m)));
    const n = m / p;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
  });
  ticks = computed(() => {
    const top = this.niceMax();
    return [0, 1, 2, 3, 4].map(i => ({ v: i, p: i * 25, l: new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(top * i / 4) }));
  });
  pct(v: number) { return this.niceMax() ? (v / this.niceMax()) * 100 : 0; }
  showLabel(i: number) {
    const n = this.bars().length;
    const step = n <= 12 ? 1 : Math.ceil(n / 10);
    return i % step === 0;
  }
  short(l: string) { return l.length === 10 ? l.slice(5) : l; }
}
