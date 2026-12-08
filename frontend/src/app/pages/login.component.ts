import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { ToastService } from '../core/toast.service';

@Component({
  selector: 'app-login',
  imports: [FormsModule, RouterLink],
  template: `
  <div class="auth-wrap">
    <form class="auth-card" (ngSubmit)="submit()" #f="ngForm">
      <h1>Sign in</h1>
      <p class="muted">Manage your inventory, billing and reports.</p>
      <div class="grid mt">
        <label class="f">Email
          <input type="email" name="email" [(ngModel)]="email" required autocomplete="username" />
        </label>
        <label class="f">Password
          <input type="password" name="password" [(ngModel)]="password" required autocomplete="current-password" />
        </label>
        @if (error()) { <div class="err-text">{{ error() }}</div> }
        <button class="btn lg" [disabled]="busy() || f.invalid">{{ busy() ? 'Signing in…' : 'Sign in' }}</button>
      </div>
      <p class="muted center mt">New shop? <a routerLink="/register">Register your shop</a></p>
    </form>
  </div>`
})
export class LoginComponent {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private router = inject(Router);
  private toast = inject(ToastService);
  email = ''; password = '';
  busy = signal(false);
  error = signal('');

  async submit() {
    this.busy.set(true); this.error.set('');
    try {
      const r = await firstValueFrom(this.api.login(this.email, this.password));
      this.auth.apply(r);
      this.router.navigateByUrl(r.user.role === 'ADMIN' ? '/dashboard' : '/billing');
    } catch (e) {
      this.error.set(ToastService.message(e, 'Could not sign in'));
    } finally { this.busy.set(false); }
  }
}
