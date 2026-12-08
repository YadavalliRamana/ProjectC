package com.wearshop.billing;

import lombok.Getter;
import lombok.Setter;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.CompoundIndex;
import org.springframework.data.mongodb.core.index.CompoundIndexes;
import org.springframework.data.mongodb.core.mapping.Document;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Document("invoices")
@CompoundIndexes({
        @CompoundIndex(name = "tenant_number", def = "{'tenantId':1,'number':1}", unique = true),
        @CompoundIndex(name = "tenant_date", def = "{'tenantId':1,'createdAt':-1}")
})
@Getter @Setter
public class Invoice {
    public enum Status { PAID, CANCELLED }
    public enum PaymentMode { CASH, UPI, CARD, OTHER }
    public enum DiscountType { NONE, PERCENT, AMOUNT }

    @Id private String id;
    private String tenantId;
    private String number;
    private Instant createdAt;
    private Status status = Status.PAID;

    private String customerName;
    private String customerPhone;

    private List<InvoiceItem> items = new ArrayList<>();
    private BigDecimal subTotal;
    private DiscountType discountType = DiscountType.NONE;
    private BigDecimal discountValue = BigDecimal.ZERO;
    private BigDecimal discountAmount = BigDecimal.ZERO;
    private String taxLabel;
    private BigDecimal taxPercent;
    private BigDecimal taxAmount;
    private BigDecimal total;
    private PaymentMode paymentMode;
    private String notes;

    // snapshot of shop details at the time of sale
    private String shopName;
    private String shopAddress;
    private String shopPhone;
    private String shopTaxId;
    private String currency;

    private String createdById;
    private String createdByName;
    private Instant cancelledAt;
    private String cancelledByName;
    private String cancelReason;

    @Getter @Setter
    public static class InvoiceItem {
        private String productId;
        private String sku;
        private String name;
        private String type;
        private String size;
        private int quantity;
        private BigDecimal unitPrice;
        private BigDecimal lineTotal;
    }
}
