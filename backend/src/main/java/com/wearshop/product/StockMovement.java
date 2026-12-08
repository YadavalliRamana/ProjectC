package com.wearshop.product;

import lombok.Getter;
import lombok.Setter;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.CompoundIndex;
import org.springframework.data.mongodb.core.mapping.Document;

import java.time.Instant;

@Document("stock_movements")
@CompoundIndex(name = "tenant_product_time", def = "{'tenantId':1,'productId':1,'createdAt':-1}")
@Getter @Setter
public class StockMovement {
    public enum Type { INITIAL, RESTOCK, SALE, SALE_CANCEL, ADJUSTMENT }

    @Id private String id;
    private String tenantId;
    private String productId;
    private String sku;
    private String productName;
    private String size;
    private Type type;
    private int delta;
    private String reference;   // e.g. invoice number
    private String userName;
    private Instant createdAt = Instant.now();
}
