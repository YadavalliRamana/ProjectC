import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { ThemeService } from '../core/theme.service';
import { ToastService } from '../core/toast.service';
import { AuthHeroComponent } from '../shared/auth-hero.component';
import { DropzoneComponent } from '../shared/dropzone.component';
import { IconComponent } from '../shared/icon.component';

@Component({
  selector: 'app-register',
  imports: [FormsModule, RouterLink, AuthHeroComponent, DropzoneComponent, IconComponent],
  template: `
  <div class="auth">
    <app-auth-hero />
    <div class="auth-form-side">
      <button class="icon-btn bordered auth-theme" type="button" (click)="theme.toggle()" aria-label="Toggle theme"><app-icon [name]="theme.theme() === 'dark' ? 'sun' : 'moon'" /></button>
      <div class="auth-card wide">
        <div class="mini-brand"><div class="brand-mark"><app-icon name="shirt" [size]="22" /></div> WearShop</div>
        <h1>Register your shop</h1>
        <p class="muted">Create your shop account. The login you create here is the owner (admin) login; you can add staff later.</p>
        <div class="stepper-h">
          <div class="s" [class.on]="step() === 1" [class.done]="step() > 1"><b>@if (step() > 1) { <app-icon name="check" [size]="14" /> } @else { 1 }</b> Shop</div>
          <div class="bar" [class.on]="step() > 1"></div>
          <div class="s" [class.on]="step() === 2" [class.done]="step() > 2"><b>@if (step() > 2) { <app-icon name="check" [size]="14" /> } @else { 2 }</b> Owner</div>
          <div class="bar" [class.on]="step() > 2"></div>
          <div class="s" [class.on]="step() === 3"><b>3</b> Branding</div>
        </div>

        @if (step() === 1) {
          <form (ngSubmit)="next()" #f1="ngForm">
            <h2>1. Shop details</h2>
            <div class="grid g2">
              <label class="f span-all">Shop name *<input name="shopName" [(ngModel)]="m.shopName" required maxlength="120" /></label>
              <label class="f span-all">Address *<input name="addressLine" [(ngModel)]="m.addressLine" required maxlength="200" /></label>
              <label class="f">City *<input name="city" [(ngModel)]="m.city" required /></label>
              <label class="f">State *<input name="state" [(ngModel)]="m.state" required /></label>
              <label class="f">Pincode *<input name="pincode" [(ngModel)]="m.pincode" required maxlength="12" /></label>
              <label class="f">Shop phone *<input name="shopPhone" [(ngModel)]="m.shopPhone" required maxlength="20" /></label>
              <label class="f span-all">GST / Tax ID <small>optional, printed on invoices</small><input name="taxId" [(ngModel)]="m.taxId" maxlength="30" /></label>
            </div>
            <div class="row mt" style="justify-content:space-between">
              <a routerLink="/login">Already registered?</a>
              <button class="btn" [disabled]="f1.invalid">Next <app-icon name="right" /></button>
            </div>
          </form>
        }

        @if (step() === 2) {
          <form (ngSubmit)="register()" #f2="ngForm">
            <h2>2. Owner account</h2>
            <div class="grid g2">
              <label class="f">Your name *<input name="ownerName" [(ngModel)]="m.ownerName" required maxlength="80" /></label>
              <label class="f">Your phone<input name="ownerPhone" [(ngModel)]="m.ownerPhone" maxlength="20" /></label>
              <label class="f span-all">Email (your login) *<input type="email" name="email" [(ngModel)]="m.email" required autocomplete="username" /></label>
              <label class="f">Password *<small>at least 8 characters</small>
                <input type="password" name="password" [(ngModel)]="m.password" required minlength="8" maxlength="72" autocomplete="new-password" /></label>
              <label class="f">Confirm password *<small>&nbsp;</small><input type="password" name="confirm" [(ngModel)]="confirm" required autocomplete="new-password" /></label>
            </div>
            @if (confirm && confirm !== m.password) { <div class="err-text mt">Passwords do not match</div> }
            @if (error()) { <div class="alert-box mt"><app-icon name="alert" />{{ error() }}</div> }
            <div class="row mt" style="justify-content:space-between">
              <button type="button" class="btn ghost" (click)="step.set(1)"><app-icon name="left" /> Back</button>
              <button class="btn" [disabled]="f2.invalid || confirm !== m.password || busy()">{{ busy() ? 'Creating…' : 'Create account' }}</button>
            </div>
          </form>
        }

        @if (step() === 3) {
          <h2>3. Logo and business proof</h2>
          <p class="muted">Both are optional now and can be added later in Shop Settings.</p>
          <div class="grid g2">
            <div><h3>Shop logo</h3>
              <app-dropzone accept="image/png,image/jpeg,image/webp" icon="image" title="Drop your logo" hint="PNG, JPG or WebP · up to 2 MB" (picked)="logo = $event" /></div>
            <div><h3>Business proof</h3>
              <app-dropzone accept="application/pdf,image/png,image/jpeg" icon="file" title="Drop GST certificate / licence" hint="PDF, PNG or JPG · up to 5 MB" (picked)="proof = $event" /></div>
          </div>
          @if (error()) { <div class="alert-box mt"><app-icon name="alert" />{{ error() }}</div> }
          <div class="row mt" style="justify-content:flex-end">
            <button class="btn ghost" (click)="finish()">Skip for now</button>
            <button class="btn" [disabled]="busy() || (!logo && !proof)" (click)="upload()">{{ busy() ? 'Uploading…' : 'Upload and continue' }}</button>
          </div>
        }
      </div>
    </div>
  </div>`
})
export class RegisterComponent {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private router = inject(Router);
  private toast = inject(ToastService);
  theme = inject(ThemeService);
  step = signal(1);
  busy = signal(false);
  error = signal('');
  confirm = '';
  logo: File | null = null;
  proof: File | null = null;
  m = { shopName: '', addressLine: '', city: '', state: '', pincode: '', shopPhone: '', taxId: '',
        ownerName: '', ownerPhone: '', email: '', password: '' };

  next() { this.step.set(2); }

  async register() {
    this.busy.set(true); this.error.set('');
    try {
      this.auth.apply(await firstValueFrom(this.api.register(this.m)));
      this.step.set(3);
    } catch (e) { this.error.set(ToastService.message(e, 'Could not create the account')); }
    finally { this.busy.set(false); }
  }

  async upload() {
    this.busy.set(true); this.error.set('');
    try {
      if (this.logo) this.auth.setShop(await firstValueFrom(this.api.uploadLogo(this.logo)));
      if (this.proof) this.auth.setShop(await firstValueFrom(this.api.uploadProof(this.proof)));
      this.finish();
    } catch (e) { this.error.set(ToastService.message(e, 'Upload failed')); }
    finally { this.busy.set(false); }
  }

  finish() { this.toast.ok('Welcome! Your shop is ready.'); this.router.navigateByUrl('/dashboard'); }
}
