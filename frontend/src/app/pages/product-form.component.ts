import { Component, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { SIZES } from '../core/models';
import { ToastService } from '../core/toast.service';
import { IconComponent } from '../shared/icon.component';

@Component({
  selector: 'app-product-form',
  imports: [FormsModule, RouterLink, IconComponent],
  template: `
  <div class="page-head"><div><h1>{{ id() ? 'Edit item' : 'Add item' }}</h1><div class="sub">Describe the item, then tick the sizes you carry and enter stock.</div></div>
    <a routerLink="/inventory" class="btn ghost"><app-icon name="left" /> Back</a></div>
  <form (ngSubmit)="save()" #f="ngForm" style="max-width:820px" class="grid">
    <div class="card">
      <h2>Details</h2>
      <div class="grid g2">
        <label class="f span-all">Name *<input name="name" [(ngModel)]="name" required maxlength="120" placeholder="e.g. Classic Oxford Shirt" /></label>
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
    </div>

    <div class="card">
      <div class="card-head"><div><h2 style="margin:0">Sizes and stock</h2><div class="muted">Tick the sizes you carry and enter the quantity in stock.</div></div>
        <span class="badge blue">{{ totalQty() }} units</span></div>
      <div class="grid g3">
        @for (s of sizes; track s) {
          <div class="card flat" style="padding:14px;transition:all .15s" [style.border-color]="carry[s] ? 'var(--brand)' : null" [style.background]="carry[s] ? 'var(--brand-soft)' : null">
            <label class="row" style="gap:10px;cursor:pointer"><input type="checkbox" [name]="'c' + s" [(ngModel)]="carry[s]" /> <strong style="font-size:16px">{{ s }}</strong></label>
            <input type="number" min="0" [name]="'q' + s" [(ngModel)]="qty[s]" [disabled]="!carry[s]" placeholder="Qty" style="margin-top:10px" />
          </div>
        }
      </div>
      @if (error()) { <div class="alert-box mt"><app-icon name="alert" />{{ error() }}</div> }
    </div>
    <div class="row" style="justify-content:flex-end">
      <a routerLink="/inventory" class="btn ghost">Cancel</a>
      <button class="btn lg" [disabled]="f.invalid || busy()">{{ busy() ? 'Saving…' : 'Save item' }}</button>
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

  totalQty() { return SIZES.reduce((a, z) => a + (this.carry[z] ? Number(this.qty[z]) || 0 : 0), 0); }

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
