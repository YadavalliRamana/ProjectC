package com.wearshop.product;

import lombok.Getter;
import lombok.Setter;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.Id;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.mongodb.core.index.CompoundIndex;
import org.springframework.data.mongodb.core.index.CompoundIndexes;
import org.springframework.data.mongodb.core.mapping.Document;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * stock: remaining units per size (only sizes the shop carries are present).
 * sold:  lifetime units sold per size.
 * lowStock: true if any carried size has stock <= lowStockThreshold (denormalised for fast filtering).
 */
@Document("products")
@CompoundIndexes({
        @CompoundIndex(name = "tenant_sku", def = "{'tenantId':1,'sku':1}", unique = true),
        @CompoundIndex(name = "tenant_type", def = "{'tenantId':1,'type':1}"),
        @CompoundIndex(name = "tenant_low", def = "{'tenantId':1,'lowStock':1}")
})
@Getter @Setter
public class Product {
    @Id private String id;
    private String tenantId;
    private String sku;
    private String name;
    private String type;
    private String brand;
    private String color;
    private BigDecimal price;
    private int lowStockThreshold;
    private Map<String, Integer> stock = new LinkedHashMap<>();
    private Map<String, Integer> sold = new LinkedHashMap<>();
    private int totalStock;
    private int totalSold;
    private boolean lowStock;
    @CreatedDate private Instant createdAt;
    @LastModifiedDate private Instant updatedAt;

    public static int sum(Map<String, Integer> m) {
        return m == null ? 0 : m.values().stream().mapToInt(i -> i == null ? 0 : i).sum();
    }

    public boolean computeLow() {
        return stock != null && stock.values().stream().anyMatch(q -> q != null && q <= lowStockThreshold);
    }
}
