package com.wearshop.billing;

import com.wearshop.billing.BillingDtos.CancelRequest;
import com.wearshop.billing.BillingDtos.CreateInvoice;
import com.wearshop.product.ProductDtos.PageView;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.*;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;

@RestController
@RequestMapping("/api/invoices")
public class InvoiceController {
    private final BillingService billing;
    private final InvoicePdfService pdf;

    public InvoiceController(BillingService billing, InvoicePdfService pdf) {
        this.billing = billing;
        this.pdf = pdf;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Invoice create(@Valid @RequestBody CreateInvoice req) { return billing.create(req); }

    @GetMapping
    public PageView<Invoice> list(@RequestParam(required = false) String q,
                                  @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                  @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
                                  @RequestParam(required = false) String status,
                                  @RequestParam(defaultValue = "0") int page,
                                  @RequestParam(defaultValue = "20") int size) {
        return billing.list(q, from, to, status, page, size);
    }

    @GetMapping("/{id}")
    public Invoice get(@PathVariable String id) { return billing.get(id); }

    @GetMapping("/{id}/pdf")
    public ResponseEntity<byte[]> pdf(@PathVariable String id) {
        Invoice inv = billing.get(id);
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.inline().filename(inv.getNumber() + ".pdf").build().toString())
                .body(pdf.render(inv));
    }

    @PostMapping("/{id}/cancel")
    @PreAuthorize("hasRole('ADMIN')")
    public Invoice cancel(@PathVariable String id, @RequestBody(required = false) CancelRequest r) {
        return billing.cancel(id, r == null ? null : r.reason());
    }
}
