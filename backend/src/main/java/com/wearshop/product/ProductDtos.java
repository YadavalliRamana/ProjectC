package com.wearshop.product;

import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;

public final class ProductDtos {
    private ProductDtos() {}

    public record ProductView(String id, String sku, String name, String type, String brand, String color,
                              BigDecimal price, int lowStockThreshold, Map<String, Integer> stock,
                              Map<String, Integer> sold, int totalStock, int totalSold, boolean lowStock,
                              List<String> lowSizes, Instant updatedAt) {
        public static ProductView of(Product p) {
            List<String> low = p.getStock().entrySet().stream()
                    .filter(e -> e.getValue() != null && e.getValue() <= p.getLowStockThreshold())
                    .map(Map.Entry::getKey).toList();
            return new ProductView(p.getId(), p.getSku(), p.getName(), p.getType(), p.getBrand(), p.getColor(),
                    p.getPrice(), p.getLowStockThreshold(), p.getStock(), p.getSold(), p.getTotalStock(),
                    p.getTotalSold(), p.isLowStock(), low, p.getUpdatedAt());
        }
    }

    public record ProductRequest(
            @Size(max = 40) String sku,                      // blank -> auto generated
            @NotBlank @Size(max = 120) String name,
            @NotBlank String type,
            @Size(max = 60) String brand,
            @Size(max = 40) String color,
            @NotNull @DecimalMin("0.01") @Digits(integer = 9, fraction = 2) BigDecimal price,
            @Min(0) @Max(10000) Integer lowStockThreshold,    // null -> shop default
            @NotEmpty Map<String, @NotNull @Min(0) @Max(1000000) Integer> stock) {}

    public record RestockRequest(@NotBlank String size, @Min(1) @Max(1000000) int quantity, @Size(max = 100) String note) {}

    public record MovementView(String id, String size, String type, int delta, String reference, String userName, Instant createdAt) {
        public static MovementView of(StockMovement m) {
            return new MovementView(m.getId(), m.getSize(), m.getType().name(), m.getDelta(), m.getReference(),
                    m.getUserName(), m.getCreatedAt());
        }
    }

    public record PageView<T>(List<T> items, long total, int page, int size) {}

    public record StockSummary(long products, long lowStockProducts, long unitsInStock, long unitsSold) {}

    public record RowError(int row, String sku, String message) {}

    public record BulkResult(int totalRows, int created, int updated, int failed, List<RowError> errors) {}
}
