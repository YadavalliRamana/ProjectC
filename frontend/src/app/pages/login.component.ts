import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { ThemeService } from '../core/theme.service';
import { ToastService } from '../core/toast.service';
import { AuthHeroComponent } from '../shared/auth-hero.component';
import { IconComponent } from '../shared/icon.component';

@Component({
  selector: 'app-login',
  imports: [FormsModule, RouterLink, AuthHeroComponent, IconComponent],
  template: `
  <div class="auth">
    <app-auth-hero />
    <div class="auth-form-side">
      <button class="icon-btn bordered auth-theme" type="button" (click)="theme.toggle()" aria-label="Toggle theme"><app-icon [name]="theme.theme() === 'dark' ? 'sun' : 'moon'" /></button>
      <form class="auth-card" (ngSubmit)="submit()" #f="ngForm">
        <div class="mini-brand"><div class="brand-mark"><app-icon name="shirt" [size]="22" /></div> WearShop</div>
        <h1>Welcome back</h1>
        <p class="muted">Sign in to manage your inventory, billing and reports.</p>
        <div class="grid mt">
          <label class="f">Email
            <span class="field-icon"><app-icon name="mail" /><input type="email" name="email" [(ngModel)]="email" required autocomplete="username" placeholder="you@shop.com" /></span>
          </label>
          <label class="f">Password
            <span class="field-icon"><app-icon name="lock" />
              <input [type]="show() ? 'text' : 'password'" name="password" [(ngModel)]="password" required autocomplete="current-password" placeholder="••••••••" />
              <button type="button" class="icon-btn eye" (click)="show.set(!show())" [attr.aria-label]="show() ? 'Hide password' : 'Show password'"><app-icon [name]="show() ? 'eyeoff' : 'eye'" /></button>
            </span>
          </label>
          @if (error()) { <div class="alert-box"><app-icon name="alert" />{{ error() }}</div> }
          <button class="btn lg block" [disabled]="busy() || f.invalid">{{ busy() ? 'Signing in…' : 'Sign in' }}</button>
        </div>
        <p class="muted center mt">New shop? <a routerLink="/register">Register your shop</a></p>
      </form>
    </div>
  </div>`
})
export class LoginComponent {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private router = inject(Router);
  theme = inject(ThemeService);
  email = ''; password = '';
  show = signal(false);
  busy = signal(false);
  error = signal('');

  async submit() {
    this.busy.set(true); this.error.set('');
    try {
      const r = await firstValueFrom(this.api.login(this.email, this.password));
      this.auth.apply(r);
      this.router.navigateByUrl('/dashboard');
    } catch (e) {
      this.error.set(ToastService.message(e, 'Could not sign in'));
    } finally { this.busy.set(false); }
  }
}
