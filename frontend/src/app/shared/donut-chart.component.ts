import { Component, computed, input } from '@angular/core';

export interface Slice { label: string; value: number; sub?: string; }

/** Donut chart with legend. */
@Component({
  selector: 'app-donut-chart',
  template: `
    @if (total() === 0) {
      <div class="muted center" style="padding:28px 0">No data</div>
    } @else {
      <div class="wrap">
        <svg viewBox="0 0 120 120" width="132" height="132" role="img" aria-label="Distribution chart">
          <circle cx="60" cy="60" r="44" fill="none" stroke="var(--line-2)" stroke-width="16" />
          @for (a of arcs(); track a.label) {
            <circle cx="60" cy="60" r="44" fill="none" [attr.stroke]="a.color" stroke-width="16" stroke-linecap="butt"
              [attr.stroke-dasharray]="a.dash" [attr.stroke-dashoffset]="a.offset" transform="rotate(-90 60 60)" class="arc">
              <title>{{ a.label }}: {{ a.pct }}%</title>
            </circle>
          }
          <text x="60" y="58" text-anchor="middle" class="big">{{ centerValue() }}</text>
          <text x="60" y="73" text-anchor="middle" class="cap">{{ centerLabel() }}</text>
        </svg>
        <div class="legend">
          @for (a of arcs(); track a.label) {
            <div><i [style.background]="a.color"></i><span class="n">{{ a.label }}</span><span class="v">{{ a.sub ?? (a.pct + '%') }}</span></div>
          }
        </div>
      </div>
    }`,
  styles: [`
    .wrap { display: flex; align-items: center; gap: 18px; flex-wrap: wrap; }
    .legend { flex: 1; min-width: 130px; }
    .arc { transition: stroke-dasharray .8s var(--ease); }
    .big { font-size: 15px; font-weight: 750; fill: var(--text); } .cap { font-size: 7.5px; fill: var(--muted); }
  `]
})
export class DonutChartComponent {
  slices = input.required<Slice[]>();
  centerLabel = input('total');
  centerText = input<string | null>(null);
  total = computed(() => this.slices().reduce((a, s) => a + Math.max(0, s.value), 0));
  centerValue = computed(() => this.centerText() ?? new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 2 }).format(this.total()));
  arcs = computed(() => {
    const C = 2 * Math.PI * 44, t = this.total();
    let acc = 0;
    return this.slices().filter(s => s.value > 0).map((s, i) => {
      const len = (s.value / t) * C;
      const gap = this.slices().filter(x => x.value > 0).length > 1 ? 1.5 : 0;
      const r = { label: s.label, sub: s.sub, pct: Math.round((s.value / t) * 100), color: `var(--c${(i % 6) + 1})`, dash: `${Math.max(0, len - gap)} ${C}`, offset: -acc };
      acc += len;
      return r;
    });
  });
}
