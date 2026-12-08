import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from './api.service';
import { AuthResponse, Shop, User } from './models';

const AT = 'ws_access', RT = 'ws_refresh';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private api = inject(ApiService);
  private router = inject(Router);

  readonly user = signal<User | null>(null);
  readonly shop = signal<Shop | null>(null);
  readonly logoUrl = signal<string | null>(null);
  readonly isAdmin = computed(() => this.user()?.role === 'ADMIN');
  readonly loggedIn = computed(() => !!this.user());

  private refreshing: Promise<boolean> | null = null;

  get accessToken() { return localStorage.getItem(AT); }
  get refreshToken() { return localStorage.getItem(RT); }

  /** Called once at app start: restore the session if a token exists. */
  async init() {
    if (!this.accessToken && !this.refreshToken) return;
    try {
      const me = await firstValueFrom(this.api.me());
      this.user.set(me.user);
      this.shop.set(me.shop);
      this.loadLogo();
    } catch {
      if (!(await this.tryRefresh())) this.clear();
    }
  }

  apply(r: AuthResponse) {
    localStorage.setItem(AT, r.accessToken);
    localStorage.setItem(RT, r.refreshToken);
    this.user.set(r.user);
    this.shop.set(r.shop);
    this.loadLogo();
  }

  /** Single in-flight refresh shared by all failing requests. */
  tryRefresh(): Promise<boolean> {
    const rt = this.refreshToken;
    if (!rt) return Promise.resolve(false);
    if (!this.refreshing) {
      this.refreshing = firstValueFrom(this.api.refresh(rt))
        .then(r => { this.apply(r); return true; })
        .catch(() => false)
        .finally(() => { this.refreshing = null; });
    }
    return this.refreshing;
  }

  async logout() {
    const rt = this.refreshToken;
    try { await firstValueFrom(this.api.logout(rt)); } catch { /* token may already be expired */ }
    this.clear();
    this.router.navigateByUrl('/login');
  }

  clear() {
    localStorage.removeItem(AT);
    localStorage.removeItem(RT);
    this.user.set(null);
    this.shop.set(null);
    const u = this.logoUrl();
    if (u) URL.revokeObjectURL(u);
    this.logoUrl.set(null);
  }

  setShop(s: Shop) {
    const hadLogo = this.shop()?.hasLogo;
    this.shop.set(s);
    if (s.hasLogo !== hadLogo || s.hasLogo) this.loadLogo();
  }

  loadLogo() {
    const old = this.logoUrl();
    if (!this.shop()?.hasLogo) { if (old) URL.revokeObjectURL(old); this.logoUrl.set(null); return; }
    this.api.logoBlob().subscribe({
      next: b => { if (old) URL.revokeObjectURL(old); this.logoUrl.set(URL.createObjectURL(b)); },
      error: () => this.logoUrl.set(null)
    });
  }
}
