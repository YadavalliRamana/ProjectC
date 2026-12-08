package com.wearshop.tenant;

import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public final class ShopDtos {
    private ShopDtos() {}

    public record ShopView(String id, String shopName, String email, String phone, String addressLine, String city,
                           String state, String pincode, String country, String taxId, String taxLabel,
                           BigDecimal taxPercent, String currency, String timezone, String invoicePrefix,
                           String invoiceFooter, int defaultLowStockThreshold, List<String> productTypes,
                           boolean hasLogo, boolean hasProof, String proofName, Instant createdAt) {
        public static ShopView of(Tenant t) {
            return new ShopView(t.getId(), t.getShopName(), t.getEmail(), t.getPhone(), t.getAddressLine(), t.getCity(),
                    t.getState(), t.getPincode(), t.getCountry(), t.getTaxId(), t.getTaxLabel(), t.getTaxPercent(),
                    t.getCurrency(), t.getTimezone(), t.getInvoicePrefix(), t.getInvoiceFooter(),
                    t.getDefaultLowStockThreshold(), t.getProductTypes(), t.getLogo() != null, t.getProof() != null,
                    t.getProof() != null ? t.getProof().name() : null, t.getCreatedAt());
        }
    }

    public record UpdateShop(
            @NotBlank @Size(max = 120) String shopName,
            @NotBlank @Email String email,
            @NotBlank @Size(max = 20) String phone,
            @NotBlank @Size(max = 200) String addressLine,
            @NotBlank @Size(max = 80) String city,
            @NotBlank @Size(max = 80) String state,
            @NotBlank @Size(max = 12) String pincode,
            @Size(max = 60) String country,
            @Size(max = 30) String taxId,
            @Size(max = 12) String taxLabel,
            @NotNull @DecimalMin("0") @DecimalMax("100") BigDecimal taxPercent,
            @NotBlank @Size(max = 5) String currency,
            @NotBlank String timezone,
            @NotBlank @Pattern(regexp = "[A-Za-z0-9]{1,8}", message = "1-8 letters/digits") String invoicePrefix,
            @Size(max = 200) String invoiceFooter,
            @Min(0) @Max(10000) int defaultLowStockThreshold,
            @NotEmpty @Size(max = 30) List<@NotBlank @Size(max = 30) String> productTypes) {}
}
