package com.wearshop.billing;

import com.wearshop.billing.BillingDtos.CreateInvoice;
import com.wearshop.billing.BillingDtos.LineRequest;
import com.wearshop.billing.Invoice.DiscountType;
import com.wearshop.billing.Invoice.InvoiceItem;
import com.wearshop.common.*;
import com.wearshop.product.Product;
import com.wearshop.product.ProductDtos.PageView;
import com.wearshop.product.ProductRepository;
import com.wearshop.product.ProductService;
import com.wearshop.product.Sizes;
import com.wearshop.product.StockMovement;
import com.wearshop.tenant.Tenant;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.FindAndModifyOptions;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.*;
import java.util.regex.Pattern;

@Service
public class BillingService {
    private final InvoiceRepository invoices;
    private final ProductRepository productRepo;
    private final ProductService products;
    private final CounterService counters;
    private final CacheService cache;
    private final MongoTemplate mongo;

    public BillingService(InvoiceRepository invoices, ProductRepository productRepo, ProductService products,
                          CounterService counters, CacheService cache, MongoTemplate mongo) {
        this.invoices = invoices;
        this.productRepo = productRepo;
        this.products = products;
        this.counters = counters;
        this.cache = cache;
        this.mongo = mongo;
    }

    public Invoice create(CreateInvoice req) {
        AuthUser user = Ctx.user();
        Tenant tenant = products.tenant();
        String tid = tenant.getId();

        // merge duplicate lines (same product + size)
        Map<String, Integer> merged = new LinkedHashMap<>();
        for (LineRequest l : req.items()) {
            String size = Sizes.norm(l.size());
            if (size == null) throw ApiException.badRequest("Invalid size '" + l.size() + "'");
            merged.merge(l.productId() + "|" + size, l.quantity(), Integer::sum);
        }
        Set<String> ids = new HashSet<>();
        merged.keySet().forEach(k -> ids.add(k.substring(0, k.indexOf('|'))));
        Map<String, Product> byId = new HashMap<>();
        productRepo.findByTenantIdAndIdIn(tid, ids).forEach(p -> byId.put(p.getId(), p));

        List<InvoiceItem> items = new ArrayList<>();
        BigDecimal subTotal = BigDecimal.ZERO;
        for (var e : merged.entrySet()) {
            String pid = e.getKey().substring(0, e.getKey().indexOf('|'));
            String size = e.getKey().substring(e.getKey().indexOf('|') + 1);
            Product p = byId.get(pid);
            if (p == null) throw ApiException.notFound("A product in the cart no longer exists");
            InvoiceItem it = new InvoiceItem();
            it.setProductId(p.getId());
            it.setSku(p.getSku());
            it.setName(p.getName());
            it.setType(p.getType());
            it.setSize(size);
            it.setQuantity(e.getValue());
            it.setUnitPrice(p.getPrice());
            it.setLineTotal(p.getPrice().multiply(BigDecimal.valueOf(e.getValue())).setScale(2, RoundingMode.HALF_UP));
            items.add(it);
            subTotal = subTotal.add(it.getLineTotal());
        }

        // discount
        DiscountType dt = req.discountType() == null ? DiscountType.NONE : req.discountType();
        BigDecimal dv = req.discountValue() == null ? BigDecimal.ZERO : req.discountValue();
        BigDecimal discount = BigDecimal.ZERO;
        if (dt == DiscountType.PERCENT) {
            if (dv.compareTo(BigDecimal.valueOf(100)) > 0) throw ApiException.badRequest("Discount cannot exceed 100%");
            discount = subTotal.multiply(dv).divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
        } else if (dt == DiscountType.AMOUNT) {
            if (dv.compareTo(subTotal) > 0) throw ApiException.badRequest("Discount cannot exceed the bill amount");
            discount = dv.setScale(2, RoundingMode.HALF_UP);
        } else {
            dv = BigDecimal.ZERO;
        }
        BigDecimal taxable = subTotal.subtract(discount);
        BigDecimal tax = taxable.multiply(tenant.getTaxPercent()).divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
        BigDecimal total = taxable.add(tax);

        // reserve stock atomically, line by line; undo everything if any line fails
        List<InvoiceItem> taken = new ArrayList<>();
        try {
            for (InvoiceItem it : items) {
                if (!products.tryDecrement(tid, it.getProductId(), it.getSize(), it.getQuantity())) {
                    Product p = byId.get(it.getProductId());
                    Product now = productRepo.findById(it.getProductId()).orElse(p);
                    int avail = now.getStock().getOrDefault(it.getSize(), 0);
                    throw ApiException.conflict("Not enough stock for " + it.getName() + " (" + it.getSize() + "): "
                            + avail + " left, " + it.getQuantity() + " requested");
                }
                taken.add(it);
            }
            Invoice inv = new Invoice();
            inv.setTenantId(tid);
            inv.setNumber(tenant.getInvoicePrefix() + "-" + String.format("%06d", counters.next("invoice:" + tid)));
            inv.setCreatedAt(Instant.now());
            inv.setCustomerName(blank(req.customerName()));
            inv.setCustomerPhone(blank(req.customerPhone()));
            inv.setItems(items);
            inv.setSubTotal(subTotal);
            inv.setDiscountType(dt);
            inv.setDiscountValue(dv);
            inv.setDiscountAmount(discount);
            inv.setTaxLabel(tenant.getTaxLabel());
            inv.setTaxPercent(tenant.getTaxPercent());
            inv.setTaxAmount(tax);
            inv.setTotal(total);
            inv.setPaymentMode(req.paymentMode());
            inv.setNotes(blank(req.notes()));
            inv.setShopName(tenant.getShopName());
            inv.setShopAddress(tenant.fullAddress());
            inv.setShopPhone(tenant.getPhone());
            inv.setShopTaxId(tenant.getTaxId());
            inv.setCurrency(tenant.getCurrency());
            inv.setCreatedById(user.userId());
            inv.setCreatedByName(user.name());
            inv = invoices.save(inv);

            for (InvoiceItem it : items) {
                Product p = byId.get(it.getProductId());
                products.log(p, it.getSize(), StockMovement.Type.SALE, -it.getQuantity(), inv.getNumber(), user.name());
            }
            evictReports(tid);
            return inv;
        } catch (RuntimeException ex) {
            for (InvoiceItem it : taken) products.increment(tid, it.getProductId(), it.getSize(), it.getQuantity());
            throw ex;
        }
    }

    public Invoice cancel(String id, String reason) {
        AuthUser user = Ctx.user();
        String tid = user.tenantId();
        // atomic PAID -> CANCELLED so stock is restored exactly once
        Invoice inv = mongo.findAndModify(
                new Query(Criteria.where("_id").is(id).and("tenantId").is(tid).and("status").is(Invoice.Status.PAID)),
                new Update().set("status", Invoice.Status.CANCELLED).set("cancelledAt", Instant.now())
                        .set("cancelledByName", user.name()).set("cancelReason", blank(reason)),
                FindAndModifyOptions.options().returnNew(true), Invoice.class);
        if (inv == null) {
            if (invoices.findByIdAndTenantId(id, tid).isEmpty()) throw ApiException.notFound("Invoice not found");
            throw ApiException.conflict("This invoice is already cancelled");
        }
        for (InvoiceItem it : inv.getItems()) {
            Product p = productRepo.findByIdAndTenantId(it.getProductId(), tid).orElse(null);
            if (p == null) continue; // product was deleted since
            products.increment(tid, it.getProductId(), it.getSize(), it.getQuantity());
            products.log(p, it.getSize(), StockMovement.Type.SALE_CANCEL, it.getQuantity(), inv.getNumber(), user.name());
        }
        evictReports(tid);
        return inv;
    }

    public Invoice get(String id) {
        Invoice inv = invoices.findByIdAndTenantId(id, Ctx.tenantId()).orElseThrow(() -> ApiException.notFound("Invoice not found"));
        // staff can only open bills they created themselves
        if (Ctx.user().role() != com.wearshop.common.Role.ADMIN && !Ctx.user().userId().equals(inv.getCreatedById()))
            throw ApiException.notFound("Invoice not found");
        return inv;
    }

    public PageView<Invoice> list(String q, LocalDate from, LocalDate to, String status, int page, int size) {
        Tenant t = products.tenant();
        ZoneId zone = ZoneId.of(t.getTimezone());
        Criteria c = Criteria.where("tenantId").is(t.getId());
        if (Ctx.user().role() != com.wearshop.common.Role.ADMIN) c.and("createdById").is(Ctx.user().userId());
        List<Criteria> all = new ArrayList<>();
        if (from != null || to != null) {
            Criteria d = Criteria.where("createdAt");
            if (from != null) d = d.gte(from.atStartOfDay(zone).toInstant());
            if (to != null) d = d.lt(to.plusDays(1).atStartOfDay(zone).toInstant());
            all.add(d);
        }
        if (status != null && !status.isBlank()) {
            try { c.and("status").is(Invoice.Status.valueOf(status.toUpperCase())); }
            catch (IllegalArgumentException e) { throw ApiException.badRequest("Invalid status"); }
        }
        if (q != null && !q.isBlank()) {
            Pattern p = Pattern.compile(Pattern.quote(q.trim()), Pattern.CASE_INSENSITIVE);
            all.add(new Criteria().orOperator(Criteria.where("number").regex(p),
                    Criteria.where("customerName").regex(p), Criteria.where("customerPhone").regex(p)));
        }
        if (!all.isEmpty()) c.andOperator(all.toArray(new Criteria[0]));
        Query query = Query.query(c);
        long total = mongo.count(query, Invoice.class);
        int s = Math.min(Math.max(size, 1), 100);
        query.with(PageRequest.of(Math.max(page, 0), s, Sort.by(Sort.Direction.DESC, "createdAt")));
        return new PageView<>(mongo.find(query, Invoice.class), total, Math.max(page, 0), s);
    }

    private void evictReports(String tid) { cache.evictPrefix("rpt:" + tid + ":"); }

    private static String blank(String s) { return s == null || s.isBlank() ? null : s.trim(); }
}
