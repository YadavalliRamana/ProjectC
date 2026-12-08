package com.wearshop.report;

import java.io.Serializable;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

public final class ReportDtos {
    private ReportDtos() {}

    public record Summary(BigDecimal totalSales, long invoices, long unitsSold, BigDecimal avgBill,
                          BigDecimal discountTotal, BigDecimal taxTotal, long cancelledInvoices) implements Serializable {}

    public record TrendPoint(String label, BigDecimal sales, long units, long invoices) implements Serializable {}

    public record TopProduct(String productId, String sku, String name, String type, long units, BigDecimal sales) implements Serializable {}

    public record TypeRow(String type, long units, BigDecimal sales) implements Serializable {}

    public record SizeRow(String size, long units) implements Serializable {}

    public record PaymentRow(String mode, long invoices, BigDecimal sales) implements Serializable {}

    public record StaffRow(String userId, String name, long invoices, long units, BigDecimal sales) implements Serializable {}

    public record SalesReport(String period, LocalDate from, LocalDate to, String bucket, String currency,
                              Summary summary, List<TrendPoint> trend, List<TopProduct> topProducts,
                              List<TypeRow> byType, List<SizeRow> bySize, List<PaymentRow> byPayment,
                              List<StaffRow> byStaff) implements Serializable {}

    public record StockRow(String id, String sku, String name, String type, int stocked, int sold, int remaining,
                           boolean lowStock, int lowStockThreshold, Map<String, Integer> stock) implements Serializable {}
}
