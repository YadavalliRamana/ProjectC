package com.wearshop.product;

import com.wearshop.common.ApiException;
import com.wearshop.common.AuthUser;
import com.wearshop.common.CounterService;
import com.wearshop.common.Ctx;
import com.wearshop.product.ProductDtos.*;
import com.wearshop.tenant.Tenant;
import com.wearshop.tenant.TenantRepository;
import org.bson.Document;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.FindAndModifyOptions;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.aggregation.Aggregation;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Service;

import java.util.*;
import java.util.regex.Pattern;

@Service
public class ProductService {
    private final ProductRepository products;
    private final StockMovementRepository movements;
    private final TenantRepository tenants;
    private final MongoTemplate mongo;
    private final CounterService counters;

    public ProductService(ProductRepository products, StockMovementRepository movements, TenantRepository tenants,
                          MongoTemplate mongo, CounterService counters) {
        this.products = products;
        this.movements = movements;
        this.tenants = tenants;
        this.mongo = mongo;
        this.counters = counters;
    }

    // ---------- queries ----------

    public PageView<ProductView> list(String q, String type, Boolean lowOnly, int page, int size) {
        String tid = Ctx.tenantId();
        Criteria c = Criteria.where("tenantId").is(tid);
        if (type != null && !type.isBlank()) c.and("type").is(type);
        if (Boolean.TRUE.equals(lowOnly)) c.and("lowStock").is(true);
        if (q != null && !q.isBlank()) {
            Pattern p = Pattern.compile(Pattern.quote(q.trim()), Pattern.CASE_INSENSITIVE);
            c.orOperator(Criteria.where("name").regex(p), Criteria.where("sku").regex(p),
                    Criteria.where("brand").regex(p), Criteria.where("color").regex(p));
        }
        Query query = Query.query(c);
        long total = mongo.count(query, Product.class);
        // low stock first, then name
        query.with(PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 100),
                Sort.by(Sort.Order.desc("lowStock"), Sort.Order.asc("name"))));
        List<ProductView> items = mongo.find(query, Product.class).stream().map(ProductView::of).toList();
        return new PageView<>(items, total, Math.max(page, 0), Math.min(Math.max(size, 1), 100));
    }

    public Product get(String id) {
        return products.findByIdAndTenantId(id, Ctx.tenantId()).orElseThrow(() -> ApiException.notFound("Product not found"));
    }

    public StockSummary summary() {
        String tid = Ctx.tenantId();
        long n = products.countByTenantId(tid);
        long low = products.countByTenantIdAndLowStockTrue(tid);
        var agg = Aggregation.newAggregation(
                Aggregation.match(Criteria.where("tenantId").is(tid)),
                Aggregation.group().sum("totalStock").as("stock").sum("totalSold").as("sold"));
        Document d = mongo.aggregate(agg, "products", Document.class).getUniqueMappedResult();
        long stock = d == null ? 0 : ((Number) d.get("stock")).longValue();
        long sold = d == null ? 0 : ((Number) d.get("sold")).longValue();
        return new StockSummary(n, low, stock, sold);
    }

    public List<MovementView> movements(String id) {
        get(id);
        return movements.findByTenantIdAndProductIdOrderByCreatedAtDesc(Ctx.tenantId(), id, PageRequest.of(0, 100))
                .stream().map(MovementView::of).toList();
    }

    // ---------- commands ----------

    public Product create(ProductRequest r) {
        AuthUser u = Ctx.user();
        Tenant t = tenant();
        Product p = new Product();
        p.setTenantId(t.getId());
        String sku = r.sku() == null || r.sku().isBlank() ? generateSku(t.getId()) : r.sku().trim().toUpperCase();
        if (products.findByTenantIdAndSku(t.getId(), sku).isPresent())
            throw ApiException.conflict("SKU " + sku + " already exists");
        p.setSku(sku);
        apply(p, r, t);
        p.setStock(cleanStock(r.stock()));
        p.setTotalStock(Product.sum(p.getStock()));
        p.setLowStock(p.computeLow());
        p = products.save(p);
        for (var e : p.getStock().entrySet())
            if (e.getValue() > 0) log(p, e.getKey(), StockMovement.Type.INITIAL, e.getValue(), null, u.name());
        return p;
    }

    public Product update(String id, ProductRequest r) {
        AuthUser u = Ctx.user();
        Tenant t = tenant();
        Product p = get(id);
        if (r.sku() != null && !r.sku().isBlank() && !r.sku().trim().equalsIgnoreCase(p.getSku())) {
            String sku = r.sku().trim().toUpperCase();
            if (products.findByTenantIdAndSku(t.getId(), sku).isPresent()) throw ApiException.conflict("SKU " + sku + " already exists");
            p.setSku(sku);
        }
        apply(p, r, t);
        Map<String, Integer> target = cleanStock(r.stock());

        // details first, then stock via atomic $inc deltas so a concurrent sale is never overwritten
        Update upd = new Update()
                .set("sku", p.getSku()).set("name", p.getName()).set("type", p.getType()).set("brand", p.getBrand())
                .set("color", p.getColor()).set("price", p.getPrice()).set("lowStockThreshold", p.getLowStockThreshold())
                .set("updatedAt", java.time.Instant.now());
        Map<String, Integer> before = p.getStock();
        for (var e : target.entrySet()) {
            int delta = e.getValue() - before.getOrDefault(e.getKey(), 0);
            upd.inc("stock." + e.getKey(), delta);
        }
        for (String k : before.keySet()) if (!target.containsKey(k)) upd.unset("stock." + k);
        mongo.updateFirst(idQuery(id), upd, Product.class);

        for (var e : target.entrySet()) {
            int delta = e.getValue() - before.getOrDefault(e.getKey(), 0);
            if (delta != 0) log(p, e.getKey(), StockMovement.Type.ADJUSTMENT, delta, "manual edit", u.name());
        }
        return recompute(id);
    }

    public void delete(String id) {
        Product p = get(id);
        products.delete(p);
    }

    public Product restock(String id, RestockRequest r) {
        String size = Sizes.norm(r.size());
        if (size == null) throw ApiException.badRequest("Invalid size");
        Product p = get(id);
        mongo.updateFirst(idQuery(id), new Update().inc("stock." + size, r.quantity()), Product.class);
        log(p, size, StockMovement.Type.RESTOCK, r.quantity(), r.note(), Ctx.user().name());
        return recompute(id);
    }

    // ---------- stock primitives used by billing and bulk import ----------

    /** Atomically take stock. Returns false (nothing changed) when there is not enough. */
    public boolean tryDecrement(String tenantId, String productId, String size, int qty) {
        Query q = new Query(Criteria.where("_id").is(productId).and("tenantId").is(tenantId).and("stock." + size).gte(qty));
        Update u = new Update().inc("stock." + size, -qty).inc("sold." + size, qty);
        boolean ok = mongo.findAndModify(q, u, Product.class) != null;
        if (ok) recompute(productId);
        return ok;
    }

    /** Reverse a sale (rollback or invoice cancellation). */
    public void increment(String tenantId, String productId, String size, int qty) {
        Query q = new Query(Criteria.where("_id").is(productId).and("tenantId").is(tenantId));
        Update u = new Update().inc("stock." + size, qty).inc("sold." + size, -qty);
        if (mongo.findAndModify(q, u, Product.class) != null) recompute(productId);
    }

    public void log(Product p, String size, StockMovement.Type type, int delta, String ref, String userName) {
        StockMovement m = new StockMovement();
        m.setTenantId(p.getTenantId());
        m.setProductId(p.getId());
        m.setSku(p.getSku());
        m.setProductName(p.getName());
        m.setSize(size);
        m.setType(type);
        m.setDelta(delta);
        m.setReference(ref);
        m.setUserName(userName);
        movements.save(m);
    }

    /** Re-derive totals and the low-stock flag from the current stock/sold maps. */
    public Product recompute(String id) {
        Product p = products.findById(id).orElse(null);
        if (p == null) return null;
        int ts = Product.sum(p.getStock());
        int tsold = Product.sum(p.getSold());
        boolean low = p.computeLow();
        if (ts != p.getTotalStock() || tsold != p.getTotalSold() || low != p.isLowStock()) {
            mongo.updateFirst(idQuery(id), new Update().set("totalStock", ts).set("totalSold", tsold).set("lowStock", low), Product.class);
            p.setTotalStock(ts);
            p.setTotalSold(tsold);
            p.setLowStock(low);
        }
        return p;
    }

    public String generateSku(String tenantId) {
        for (int i = 0; i < 20; i++) {
            String sku = "SKU-" + String.format("%05d", counters.next("sku:" + tenantId));
            if (products.findByTenantIdAndSku(tenantId, sku).isEmpty()) return sku;
        }
        throw ApiException.conflict("Could not generate a SKU, please enter one");
    }

    public Tenant tenant() {
        return tenants.findById(Ctx.tenantId()).orElseThrow(() -> ApiException.notFound("Shop not found"));
    }

    // ---------- helpers ----------

    private Query idQuery(String id) {
        return new Query(Criteria.where("_id").is(id).and("tenantId").is(Ctx.tenantId()));
    }

    private void apply(Product p, ProductRequest r, Tenant t) {
        p.setName(r.name().trim());
        p.setType(canonicalType(t, r.type()));
        p.setBrand(blankToNull(r.brand()));
        p.setColor(blankToNull(r.color()));
        p.setPrice(r.price());
        p.setLowStockThreshold(r.lowStockThreshold() == null ? t.getDefaultLowStockThreshold() : r.lowStockThreshold());
    }

    public static String canonicalType(Tenant t, String type) {
        if (type == null) throw ApiException.badRequest("Type is required");
        return t.getProductTypes().stream().filter(x -> x.equalsIgnoreCase(type.trim())).findFirst()
                .orElseThrow(() -> ApiException.badRequest("Unknown type '" + type + "'. Allowed: " + String.join(", ", t.getProductTypes())));
    }

    private static Map<String, Integer> cleanStock(Map<String, Integer> in) {
        Map<String, Integer> out = new LinkedHashMap<>();
        for (String s : Sizes.ALL) {
            for (var e : in.entrySet()) {
                if (s.equals(Sizes.norm(e.getKey()))) out.put(s, e.getValue());
            }
        }
        if (out.size() != in.size()) throw ApiException.badRequest("Sizes must be one of " + String.join(", ", Sizes.ALL));
        if (out.isEmpty()) throw ApiException.badRequest("Add at least one size");
        return out;
    }

    private static String blankToNull(String s) { return s == null || s.isBlank() ? null : s.trim(); }
}
