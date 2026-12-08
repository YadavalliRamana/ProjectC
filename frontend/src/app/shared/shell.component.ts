import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/auth.service';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <div class="shell">
      <aside class="side" [class.open]="menu()">
        <div class="brand">
          @if (auth.logoUrl(); as l) { <img [src]="l" alt="logo" class="brand-logo" /> }
          @else { <div class="brand-mark">{{ initial() }}</div> }
          <div class="brand-name">{{ auth.shop()?.shopName }}</div>
        </div>
        <nav (click)="menu.set(false)">
          @if (auth.isAdmin()) {
            <a routerLink="/dashboard" routerLinkActive="active">Dashboard</a>
          }
          <a routerLink="/billing" routerLinkActive="active">New Bill</a>
          <a routerLink="/invoices" routerLinkActive="active">Invoices</a>
          <a routerLink="/inventory" routerLinkActive="active">Inventory</a>
          @if (auth.isAdmin()) {
            <a routerLink="/staff" routerLinkActive="active">Staff</a>
            <a routerLink="/settings" routerLinkActive="active">Shop Settings</a>
          }
        </nav>
        <div class="side-foot">
          <div class="who">
            <strong>{{ auth.user()?.name }}</strong>
            <span class="muted">{{ auth.user()?.role === 'ADMIN' ? 'Admin' : 'Staff' }}</span>
          </div>
          <button class="btn ghost sm" (click)="auth.logout()">Sign out</button>
        </div>
      </aside>
      <div class="main">
        <header class="topbar">
          <button class="btn ghost sm menu-btn" (click)="menu.set(!menu())" aria-label="Menu">☰</button>
          <span class="topbar-title">{{ auth.shop()?.shopName }}</span>
        </header>
        <main class="content"><router-outlet /></main>
      </div>
    </div>`
})
export class ShellComponent {
  auth = inject(AuthService);
  router = inject(Router);
  menu = signal(false);
  initial = computed(() => (this.auth.shop()?.shopName ?? 'S').charAt(0).toUpperCase());
}
