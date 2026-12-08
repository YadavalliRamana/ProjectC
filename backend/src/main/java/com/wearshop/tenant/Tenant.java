package com.wearshop.tenant;

import lombok.Getter;
import lombok.Setter;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

/** One tenant == one shop. */
@Document("tenants")
@Getter @Setter
public class Tenant {
    @Id private String id;
    private String shopName;
    private String email;
    private String phone;
    private String addressLine;
    private String city;
    private String state;
    private String pincode;
    private String country = "India";
    private String taxId;            // e.g. GSTIN
    private String taxLabel = "GST";
    private BigDecimal taxPercent = BigDecimal.ZERO;
    private String currency = "INR";
    private String timezone = "Asia/Kolkata";
    private String invoicePrefix = "INV";
    private String invoiceFooter = "Thank you for shopping with us!";
    private int defaultLowStockThreshold = 5;
    private List<String> productTypes = new ArrayList<>(List.of("Shirt", "T-Shirt", "Polo T-Shirt", "Pant", "Jeans", "Trousers", "Shorts", "Track Pants", "Innerwear", "Boxers", "Briefs", "Vests", "Hoodie", "Sweater", "Jacket", "Blazer", "Kurta", "Socks"));
    private FileRef logo;
    private FileRef proof;
    private boolean active = true;
    @CreatedDate private Instant createdAt;

    public String fullAddress() {
        StringBuilder sb = new StringBuilder();
        for (String p : new String[]{addressLine, city, state, pincode}) {
            if (p != null && !p.isBlank()) { if (sb.length() > 0) sb.append(", "); sb.append(p.trim()); }
        }
        return sb.toString();
    }
}
