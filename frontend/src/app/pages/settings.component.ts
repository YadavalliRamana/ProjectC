import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { openBlob } from '../core/format';
import { Shop } from '../core/models';
import { ToastService } from '../core/toast.service';

@Component({
  selector: 'app-settings',
  imports: [FormsModule],
  template: `
  <div class="page-head"><div><h1>Shop settings</h1><div class="muted">Shop profile, invoice defaults, logo and business proof.</div></div></div>
  @if (s) {
  <div class="grid" style="max-width:820px">
    <form class="card" (ngSubmit)="save()" #f="ngForm">
      <h2>Shop profile</h2>
      <div class="grid g2">
        <label class="f" style="grid-column:1/-1">Shop name *<input name="shopName" [(ngModel)]="s.shopName" required maxlength="120" /></label>
        <label class="f">Email *<input type="email" name="email" [(ngModel)]="s.email" required /></label>
        <label class="f">Phone *<input name="phone" [(ngModel)]="s.phone" required maxlength="20" /></label>
        <label class="f" style="grid-column:1/-1">Address *<input name="addr" [(ngModel)]="s.addressLine" required maxlength="200" /></label>
        <label class="f">City *<input name="city" [(ngModel)]="s.city" required /></label>
        <label class="f">State *<input name="state" [(ngModel)]="s.state" required /></label>
        <label class="f">Pincode *<input name="pin" [(ngModel)]="s.pincode" required maxlength="12" /></label>
        <label class="f">Country<input name="country" [(ngModel)]="s.country" /></label>
      </div>
      <h2 class="mt">Billing and stock</h2>
      <div class="grid g3">
        <label class="f">Tax ID (GSTIN)<input name="taxId" [(ngModel)]="s.taxId" maxlength="30" /></label>
        <label class="f">Tax name<input name="taxLabel" [(ngModel)]="s.taxLabel" maxlength="12" /></label>
        <label class="f">Tax % on bills<small>added on top of item prices</small><input type="number" name="tax" [(ngModel)]="s.taxPercent" min="0" max="100" step="0.01" required /></label>
        <label class="f">Currency<input name="cur" [(ngModel)]="s.currency" maxlength="5" required /></label>
        <label class="f">Time zone<small>used for daily/weekly reports</small><input name="tz" [(ngModel)]="s.timezone" required /></label>
        <label class="f">Invoice prefix<input name="prefix" [(ngModel)]="s.invoicePrefix" required pattern="[A-Za-z0-9]{1,8}" /></label>
        <label class="f">Default low-stock threshold<input type="number" name="th" [(ngModel)]="s.defaultLowStockThreshold" min="0" required /></label>
        <label class="f" style="grid-column:span 2">Invoice footer<input name="footer" [(ngModel)]="s.invoiceFooter" maxlength="200" /></label>
      </div>
      <h2 class="mt">Product types</h2>
      <div class="chips">
        @for (t of s.productTypes; track t) { <span class="chip">{{ t }} <button type="button" (click)="removeType(t)" aria-label="Remove">×</button></span> }
      </div>
      <div class="row mt"><input class="inline" style="max-width:220px" placeholder="Add a type, e.g. Jacket" [(ngModel)]="newType" name="newType" (keydown.enter)="addType($event)" />
        <button type="button" class="btn ghost sm" (click)="addType()">Add</button></div>
      @if (err()) { <div class="err-text mt">{{ err() }}</div> }
      <div class="row mt" style="justify-content:flex-end"><button class="btn" [disabled]="f.invalid || busy()">Save changes</button></div>
    </form>

    <div class="card">
      <h2>Logo and business proof</h2>
      <div class="grid g2">
        <div>
          <h3>Shop logo</h3>
          @if (auth.logoUrl(); as l) { <img [src]="l" alt="logo" style="max-height:80px;max-width:100%;border:1px solid var(--line);border-radius:8px;padding:4px" /> }
          @else { <div class="muted">No logo uploaded</div> }
          <label class="f mt">Upload new logo <small>PNG, JPG or WebP, up to 2 MB</small>
            <input type="file" accept="image/png,image/jpeg,image/webp" (change)="upload('logo', $event)" /></label>
        </div>
        <div>
          <h3>Business proof</h3>
          @if (s.hasProof) { <div>{{ s.proofName }} <button class="btn ghost sm" (click)="viewProof()">View</button></div> }
          @else { <div class="muted">Not uploaded</div> }
          <label class="f mt">Upload proof <small>GST certificate / licence — PDF, PNG or JPG, up to 5 MB</small>
            <input type="file" accept="application/pdf,image/png,image/jpeg" (change)="upload('proof', $event)" /></label>
        </div>
      </div>
    </div>

    <form class="card" (ngSubmit)="changePw()" #pf="ngForm">
      <h2>Change my password</h2>
      <div class="grid g3">
        <label class="f">Current password<input type="password" name="cur" [(ngModel)]="curPw" required autocomplete="current-password" /></label>
        <label class="f">New password<input type="password" name="new" [(ngModel)]="newPw" required minlength="8" autocomplete="new-password" /></label>
        <div style="align-self:end"><button class="btn" [disabled]="pf.invalid">Change</button></div>
      </div>
    </form>
  </div>
  }`
})
export class SettingsComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  auth = inject(AuthService);
  s: Shop | null = null;
  busy = signal(false);
  err = signal('');
  newType = ''; curPw = ''; newPw = '';

  ngOnInit() { this.api.shop().subscribe({ next: s => this.s = { ...s, productTypes: [...s.productTypes] }, error: e => this.toast.err(e) }); }

  addType(ev?: Event) {
    ev?.preventDefault();
    const t = this.newType.trim();
    if (!t || !this.s) return;
    if (!this.s.productTypes.some(x => x.toLowerCase() === t.toLowerCase())) this.s.productTypes = [...this.s.productTypes, t];
    this.newType = '';
  }
  removeType(t: string) { if (this.s && this.s.productTypes.length > 1) this.s.productTypes = this.s.productTypes.filter(x => x !== t); }

  save() {
    if (!this.s) return;
    this.busy.set(true); this.err.set('');
    this.api.updateShop(this.s).subscribe({
      next: r => { this.busy.set(false); this.auth.setShop(r); this.s = { ...r, productTypes: [...r.productTypes] }; this.toast.ok('Settings saved'); },
      error: e => { this.busy.set(false); this.err.set(ToastService.message(e)); }
    });
  }

  upload(kind: 'logo' | 'proof', ev: Event) {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0];
    if (!f) return;
    (kind === 'logo' ? this.api.uploadLogo(f) : this.api.uploadProof(f)).subscribe({
      next: r => { this.auth.setShop(r); this.s = { ...r, productTypes: this.s?.productTypes ?? r.productTypes }; this.toast.ok(kind === 'logo' ? 'Logo updated' : 'Proof uploaded'); input.value = ''; },
      error: e => { this.toast.err(e); input.value = ''; }
    });
  }
  viewProof() { this.api.proofBlob().subscribe(b => openBlob(b)); }

  changePw() {
    this.api.changePassword(this.curPw, this.newPw).subscribe({
      next: () => { this.toast.ok('Password changed'); this.curPw = ''; this.newPw = ''; },
      error: e => this.toast.err(e)
    });
  }
}
