package com.wearshop.tenant;

import com.wearshop.common.ApiException;
import com.wearshop.common.CacheService;
import com.wearshop.common.Ctx;
import com.wearshop.product.ProductRepository;
import com.wearshop.tenant.ShopDtos.UpdateShop;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.time.Duration;
import java.time.ZoneId;
import java.util.*;

@Service
public class ShopService {
    private static final Set<String> LOGO_TYPES = Set.of("image/png", "image/jpeg", "image/webp");
    private static final Set<String> PROOF_TYPES = Set.of("application/pdf", "image/png", "image/jpeg");

    private final TenantRepository tenants;
    private final FileStorageService files;
    private final CacheService cache;
    private final ProductRepository products;

    public ShopService(TenantRepository tenants, FileStorageService files, CacheService cache, ProductRepository products) {
        this.tenants = tenants;
        this.files = files;
        this.cache = cache;
        this.products = products;
    }

    public Tenant current() {
        return tenants.findById(Ctx.tenantId()).orElseThrow(() -> ApiException.notFound("Shop not found"));
    }

    public Tenant update(UpdateShop r) {
        Tenant t = current();
        try { ZoneId.of(r.timezone()); } catch (Exception e) { throw ApiException.badRequest("Unknown time zone"); }

        // normalise product types (case-insensitive unique) and refuse to drop types that are in use
        LinkedHashMap<String, String> types = new LinkedHashMap<>();
        for (String s : r.productTypes()) types.putIfAbsent(s.trim().toLowerCase(), s.trim());
        for (String old : t.getProductTypes()) {
            if (!types.containsKey(old.toLowerCase()) && products.existsByTenantIdAndType(t.getId(), old))
                throw ApiException.badRequest("Product type '" + old + "' is in use and cannot be removed");
        }

        t.setShopName(r.shopName().trim());
        t.setEmail(r.email().trim());
        t.setPhone(r.phone().trim());
        t.setAddressLine(r.addressLine().trim());
        t.setCity(r.city().trim());
        t.setState(r.state().trim());
        t.setPincode(r.pincode().trim());
        t.setCountry(r.country() == null || r.country().isBlank() ? "India" : r.country().trim());
        t.setTaxId(r.taxId() == null ? null : r.taxId().trim());
        t.setTaxLabel(r.taxLabel() == null || r.taxLabel().isBlank() ? "Tax" : r.taxLabel().trim());
        t.setTaxPercent(r.taxPercent());
        t.setCurrency(r.currency().trim().toUpperCase());
        t.setTimezone(r.timezone());
        t.setInvoicePrefix(r.invoicePrefix().toUpperCase());
        t.setInvoiceFooter(r.invoiceFooter());
        t.setDefaultLowStockThreshold(r.defaultLowStockThreshold());
        t.setProductTypes(new ArrayList<>(types.values()));
        return tenants.save(t);
    }

    public Tenant uploadLogo(MultipartFile file) {
        Tenant t = current();
        FileRef ref = files.store(t.getId(), "logo", file, LOGO_TYPES, 2L * 1024 * 1024);
        FileRef old = t.getLogo();
        t.setLogo(ref);
        tenants.save(t);
        files.delete(t.getId(), old);
        cache.evict(logoKey(t.getId()));
        return t;
    }

    public Tenant uploadProof(MultipartFile file) {
        Tenant t = current();
        FileRef ref = files.store(t.getId(), "proof", file, PROOF_TYPES, 5L * 1024 * 1024);
        FileRef old = t.getProof();
        t.setProof(ref);
        tenants.save(t);
        files.delete(t.getId(), old);
        return t;
    }

    public FileStorageService.Loaded logo() {
        return logoFor(current());
    }

    /** Logo bytes are needed on every invoice/header, so they are cached in Redis. */
    public FileStorageService.Loaded logoFor(Tenant t) {
        if (t.getLogo() == null) throw ApiException.notFound("No logo uploaded");
        String key = logoKey(t.getId());
        Object hit = cache.get(key);
        if (hit instanceof byte[] b) return new FileStorageService.Loaded(b, t.getLogo().contentType(), t.getLogo().name());
        FileStorageService.Loaded l = files.load(t.getId(), t.getLogo());
        cache.put(key, l.bytes(), Duration.ofHours(1));
        return l;
    }

    public Optional<byte[]> logoBytesOrEmpty(Tenant t) {
        if (t.getLogo() == null) return Optional.empty();
        try { return Optional.of(logoFor(t).bytes()); } catch (Exception e) { return Optional.empty(); }
    }

    public FileStorageService.Loaded proof() {
        Tenant t = current();
        return files.load(t.getId(), t.getProof());
    }

    private static String logoKey(String tenantId) { return "logo:" + tenantId; }
}
