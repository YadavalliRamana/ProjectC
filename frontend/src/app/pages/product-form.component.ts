import { Component, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { SIZES } from '../core/models';
import { ToastService } from '../core/toast.service';

@Component({
  selector: 'app-product-form',
  imports: [FormsModule, RouterLink],
  template: `
  <div class="page-head"><h1>{{ id() ? 'Edit item' : 'Add item' }}</h1><a routerLink="/inventory" class="btn ghost">Back</a></div>
  <form class="card" (ngSubmit)="save()" #f="ngForm" style="max-width:760px">
    <div class="grid g2">
      <label class="f" style="grid-column:1/-1">Name *<input name="name" [(ngModel)]="name" required maxlength="120" /></label>
      <label class="f">Type *
        <select name="type" [(ngModel)]="type" required>
          <option value="" disabled>Select…</option>
          @for (t of auth.shop()?.productTypes ?? []; track t) { <option [value]="t">{{ t }}</option> }
        </select></label>
      <label class="f">SKU <small>leave blank to auto-generate</small><input name="sku" [(ngModel)]="sku" maxlength="40" /></label>
      <label class="f">Brand<input name="brand" [(ngModel)]="brand" maxlength="60" /></label>
      <label class="f">Colour<input name="color" [(ngModel)]="color" maxlength="40" /></label>
      <label class="f">Price (selling) *<input type="number" name="price" [(ngModel)]="price" required min="0.01" step="0.01" /></label>
      <label class="f">Low-stock threshold <small>alert when a size is at or below this (default {{ auth.shop()?.defaultLowStockThreshold }})</small>
        <input type="number" name="th" [(ngModel)]="threshold" min="0" /></label>
    </div>

    <h2 class="mt">Sizes and stock</h2>
    <p class="muted">Tick the sizes you carry and enter the quantity in stock.</p>
    <div class="grid g3">
      @for (s of sizes; track s) {
        <div class="card" style="padding:10px">
          <label class="row" style="gap:8px"><input type="checkbox" [name]="'c' + s" [(ngModel)]="carry[s]" /> <strong>{{ s }}</strong></label>
          <input type="number" min="0" [name]="'q' + s" [(ngModel)]="qty[s]" [disabled]="!carry[s]" placeholder="Qty" class="mt" style="margin-top:8px" />
        </div>
      }
    </div>
    @if (error()) { <div class="err-text mt">{{ error() }}</div> }
    <div class="row mt" style="justify-content:flex-end">
      <button class="btn" [disabled]="f.invalid || busy()">{{ busy() ? 'Saving…' : 'Save item' }}</button>
    </div>
  </form>`
})
export class ProductFormComponent implements OnInit {
  id = input<string>();               // bound from route param
  private api = inject(ApiService);
  private router = inject(Router);
  private toast = inject(ToastService);
  auth = inject(AuthService);
  sizes = SIZES;
  name = ''; type = ''; sku = ''; brand = ''; color = ''; price: number | null = null; threshold: number | null = null;
  carry: Record<string, boolean> = {};
  qty: Record<string, number | null> = {};
  busy = signal(false);
  error = signal('');

  ngOnInit() {
    const id = this.id();
    if (!id) return;
    this.api.product(id).subscribe({
      next: p => {
        Object.assign(this, { name: p.name, type: p.type, sku: p.sku, brand: p.brand ?? '', color: p.color ?? '', price: p.price, threshold: p.lowStockThreshold });
        for (const s of SIZES) if (p.stock[s] !== undefined) { this.carry[s] = true; this.qty[s] = p.stock[s]; }
      },
      error: e => { this.toast.err(e); this.router.navigateByUrl('/inventory'); }
    });
  }

  save() {
    const stock: Record<string, number> = {};
    for (const s of SIZES) if (this.carry[s]) {
      const q = this.qty[s];
      if (q === null || q === undefined || q < 0 || !Number.isInteger(q)) { this.error.set(`Enter a whole-number quantity for ${s}`); return; }
      stock[s] = q;
    }
    if (!Object.keys(stock).length) { this.error.set('Select at least one size'); return; }
    this.error.set(''); this.busy.set(true);
    const body = { sku: this.sku || undefined, name: this.name, type: this.type, brand: this.brand || undefined, color: this.color || undefined,
                   price: this.price as number, lowStockThreshold: this.threshold, stock };
    const id = this.id();
    (id ? this.api.updateProduct(id, body) : this.api.createProduct(body)).subscribe({
      next: () => { this.toast.ok('Item saved'); this.router.navigateByUrl('/inventory'); },
      error: e => { this.busy.set(false); this.error.set(ToastService.message(e)); }
    });
  }
}
