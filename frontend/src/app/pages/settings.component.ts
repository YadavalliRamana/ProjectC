import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { openBlob } from '../core/format';
import { Shop } from '../core/models';
import { ToastService } from '../core/toast.service';
import { DropzoneComponent } from '../shared/dropzone.component';
import { IconComponent } from '../shared/icon.component';

@Component({
  selector: 'app-settings',
  imports: [FormsModule, DropzoneComponent, IconComponent],
  template: `
  <div class="page-head"><div><h1>Shop settings</h1><div class="sub">Shop profile, invoice defaults, logo and business proof.</div></div></div>
  @if (s) {
  <div class="grid" style="max-width:980px;gap:20px">
    <form class="card" (ngSubmit)="save()" #f="ngForm">
      <div class="setting-sec" style="margin-bottom:24px">
        <div class="desc"><h2 style="margin:0">Shop profile</h2><p>Shown on every invoice.</p></div>
        <div class="grid g2">
          <label class="f span-all">Shop name *<input name="shopName" [(ngModel)]="s.shopName" required maxlength="120" /></label>
          <label class="f">Email *<input type="email" name="email" [(ngModel)]="s.email" required /></label>
          <label class="f">Phone *<input name="phone" [(ngModel)]="s.phone" required maxlength="20" /></label>
          <label class="f span-all">Address *<input name="addr" [(ngModel)]="s.addressLine" required maxlength="200" /></label>
          <label class="f">City *<input name="city" [(ngModel)]="s.city" required /></label>
          <label class="f">State *<input name="state" [(ngModel)]="s.state" required /></label>
          <label class="f">Pincode *<input name="pin" [(ngModel)]="s.pincode" required maxlength="12" /></label>
          <label class="f">Country<input name="country" [(ngModel)]="s.country" /></label>
        </div>
      </div>
      <div class="setting-sec" style="margin-bottom:24px;padding-top:24px;border-top:1px solid var(--line)">
        <div class="desc"><h2 style="margin:0">Billing and stock</h2><p>Tax, currency and invoice defaults.</p></div>
        <div class="grid g2">
          <label class="f">Tax ID (GSTIN)<input name="taxId" [(ngModel)]="s.taxId" maxlength="30" /></label>
          <label class="f">Tax name<input name="taxLabel" [(ngModel)]="s.taxLabel" maxlength="12" /></label>
          <label class="f">Tax % on bills<small>added on top of item prices</small><input type="number" name="tax" [(ngModel)]="s.taxPercent" min="0" max="100" step="0.01" required /></label>
          <label class="f">Currency<small>&nbsp;</small><input name="cur" [(ngModel)]="s.currency" maxlength="5" required /></label>
          <label class="f">Time zone<small>used for daily/weekly reports</small><input name="tz" [(ngModel)]="s.timezone" required /></label>
          <label class="f">Invoice prefix<small>&nbsp;</small><input name="prefix" [(ngModel)]="s.invoicePrefix" required pattern="[A-Za-z0-9]{1,8}" /></label>
          <label class="f">Default low-stock threshold<input type="number" name="th" [(ngModel)]="s.defaultLowStockThreshold" min="0" required /></label>
          <label class="f">Invoice footer<input name="footer" [(ngModel)]="s.invoiceFooter" maxlength="200" /></label>
        </div>
      </div>
      <div class="setting-sec" style="padding-top:24px;border-top:1px solid var(--line)">
        <div class="desc"><h2 style="margin:0">Product types</h2><p>Categories available in inventory and billing.</p></div>
        <div>
          <div class="chips">
            @for (t of s.productTypes; track t) { <span class="chip">{{ t }} <button type="button" (click)="removeType(t)" aria-label="Remove">×</button></span> }
          </div>
          @if (suggestions().length) {
            <div class="muted mt" style="font-size:12.5px">Suggested for menswear, click to add:</div>
            <div class="chips" style="margin-top:6px">@for (t of suggestions(); track t) { <button type="button" class="fchip" (click)="newType = t; addType()">+ {{ t }}</button> }</div>
          }
          <div class="row mt"><input class="inline" style="max-width:240px" placeholder="Add a type, e.g. Jacket" [(ngModel)]="newType" name="newType" (keydown.enter)="addType($event)" />
            <button type="button" class="btn soft sm" (click)="addType()"><app-icon name="plus" /> Add</button></div>
        </div>
      </div>
      @if (err()) { <div class="alert-box mt"><app-icon name="alert" />{{ err() }}</div> }
      <div class="row mt" style="justify-content:flex-end"><button class="btn" [disabled]="f.invalid || busy()">Save changes</button></div>
    </form>

    <div class="card">
      <div class="setting-sec">
        <div class="desc"><h2 style="margin:0">Logo and business proof</h2><p>Stored securely with your shop account.</p></div>
        <div class="grid g2">
          <div>
            <h3>Shop logo</h3>
            @if (auth.logoUrl(); as l) { <img [src]="l" alt="logo" style="max-height:80px;max-width:100%;border:1px solid var(--line);border-radius:12px;padding:6px;background:#fff;margin-bottom:10px" /> }
            <app-dropzone accept="image/png,image/jpeg,image/webp" icon="image" title="Upload new logo" hint="PNG, JPG or WebP · up to 2 MB" (picked)="upload('logo', $event)" />
          </div>
          <div>
            <h3>Business proof</h3>
            @if (s.hasProof) { <div class="row" style="margin-bottom:10px"><span class="badge green dot">Uploaded</span> {{ s.proofName }} <button class="btn ghost sm" (click)="viewProof()"><app-icon name="eye" /> View</button></div> }
            @else { <div class="muted" style="margin-bottom:10px">Not uploaded</div> }
            <app-dropzone accept="application/pdf,image/png,image/jpeg" icon="file" title="Upload proof" hint="GST certificate / licence · PDF, PNG or JPG · up to 5 MB" (picked)="upload('proof', $event)" />
          </div>
        </div>
      </div>
    </div>

    <form class="card" (ngSubmit)="changePw()" #pf="ngForm">
      <div class="setting-sec">
        <div class="desc"><h2 style="margin:0">Change my password</h2><p>Use at least 8 characters.</p></div>
        <div class="grid g2" style="align-items:end">
          <label class="f">Current password<input type="password" name="cur" [(ngModel)]="curPw" required autocomplete="current-password" /></label>
          <label class="f">New password<input type="password" name="new" [(ngModel)]="newPw" required minlength="8" autocomplete="new-password" /></label>
          <div><button class="btn" [disabled]="pf.invalid">Change password</button></div>
        </div>
      </div>
    </form>
  </div>
  } @else {
    <div class="card" style="max-width:980px"><div class="skel" style="height:24px;width:30%"></div><div class="skel" style="height:200px;margin-top:18px"></div></div>
  }`
})
export class SettingsComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  auth = inject(AuthService);
  s: Shop | null = null;
  busy = signal(false);
  err = signal('');
  readonly suggest = ['Shirt', 'T-Shirt', 'Polo T-Shirt', 'Pant', 'Jeans', 'Trousers', 'Shorts', 'Track Pants', 'Innerwear', 'Boxers', 'Briefs', 'Vests', 'Hoodie', 'Sweater', 'Jacket', 'Blazer', 'Kurta', 'Socks'];
  suggestions() { const have = (this.s?.productTypes ?? []).map(x => x.toLowerCase()); return this.suggest.filter(t => !have.includes(t.toLowerCase())); }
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

  upload(kind: 'logo' | 'proof', f: File | null) {
    if (!f) return;
    (kind === 'logo' ? this.api.uploadLogo(f) : this.api.uploadProof(f)).subscribe({
      next: r => { this.auth.setShop(r); this.s = { ...r, productTypes: this.s?.productTypes ?? r.productTypes }; this.toast.ok(kind === 'logo' ? 'Logo updated' : 'Proof uploaded'); },
      error: e => this.toast.err(e)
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
