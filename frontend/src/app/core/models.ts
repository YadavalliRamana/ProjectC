export type Role = 'ADMIN' | 'STAFF';
export const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'] as const;

export interface User {
  id: string; name: string; email: string; phone?: string; role: Role;
  owner: boolean; active: boolean; lastLoginAt?: string; createdAt?: string;
}
export interface Shop {
  id: string; shopName: string; email: string; phone: string; addressLine: string; city: string;
  state: string; pincode: string; country: string; taxId?: string; taxLabel: string; taxPercent: number;
  currency: string; timezone: string; invoicePrefix: string; invoiceFooter?: string;
  defaultLowStockThreshold: number; productTypes: string[]; hasLogo: boolean; hasProof: boolean; proofName?: string;
}
export interface AuthResponse { accessToken: string; refreshToken: string; expiresInSeconds: number; user: User; shop: Shop; }
export interface Me { user: User; shop: Shop; }

export interface Product {
  id: string; sku: string; name: string; type: string; brand?: string; color?: string; price: number;
  lowStockThreshold: number; stock: Record<string, number | undefined>; sold: Record<string, number | undefined>;
  totalStock: number; totalSold: number; lowStock: boolean; lowSizes: string[];
}
export interface ProductRequest {
  sku?: string; name: string; type: string; brand?: string; color?: string; price: number;
  lowStockThreshold?: number | null; stock: Record<string, number>;
}
export interface Page<T> { items: T[]; total: number; page: number; size: number; }
export interface StockSummary { products: number; lowStockProducts: number; unitsInStock: number; unitsSold: number; }
export interface Movement { id: string; size: string; type: string; delta: number; reference?: string; userName: string; createdAt: string; }
export interface BulkResult { totalRows: number; created: number; updated: number; failed: number; errors: { row: number; sku: string; message: string }[]; }

export type PaymentMode = 'CASH' | 'UPI' | 'CARD' | 'OTHER';
export type DiscountType = 'NONE' | 'PERCENT' | 'AMOUNT';
export interface InvoiceItem { productId: string; sku: string; name: string; type: string; size: string; quantity: number; unitPrice: number; lineTotal: number; }
export interface Invoice {
  id: string; number: string; createdAt: string; status: 'PAID' | 'CANCELLED';
  customerName?: string; customerPhone?: string; items: InvoiceItem[];
  subTotal: number; discountType: DiscountType; discountValue: number; discountAmount: number;
  taxLabel: string; taxPercent: number; taxAmount: number; total: number; paymentMode: PaymentMode; notes?: string;
  shopName: string; shopAddress: string; shopPhone: string; shopTaxId?: string; currency: string;
  createdByName: string; cancelledAt?: string; cancelledByName?: string; cancelReason?: string;
}
export interface CreateInvoice {
  customerName?: string; customerPhone?: string; items: { productId: string; size: string; quantity: number }[];
  discountType: DiscountType; discountValue: number; paymentMode: PaymentMode; notes?: string;
}

export interface SalesReport {
  period: string; from: string; to: string; bucket: 'DAY' | 'MONTH' | 'YEAR'; currency: string;
  summary: { totalSales: number; invoices: number; unitsSold: number; avgBill: number; discountTotal: number; taxTotal: number; cancelledInvoices: number };
  trend: { label: string; sales: number; units: number; invoices: number }[];
  topProducts: { productId: string; sku: string; name: string; type: string; units: number; sales: number }[];
  byType: { type: string; units: number; sales: number }[];
  bySize: { size: string; units: number }[];
  byPayment: { mode: string; invoices: number; sales: number }[];
  byStaff: { userId: string; name: string; invoices: number; units: number; sales: number }[];
}
export interface StockRow {
  id: string; sku: string; name: string; type: string; stocked: number; sold: number; remaining: number;
  lowStock: boolean; lowStockThreshold: number; stock: Record<string, number | undefined>;
}
