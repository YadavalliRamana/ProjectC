import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  AuthResponse, BulkResult, CreateInvoice, Invoice, Me, Movement, Page, Product, ProductRequest,
  SalesReport, Shop, StockRow, StockSummary, User
} from './models';

function params(o: Record<string, string | number | boolean | null | undefined>): HttpParams {
  let p = new HttpParams();
  for (const [k, v] of Object.entries(o)) if (v !== null && v !== undefined && v !== '') p = p.set(k, String(v));
  return p;
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  private http = inject(HttpClient);
  private b = '/api';

  // auth
  register(body: unknown) { return this.http.post<AuthResponse>(`${this.b}/auth/register`, body); }
  login(email: string, password: string) { return this.http.post<AuthResponse>(`${this.b}/auth/login`, { email, password }); }
  refresh(refreshToken: string) { return this.http.post<AuthResponse>(`${this.b}/auth/refresh`, { refreshToken }); }
  logout(refreshToken: string | null) { return this.http.post<void>(`${this.b}/auth/logout`, { refreshToken }); }
  me() { return this.http.get<Me>(`${this.b}/auth/me`); }
  changePassword(currentPassword: string, newPassword: string) {
    return this.http.post<void>(`${this.b}/auth/change-password`, { currentPassword, newPassword });
  }

  // shop
  shop() { return this.http.get<Shop>(`${this.b}/shop`); }
  updateShop(body: unknown) { return this.http.put<Shop>(`${this.b}/shop`, body); }
  uploadLogo(f: File) { return this.http.post<Shop>(`${this.b}/shop/logo`, this.form(f)); }
  uploadProof(f: File) { return this.http.post<Shop>(`${this.b}/shop/proof`, this.form(f)); }
  logoBlob() { return this.http.get(`${this.b}/shop/logo`, { responseType: 'blob' }); }
  proofBlob() { return this.http.get(`${this.b}/shop/proof`, { responseType: 'blob' }); }

  // users
  users() { return this.http.get<User[]>(`${this.b}/users`); }
  createUser(body: unknown) { return this.http.post<User>(`${this.b}/users`, body); }
  updateUser(id: string, body: unknown) { return this.http.put<User>(`${this.b}/users/${id}`, body); }
  resetPassword(id: string, password: string) { return this.http.post<void>(`${this.b}/users/${id}/reset-password`, { password }); }

  // products
  products(q: { q?: string; type?: string; lowStock?: boolean; page?: number; size?: number }) {
    return this.http.get<Page<Product>>(`${this.b}/products`, { params: params(q) });
  }
  productSummary() { return this.http.get<StockSummary>(`${this.b}/products/summary`); }
  product(id: string) { return this.http.get<Product>(`${this.b}/products/${id}`); }
  createProduct(b: ProductRequest) { return this.http.post<Product>(`${this.b}/products`, b); }
  updateProduct(id: string, b: ProductRequest) { return this.http.put<Product>(`${this.b}/products/${id}`, b); }
  deleteProduct(id: string) { return this.http.delete<void>(`${this.b}/products/${id}`); }
  restock(id: string, size: string, quantity: number, note?: string) {
    return this.http.post<Product>(`${this.b}/products/${id}/restock`, { size, quantity, note });
  }
  movements(id: string) { return this.http.get<Movement[]>(`${this.b}/products/${id}/movements`); }
  bulkUpload(f: File, mode: 'ADD' | 'SET'): Observable<BulkResult> {
    return this.http.post<BulkResult>(`${this.b}/products/bulk`, this.form(f), { params: { mode } });
  }
  bulkTemplate() { return this.http.get(`${this.b}/products/bulk/template`, { responseType: 'blob' }); }

  // invoices
  createInvoice(b: CreateInvoice) { return this.http.post<Invoice>(`${this.b}/invoices`, b); }
  invoices(q: { q?: string; from?: string; to?: string; status?: string; page?: number; size?: number }) {
    return this.http.get<Page<Invoice>>(`${this.b}/invoices`, { params: params(q) });
  }
  invoice(id: string) { return this.http.get<Invoice>(`${this.b}/invoices/${id}`); }
  invoicePdf(id: string) { return this.http.get(`${this.b}/invoices/${id}/pdf`, { responseType: 'blob' }); }
  cancelInvoice(id: string, reason?: string) { return this.http.post<Invoice>(`${this.b}/invoices/${id}/cancel`, { reason }); }

  // reports
  sales(q: { period: string; date?: string; from?: string; to?: string }) {
    return this.http.get<SalesReport>(`${this.b}/reports/sales`, { params: params(q) });
  }
  mySales(q: { period: string; date?: string; from?: string; to?: string }) {
    return this.http.get<SalesReport>(`${this.b}/reports/my-sales`, { params: params(q) });
  }
  salesExport(q: { period: string; date?: string; from?: string; to?: string }) {
    return this.http.get(`${this.b}/reports/sales/export`, { params: params(q), responseType: 'blob' });
  }
  stockReport(q: { type?: string; lowOnly?: boolean }) { return this.http.get<StockRow[]>(`${this.b}/reports/stock`, { params: params(q) }); }
  stockExport(q: { type?: string; lowOnly?: boolean }) {
    return this.http.get(`${this.b}/reports/stock/export`, { params: params(q), responseType: 'blob' });
  }

  private form(f: File) { const fd = new FormData(); fd.append('file', f); return fd; }
}
