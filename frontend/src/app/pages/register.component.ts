import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { ToastService } from '../core/toast.service';

@Component({
  selector: 'app-register',
  imports: [FormsModule, RouterLink],
  template: `
  <div class="auth-wrap">
    <div class="auth-card wide">
      <h1>Register your shop</h1>
      <p class="muted">Create your shop account. The login you create here is the owner (admin) login; you can add staff later.</p>
      <div class="steps"><span [class.on]="step() >= 1"></span><span [class.on]="step() >= 2"></span><span [class.on]="step() >= 3"></span></div>

      @if (step() === 1) {
        <form (ngSubmit)="next()" #f1="ngForm">
          <h2>1. Shop details</h2>
          <div class="grid g2">
            <label class="f" style="grid-column:1/-1">Shop name *<input name="shopName" [(ngModel)]="m.shopName" required maxlength="120" /></label>
            <label class="f" style="grid-column:1/-1">Address *<input name="addressLine" [(ngModel)]="m.addressLine" required maxlength="200" /></label>
            <label class="f">City *<input name="city" [(ngModel)]="m.city" required /></label>
            <label class="f">State *<input name="state" [(ngModel)]="m.state" required /></label>
            <label class="f">Pincode *<input name="pincode" [(ngModel)]="m.pincode" required maxlength="12" /></label>
            <label class="f">Shop phone *<input name="shopPhone" [(ngModel)]="m.shopPhone" required maxlength="20" /></label>
            <label class="f" style="grid-column:1/-1">GST / Tax ID <small>optional, printed on invoices</small><input name="taxId" [(ngModel)]="m.taxId" maxlength="30" /></label>
          </div>
          <div class="row mt" style="justify-content:space-between">
            <a routerLink="/login">Already registered?</a>
            <button class="btn" [disabled]="f1.invalid">Next</button>
          </div>
        </form>
      }

      @if (step() === 2) {
        <form (ngSubmit)="register()" #f2="ngForm">
          <h2>2. Owner account</h2>
          <div class="grid g2">
            <label class="f">Your name *<input name="ownerName" [(ngModel)]="m.ownerName" required maxlength="80" /></label>
            <label class="f">Your phone<input name="ownerPhone" [(ngModel)]="m.ownerPhone" maxlength="20" /></label>
            <label class="f" style="grid-column:1/-1">Email (your login) *<input type="email" name="email" [(ngModel)]="m.email" required autocomplete="username" /></label>
            <label class="f">Password *<small>at least 8 characters</small>
              <input type="password" name="password" [(ngModel)]="m.password" required minlength="8" maxlength="72" autocomplete="new-password" /></label>
            <label class="f">Confirm password *<input type="password" name="confirm" [(ngModel)]="confirm" required autocomplete="new-password" /></label>
          </div>
          @if (confirm && confirm !== m.password) { <div class="err-text mt">Passwords do not match</div> }
          @if (error()) { <div class="err-text mt">{{ error() }}</div> }
          <div class="row mt" style="justify-content:space-between">
            <button type="button" class="btn ghost" (click)="step.set(1)">Back</button>
            <button class="btn" [disabled]="f2.invalid || confirm !== m.password || busy()">{{ busy() ? 'Creating…' : 'Create account' }}</button>
          </div>
        </form>
      }

      @if (step() === 3) {
        <h2>3. Logo and business proof</h2>
        <p class="muted">Both are optional now and can be added later in Shop Settings. Logo: PNG/JPG/WebP up to 2 MB. Proof (GST certificate / licence): PDF/PNG/JPG up to 5 MB.</p>
        <div class="grid g2">
          <label class="f">Shop logo<input type="file" accept="image/png,image/jpeg,image/webp" (change)="logo = pick($event)" /></label>
          <label class="f">Business proof<input type="file" accept="application/pdf,image/png,image/jpeg" (change)="proof = pick($event)" /></label>
        </div>
        @if (error()) { <div class="err-text mt">{{ error() }}</div> }
        <div class="row mt" style="justify-content:flex-end">
          <button class="btn ghost" (click)="finish()">Skip for now</button>
          <button class="btn" [disabled]="busy() || (!logo && !proof)" (click)="upload()">{{ busy() ? 'Uploading…' : 'Upload and continue' }}</button>
        </div>
      }
    </div>
  </div>`
})
export class RegisterComponent {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private router = inject(Router);
  private toast = inject(ToastService);
  step = signal(1);
  busy = signal(false);
  error = signal('');
  confirm = '';
  logo: File | null = null;
  proof: File | null = null;
  m = { shopName: '', addressLine: '', city: '', state: '', pincode: '', shopPhone: '', taxId: '',
        ownerName: '', ownerPhone: '', email: '', password: '' };

  next() { this.step.set(2); }
  pick(e: Event) { return (e.target as HTMLInputElement).files?.[0] ?? null; }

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
