import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../core/api.service';
import { downloadBlob } from '../core/format';
import { BulkResult } from '../core/models';
import { ToastService } from '../core/toast.service';

@Component({
  selector: 'app-bulk-upload',
  imports: [FormsModule, RouterLink],
  template: `
  <div class="page-head"><div><h1>Bulk upload</h1><div class="muted">Add or update many items at once from an Excel (.xlsx) or CSV file.</div></div>
    <a routerLink="/inventory" class="btn ghost">Back to inventory</a></div>

  <div class="card" style="max-width:760px">
    <h2>1. Get the template</h2>
    <p class="muted">One row per product. Columns: sku, name, type, brand, color, price, lowStockThreshold and a quantity column for each size (XS, S, M, L, XL, XXL). Leave a size blank if you do not carry it.</p>
    <button class="btn ghost" (click)="template()">Download template (.xlsx)</button>

    <h2 class="mt">2. Upload your file</h2>
    <div class="grid">
      <input type="file" accept=".xlsx,.csv" (change)="pick($event)" />
      <div>
        <label class="row" style="gap:6px"><input type="radio" name="mode" value="ADD" [(ngModel)]="mode" /> <span><strong>Add</strong> quantities to existing stock (restock)</span></label>
        <label class="row" style="gap:6px"><input type="radio" name="mode" value="SET" [(ngModel)]="mode" /> <span><strong>Set</strong> stock to the quantities in the file (stock-take)</span></label>
        <div class="muted">New SKUs are always created with the quantities in the file.</div>
      </div>
      <div><button class="btn" [disabled]="!file || busy()" (click)="upload()">{{ busy() ? 'Uploading…' : 'Upload' }}</button></div>
    </div>
  </div>

  @if (result(); as r) {
    <div class="card mt" style="max-width:760px">
      <h2>Result</h2>
      <div class="row">
        <span class="badge blue">{{ r.totalRows }} rows</span><span class="badge green">{{ r.created }} created</span>
        <span class="badge green">{{ r.updated }} updated</span><span class="badge" [class.red]="r.failed > 0">{{ r.failed }} failed</span>
      </div>
      @if (r.errors.length) {
        <p class="muted">Rows with problems were skipped. Fix them and upload again; rows that succeeded are already saved (uploading them again in Add mode would add the stock twice, so only re-upload the failed rows).</p>
        <div class="table-wrap"><table class="t"><thead><tr><th>Row</th><th>SKU</th><th>Problem</th></tr></thead>
          <tbody>@for (e of r.errors; track e.row) { <tr><td>{{ e.row }}</td><td>{{ e.sku }}</td><td class="err-text">{{ e.message }}</td></tr> }</tbody></table></div>
      }
    </div>
  }`
})
export class BulkUploadComponent {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  file: File | null = null;
  mode: 'ADD' | 'SET' = 'ADD';
  busy = signal(false);
  result = signal<BulkResult | null>(null);

  pick(e: Event) { this.file = (e.target as HTMLInputElement).files?.[0] ?? null; this.result.set(null); }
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
