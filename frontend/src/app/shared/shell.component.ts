import { Component, computed, effect, ElementRef, HostListener, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { toSignal } from '@angular/core/rxjs-interop';
import { AuthService } from '../core/auth.service';
import { ThemeService } from '../core/theme.service';
import { IconComponent } from './icon.component';

interface Cmd { id: string; label: string; icon: string; hint?: string; admin?: boolean; run: () => void; }

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, FormsModule, IconComponent],
  template: `
    <div class="shell" [class.collapsed]="collapsed()">
      <aside class="side" [class.open]="menu()">
        <div class="brand">
          @if (auth.logoUrl(); as l) { <img [src]="l" alt="logo" class="brand-logo" /> }
          @else { <div class="brand-mark">{{ initial() }}</div> }
          <div style="min-width:0"><div class="brand-name">{{ auth.shop()?.shopName }}</div><div class="brand-sub">Shop manager</div></div>
        </div>
        <nav (click)="menu.set(false)">
          <div class="nav-label">Overview</div>
          <a routerLink="/dashboard" routerLinkActive="active"><app-icon name="dashboard" /><span>{{ auth.isAdmin() ? 'Dashboard' : 'My Dashboard' }}</span></a>
          <div class="nav-label">Sales</div>
          <a routerLink="/billing" routerLinkActive="active"><app-icon name="cart" /><span>New Bill</span></a>
          @if (auth.isAdmin()) { <a routerLink="/invoices" routerLinkActive="active"><app-icon name="receipt" /><span>Invoices</span></a> }
          <div class="nav-label">Stock</div>
          <a routerLink="/inventory" routerLinkActive="active"><app-icon name="box" /><span>Inventory</span></a>
          @if (auth.isAdmin()) {
            <div class="nav-label">Admin</div>
            <a routerLink="/staff" routerLinkActive="active"><app-icon name="users" /><span>Staff</span></a>
            <a routerLink="/settings" routerLinkActive="active"><app-icon name="settings" /><span>Shop Settings</span></a>
          }
        </nav>
        <button class="icon-btn collapse-btn" style="color:var(--side-text);width:auto;margin:0 10px 8px;justify-content:flex-start;padding:0 12px;gap:10px;display:flex;align-items:center" (click)="toggleCollapse()" [attr.aria-label]="collapsed() ? 'Expand sidebar' : 'Collapse sidebar'">
          <app-icon name="sidebar" /> @if (!collapsed()) { <span style="font-size:13px">Collapse</span> }
        </button>
        <div class="side-foot">
          <span class="avatar sm">{{ userInitial() }}</span>
          <div class="who"><span style="color:#fff;font-size:13px;font-weight:600">{{ auth.user()?.name }}</span><span>{{ auth.user()?.role === 'ADMIN' ? 'Admin' : 'Staff' }}</span></div>
          <button class="icon-btn" (click)="auth.logout()" aria-label="Sign out" data-tip="Sign out"><app-icon name="logout" /></button>
        </div>
      </aside>
      <div class="backdrop" [class.on]="menu()" (click)="menu.set(false)"></div>

      <div class="main">
        <header class="topbar">
          <button class="icon-btn bordered menu-btn" (click)="menu.set(!menu())" aria-label="Menu"><app-icon name="menu" /></button>
          <div class="crumb"><small>{{ auth.shop()?.shopName }} /</small>{{ title() }}</div>
          <span class="grow"></span>
          <button class="searchbox" (click)="openPalette()" aria-label="Open command palette"><app-icon name="search" /><span>Search or jump to…</span><kbd>Ctrl K</kbd></button>
          <button class="icon-btn bordered" (click)="theme.toggle()" [attr.aria-label]="theme.theme() === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'" data-tip="Toggle theme">
            <app-icon [name]="theme.theme() === 'dark' ? 'sun' : 'moon'" />
          </button>
          <div style="position:relative">
            <button class="avatar" style="border:0;cursor:pointer" (click)="userMenu.set(!userMenu())" aria-label="Account menu">{{ userInitial() }}</button>
            @if (userMenu()) {
              <div class="menu-pop" (click)="userMenu.set(false)">
                <div class="head"><strong>{{ auth.user()?.name }}</strong><small>{{ auth.user()?.email }}</small>
                  <span class="badge blue" style="margin-top:6px">{{ auth.user()?.role === 'ADMIN' ? 'Admin' : 'Staff' }}</span></div>
                @if (auth.isAdmin()) { <a routerLink="/settings"><app-icon name="settings" /> Shop settings</a> }
                <button (click)="theme.toggle()"><app-icon [name]="theme.theme() === 'dark' ? 'sun' : 'moon'" /> {{ theme.theme() === 'dark' ? 'Light mode' : 'Dark mode' }}</button>
                <button (click)="auth.logout()"><app-icon name="logout" /> Sign out</button>
              </div>
            }
          </div>
        </header>
        <main class="content"><router-outlet /></main>
      </div>
    </div>

    @if (palette()) {
      <div class="overlay" style="align-items:start" (click)="palette.set(false)">
        <div class="palette" role="dialog" aria-label="Command palette" (click)="$event.stopPropagation()">
          <input #pi placeholder="Type a command or page name…" [ngModel]="pq()" (ngModelChange)="pq.set($event); sel.set(0)" (keydown)="onKey($event)" />
          <ul>
            @for (c of filtered(); track c.id; let i = $index) {
              <li [class.on]="i === sel()" (mouseenter)="sel.set(i)" (click)="exec(c)"><app-icon [name]="c.icon" />{{ c.label }}<small>{{ c.hint }}</small></li>
            } @empty { <li style="cursor:default;color:var(--muted)">No matching commands</li> }
          </ul>
          <div class="foot"><span><kbd>↑</kbd> <kbd>↓</kbd> navigate</span><span><kbd>Enter</kbd> open</span><span><kbd>Esc</kbd> close</span></div>
        </div>
      </div>
    }`
})
export class ShellComponent {
  auth = inject(AuthService);
  theme = inject(ThemeService);
  router = inject(Router);
  menu = signal(false);
  userMenu = signal(false);
  collapsed = signal(localStorage.getItem('ws.collapsed') === '1');
  palette = signal(false);
  pq = signal('');
  sel = signal(0);
  private pi = viewChild<ElementRef<HTMLInputElement>>('pi');
  constructor() { effect(() => this.pi()?.nativeElement.focus()); }

  initial = computed(() => (this.auth.shop()?.shopName ?? 'S').charAt(0).toUpperCase());
  userInitial = computed(() => (this.auth.user()?.name ?? '?').trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase());

  private url = toSignal(this.router.events.pipe(filter(e => e instanceof NavigationEnd), map(() => this.router.url)), { initialValue: this.router.url });
  title = computed(() => {
    const u = this.url();
    const map: [string, string][] = [['/dashboard', 'Dashboard'], ['/billing', 'New bill'], ['/invoices/', 'Invoice'], ['/invoices', 'Invoices'],
      ['/inventory/bulk', 'Bulk upload'], ['/inventory/new', 'Add item'], ['/inventory/', 'Edit item'], ['/inventory', 'Inventory'], ['/staff', 'Staff'], ['/settings', 'Shop settings']];
    return map.find(([p]) => u.startsWith(p))?.[1] ?? '';
  });

  private commands = computed<Cmd[]>(() => {
    const go = (p: string) => () => this.router.navigateByUrl(p);
    return [
      { id: 'dash', label: this.auth.isAdmin() ? 'Go to Dashboard' : 'My dashboard', icon: 'dashboard', hint: 'Reports', run: go('/dashboard') },
      { id: 'bill', label: 'New bill', icon: 'cart', hint: 'Billing', run: go('/billing') },
      { id: 'inv', label: 'View invoices', icon: 'receipt', hint: 'Billing', admin: true, run: go('/invoices') },
      { id: 'stock', label: 'Inventory', icon: 'box', hint: 'Stock', run: go('/inventory') },
      { id: 'add', label: 'Add an item', icon: 'plus', hint: 'Stock', run: go('/inventory/new') },
      { id: 'bulk', label: 'Bulk upload inventory', icon: 'upload', hint: 'Stock', admin: true, run: go('/inventory/bulk') },
      { id: 'staff', label: 'Manage staff', icon: 'users', hint: 'Admin', admin: true, run: go('/staff') },
      { id: 'set', label: 'Shop settings', icon: 'settings', hint: 'Admin', admin: true, run: go('/settings') },
      { id: 'theme', label: 'Toggle dark mode', icon: this.theme.theme() === 'dark' ? 'sun' : 'moon', hint: 'Appearance', run: () => this.theme.toggle() },
      { id: 'out', label: 'Sign out', icon: 'logout', hint: 'Account', run: () => this.auth.logout() }
    ].filter(c => !c.admin || this.auth.isAdmin());
  });
  filtered = computed(() => {
    const q = this.pq().trim().toLowerCase();
    return this.commands().filter(c => !q || c.label.toLowerCase().includes(q) || (c.hint ?? '').toLowerCase().includes(q));
  });

  toggleCollapse() { const v = !this.collapsed(); this.collapsed.set(v); localStorage.setItem('ws.collapsed', v ? '1' : '0'); }
  openPalette() { this.pq.set(''); this.sel.set(0); this.palette.set(true); this.userMenu.set(false); }
  exec(c: Cmd) { this.palette.set(false); c.run(); }
  onKey(e: KeyboardEvent) {
    const n = this.filtered().length;
    if (e.key === 'ArrowDown') { e.preventDefault(); this.sel.set(n ? (this.sel() + 1) % n : 0); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); this.sel.set(n ? (this.sel() - 1 + n) % n : 0); }
    else if (e.key === 'Enter') { e.preventDefault(); const c = this.filtered()[this.sel()]; if (c) this.exec(c); }
  }

  @HostListener('document:keydown', ['$event'])
  keys(e: KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); this.palette() ? this.palette.set(false) : this.openPalette(); }
    else if (e.key === 'Escape') { this.palette.set(false); this.userMenu.set(false); this.menu.set(false); }
  }
  @HostListener('document:click', ['$event'])
  outside(e: MouseEvent) { if (this.userMenu() && !(e.target as HTMLElement).closest('.avatar, .menu-pop')) this.userMenu.set(false); }
}
