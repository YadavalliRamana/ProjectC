import { Routes } from '@angular/router';
import { adminGuard, authGuard, guestGuard } from './core/guards';

export const routes: Routes = [
  { path: 'login', canActivate: [guestGuard], loadComponent: () => import('./pages/login.component').then(m => m.LoginComponent) },
  { path: 'register', canActivate: [guestGuard], loadComponent: () => import('./pages/register.component').then(m => m.RegisterComponent) },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./shared/shell.component').then(m => m.ShellComponent),
    children: [
      { path: 'dashboard', loadComponent: () => import('./pages/dashboard.component').then(m => m.DashboardComponent) },
      { path: 'inventory', loadComponent: () => import('./pages/inventory.component').then(m => m.InventoryComponent) },
      { path: 'inventory/new', loadComponent: () => import('./pages/product-form.component').then(m => m.ProductFormComponent) },
      { path: 'inventory/bulk', canActivate: [adminGuard], loadComponent: () => import('./pages/bulk-upload.component').then(m => m.BulkUploadComponent) },
      { path: 'inventory/:id/edit', canActivate: [adminGuard], loadComponent: () => import('./pages/product-form.component').then(m => m.ProductFormComponent) },
      { path: 'billing', loadComponent: () => import('./pages/billing.component').then(m => m.BillingComponent) },
      { path: 'invoices', canActivate: [adminGuard], loadComponent: () => import('./pages/invoices.component').then(m => m.InvoicesComponent) },
      { path: 'invoices/:id', loadComponent: () => import('./pages/invoice-detail.component').then(m => m.InvoiceDetailComponent) },
      { path: 'staff', canActivate: [adminGuard], loadComponent: () => import('./pages/staff.component').then(m => m.StaffComponent) },
      { path: 'settings', canActivate: [adminGuard], loadComponent: () => import('./pages/settings.component').then(m => m.SettingsComponent) },
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' }
    ]
  },
  { path: '**', redirectTo: '' }
];
