import { Component, computed, input } from '@angular/core';

export interface Bar { label: string; value: number; tip?: string; }

/** Minimal dependency-free bar chart. */
@Component({
  selector: 'app-bar-chart',
  template: `
    @if (bars().length === 0 || max() === 0) {
      <div class="chart-empty">No data for this period</div>
    } @else {
      <div class="chart" [style.height.px]="height()">
        @for (b of bars(); track b.label; let i = $index) {
          <div class="col" [title]="b.tip ?? (b.label + ': ' + b.value)">
            <div class="bar" [style.height.%]="pct(b.value)"></div>
            @if (showLabel(i)) { <span class="lbl">{{ short(b.label) }}</span> }
          </div>
        }
      </div>
    }`,
  styles: [`
    .chart { display:flex; align-items:flex-end; gap:3px; padding-bottom:22px; position:relative; }
    .col { flex:1; min-width:0; height:100%; display:flex; align-items:flex-end; position:relative; }
    .bar { width:100%; background:var(--brand); border-radius:3px 3px 0 0; min-height:2px; transition:height .2s; }
    .col:hover .bar { background:var(--brand-dark); }
    .lbl { position:absolute; bottom:-20px; left:50%; transform:translateX(-50%); font-size:10px; color:var(--muted); white-space:nowrap; }
    .chart-empty { color:var(--muted); text-align:center; padding:40px 0; }
  `]
})
export class BarChartComponent {
  bars = input.required<Bar[]>();
  height = input(180);
  max = computed(() => Math.max(0, ...this.bars().map(b => b.value)));
  pct(v: number) { return this.max() ? (v / this.max()) * 100 : 0; }
  showLabel(i: number) {
    const n = this.bars().length;
    const step = n <= 12 ? 1 : Math.ceil(n / 10);
    return i % step === 0;
  }
  short(l: string) { return l.length === 10 ? l.slice(5) : l; }
}
