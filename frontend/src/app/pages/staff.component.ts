import { Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { Role, User } from '../core/models';
import { ToastService } from '../core/toast.service';
import { IconComponent } from '../shared/icon.component';

@Component({
  selector: 'app-staff',
  imports: [FormsModule, DatePipe, IconComponent],
  template: `
  <div class="page-head"><div><h1>Staff</h1>
    <div class="sub">Control who can do what in your shop.</div></div>
    <button class="btn" (click)="openNew()"><app-icon name="plus" /> Add staff</button></div>

  <div class="grid g2 mb">
    <div class="card flat"><div class="row" style="flex-wrap:nowrap;align-items:flex-start;gap:14px"><span class="kpi" style="padding:0;border:0;box-shadow:none;animation:none"><span class="ico" style="position:static"><app-icon name="key" /></span></span>
      <div><strong>Admin</strong><div class="muted">Everything: reports, staff, shop settings, deleting items and cancelling invoices.</div></div></div></div>
    <div class="card flat"><div class="row" style="flex-wrap:nowrap;align-items:flex-start;gap:14px"><span class="kpi" style="padding:0;border:0;box-shadow:none;animation:none"><span class="ico c2" style="position:static"><app-icon name="user" /></span></span>
      <div><strong>Staff</strong><div class="muted">New bills, a personal sales dashboard, and inventory (view and add new items only, no edits).</div></div></div></div>
  </div>

  <div class="table-wrap"><table class="t">
    <thead><tr><th>Name</th><th>Email (login)</th><th>Role</th><th>Status</th><th>Last login</th><th></th></tr></thead>
    <tbody>@for (u of users(); track u.id) {
      <tr><td><div class="row" style="gap:12px;flex-wrap:nowrap"><span class="avatar">{{ ini(u.name) }}</span>
          <div><strong>{{ u.name }}</strong> @if (u.owner) { <span class="badge blue">Owner</span> }<div class="muted" style="font-size:12px">{{ u.phone }}</div></div></div></td>
        <td>{{ u.email }}</td>
        <td><span class="badge" [class.amber]="u.role === 'ADMIN'">{{ u.role === 'ADMIN' ? 'Admin' : 'Staff' }}</span></td>
        <td><span class="badge dot" [class.green]="u.active" [class.red]="!u.active">{{ u.active ? 'Active' : 'Inactive' }}</span></td>
        <td class="muted">{{ u.lastLoginAt ? (u.lastLoginAt | date: 'dd MMM yy, HH:mm') : 'Never' }}</td>
        <td class="nowrap"><button class="icon-btn" (click)="openEdit(u)" aria-label="Edit" data-tip="Edit"><app-icon name="edit" /></button>
          <button class="icon-btn" (click)="openReset(u)" aria-label="Reset password" data-tip="Reset password"><app-icon name="key" /></button></td></tr>
    }</tbody></table></div>

  @if (form(); as f) {
    <div class="overlay" (click)="form.set(null)"><form class="modal" (click)="$event.stopPropagation()" (ngSubmit)="save()" #ff="ngForm">
      <div class="modal-head"><h2>{{ f.id ? 'Edit staff' : 'Add staff' }}</h2><button type="button" class="icon-btn" (click)="form.set(null)" aria-label="Close"><app-icon name="x" /></button></div>
      <div class="grid">
        <label class="f">Name *<input name="name" [(ngModel)]="f.name" required maxlength="80" /></label>
        <label class="f">Email (login) *<input type="email" name="email" [(ngModel)]="f.email" required [disabled]="!!f.id" /></label>
        <label class="f">Phone<input name="phone" [(ngModel)]="f.phone" maxlength="20" /></label>
        @if (!f.id) { <label class="f">Password * <small>at least 8 characters</small><input type="password" name="pw" [(ngModel)]="f.password" required minlength="8" autocomplete="new-password" /></label> }
        <label class="f">Role<select name="role" [(ngModel)]="f.role" [disabled]="f.owner || f.self"><option value="STAFF">Staff</option><option value="ADMIN">Admin</option></select></label>
        @if (f.id) { <label class="check" style="width:fit-content"><input type="checkbox" name="active" [(ngModel)]="f.active" [disabled]="f.owner || f.self" /> Active (can sign in)</label> }
        @if (err()) { <div class="alert-box"><app-icon name="alert" />{{ err() }}</div> }
      </div>
      <div class="row mt" style="justify-content:flex-end"><button type="button" class="btn ghost" (click)="form.set(null)">Cancel</button><button class="btn" [disabled]="ff.invalid">Save</button></div>
    </form></div>
  }

  @if (reset(); as r) {
    <div class="overlay" (click)="reset.set(null)"><form class="modal sm" (click)="$event.stopPropagation()" (ngSubmit)="doReset()" #rf="ngForm">
      <div class="modal-head"><h2>Reset password: {{ r.name }}</h2><button type="button" class="icon-btn" (click)="reset.set(null)" aria-label="Close"><app-icon name="x" /></button></div>
      <label class="f">New password *<input type="password" name="pw" [(ngModel)]="newPw" required minlength="8" autocomplete="new-password" /></label>
      <div class="row mt" style="justify-content:flex-end"><button class="btn" [disabled]="rf.invalid">Reset</button></div>
    </form></div>
  }`
})
export class StaffComponent implements OnInit {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private toast = inject(ToastService);
  users = signal<User[]>([]);
  form = signal<{ id?: string; name: string; email: string; phone: string; password: string; role: Role; active: boolean; owner: boolean; self: boolean } | null>(null);
  reset = signal<User | null>(null);
  err = signal('');
  newPw = '';

  ini(n: string) { return n.trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase(); }
  ngOnInit() { this.load(); }
  load() { this.api.users().subscribe({ next: u => this.users.set(u), error: e => this.toast.err(e) }); }

  openNew() { this.err.set(''); this.form.set({ name: '', email: '', phone: '', password: '', role: 'STAFF', active: true, owner: false, self: false }); }
  openEdit(u: User) {
    this.err.set('');
    this.form.set({ id: u.id, name: u.name, email: u.email, phone: u.phone ?? '', password: '', role: u.role, active: u.active, owner: u.owner, self: u.id === this.auth.user()?.id });
  }
  save() {
    const f = this.form(); if (!f) return;
    const req = f.id
      ? this.api.updateUser(f.id, { name: f.name, phone: f.phone || null, role: f.role, active: f.active })
      : this.api.createUser({ name: f.name, email: f.email, phone: f.phone || null, password: f.password, role: f.role });
    req.subscribe({
      next: () => { this.toast.ok('Saved'); this.form.set(null); this.load(); },
      error: e => this.err.set(ToastService.message(e))
    });
  }
  openReset(u: User) { this.newPw = ''; this.reset.set(u); }
  doReset() {
    const u = this.reset(); if (!u) return;
    this.api.resetPassword(u.id, this.newPw).subscribe({
      next: () => { this.toast.ok('Password reset'); this.reset.set(null); },
      error: e => this.toast.err(e)
    });
  }
}
