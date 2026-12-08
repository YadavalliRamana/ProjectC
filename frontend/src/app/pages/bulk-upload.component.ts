import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../core/api.service';
import { downloadBlob } from '../core/format';
import { BulkResult } from '../core/models';
import { ToastService } from '../core/toast.service';
import { DropzoneComponent } from '../shared/dropzone.component';
import { IconComponent } from '../shared/icon.component';

@Component({
  selector: 'app-bulk-upload',
  imports: [FormsModule, RouterLink, DropzoneComponent, IconComponent],
  template: `
  <div class="page-head"><div><h1>Bulk upload</h1><div class="sub">Add or update many items at once from an Excel (.xlsx) or CSV file.</div></div>
    <a routerLink="/inventory" class="btn ghost"><app-icon name="left" /> Back to inventory</a></div>

  <div class="grid" style="max-width:820px">
    <div class="card">
      <div class="row" style="flex-wrap:nowrap;gap:12px;margin-bottom:8px"><span class="rank">1</span><h2 style="margin:0">Get the template</h2></div>
      <p class="muted">One row per product. Columns: sku, name, type, brand, color, price, lowStockThreshold and a quantity column for each size (XS, S, M, L, XL, XXL). Leave a size blank if you do not carry it.</p>
      <button class="btn soft" (click)="template()"><app-icon name="download" /> Download template (.xlsx)</button>
    </div>

    <div class="card">
      <div class="row" style="flex-wrap:nowrap;gap:12px;margin-bottom:12px"><span class="rank">2</span><h2 style="margin:0">Upload your file</h2></div>
      <div class="grid">
        <app-dropzone accept=".xlsx,.csv" icon="upload" title="Drop your .xlsx or .csv here" hint="or click to browse" (picked)="onPick($event)" />
        <div class="grid g2" style="gap:10px">
          <label class="check" style="align-items:flex-start;border-radius:14px;padding:12px 14px" [style.border-color]="mode === 'ADD' ? 'var(--brand)' : null"><input type="radio" name="mode" value="ADD" [(ngModel)]="mode" />
            <span><strong>Add</strong><br /><span class="muted" style="font-weight:400">Add quantities to existing stock (restock)</span></span></label>
          <label class="check" style="align-items:flex-start;border-radius:14px;padding:12px 14px" [style.border-color]="mode === 'SET' ? 'var(--brand)' : null"><input type="radio" name="mode" value="SET" [(ngModel)]="mode" />
            <span><strong>Set</strong><br /><span class="muted" style="font-weight:400">Set stock to the quantities in the file (stock-take)</span></span></label>
        </div>
        <div class="muted">New SKUs are always created with the quantities in the file.</div>
        <div><button class="btn lg" [disabled]="!file || busy()" (click)="upload()"><app-icon name="upload" /> {{ busy() ? 'Uploading…' : 'Upload' }}</button></div>
      </div>
    </div>

    @if (result(); as r) {
      <div class="card">
        <h2>Result</h2>
        <div class="grid g4 mb">
          <div class="kpi"><div class="l">Rows</div><div class="v">{{ r.totalRows }}</div></div>
          <div class="kpi"><div class="l">Created</div><div class="v" style="color:var(--green)">{{ r.created }}</div></div>
          <div class="kpi"><div class="l">Updated</div><div class="v" style="color:var(--green)">{{ r.updated }}</div></div>
          <div class="kpi" [class.alert]="r.failed > 0"><div class="l">Failed</div><div class="v">{{ r.failed }}</div></div>
        </div>
        @if (r.errors.length) {
          <div class="alert-box mb"><app-icon name="alert" />Rows with problems were skipped. Fix them and upload again; rows that succeeded are already saved (uploading them again in Add mode would add the stock twice, so only re-upload the failed rows).</div>
          <div class="table-wrap" style="max-height:320px"><table class="t"><thead><tr><th>Row</th><th>SKU</th><th>Problem</th></tr></thead>
            <tbody>@for (e of r.errors; track e.row) { <tr><td>{{ e.row }}</td><td>{{ e.sku }}</td><td class="err-text">{{ e.message }}</td></tr> }</tbody></table></div>
        }
      </div>
    }
  </div>`
})
export class BulkUploadComponent {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  file: File | null = null;
  mode: 'ADD' | 'SET' = 'ADD';
  busy = signal(false);
  result = signal<BulkResult | null>(null);

  onPick(f: File | null) { this.file = f; this.result.set(null); }
  template() { this.api.bulkTemplate().subscribe(b => downloadBlob(b, 'inventory-template.xlsx')); }
  upload() {
    if (!this.file) return;
    this.busy.set(true);
    this.api.bulkUpload(this.file, this.mode).subscribe({
      next: r => { this.busy.set(false); this.result.set(r); this.toast.ok(`${r.created} created, ${r.updated} updated, ${r.failed} failed`); },
      error: e => { this.busy.set(false); this.toast.err(e); }
    });
  }
}
