package com.wearshop.billing;

import com.wearshop.billing.Invoice.DiscountType;
import com.wearshop.billing.Invoice.PaymentMode;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.util.List;

public final class BillingDtos {
    private BillingDtos() {}

    public record LineRequest(@NotBlank String productId, @NotBlank String size, @Min(1) @Max(10000) int quantity) {}

    public record CreateInvoice(
            @Size(max = 80) String customerName,
            @Size(max = 20) String customerPhone,
            @NotEmpty @Size(max = 100) List<@Valid LineRequest> items,
            DiscountType discountType,
            @DecimalMin("0") @Digits(integer = 9, fraction = 2) BigDecimal discountValue,
            @NotNull PaymentMode paymentMode,
            @Size(max = 200) String notes) {}

    public record CancelRequest(@Size(max = 200) String reason) {}
}
