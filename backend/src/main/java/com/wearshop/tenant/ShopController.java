package com.wearshop.tenant;

import com.wearshop.tenant.ShopDtos.ShopView;
import com.wearshop.tenant.ShopDtos.UpdateShop;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/shop")
public class ShopController {
    private final ShopService shop;

    public ShopController(ShopService shop) { this.shop = shop; }

    /** Any signed-in user may read shop details (needed for invoices and defaults). */
    @GetMapping
    public ShopView get() { return ShopView.of(shop.current()); }

    @PutMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ShopView update(@Valid @RequestBody UpdateShop req) { return ShopView.of(shop.update(req)); }

    @PostMapping(value = "/logo", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('ADMIN')")
    public ShopView uploadLogo(@RequestParam("file") MultipartFile file) { return ShopView.of(shop.uploadLogo(file)); }

    @PostMapping(value = "/proof", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('ADMIN')")
    public ShopView uploadProof(@RequestParam("file") MultipartFile file) { return ShopView.of(shop.uploadProof(file)); }

    @GetMapping("/logo")
    public ResponseEntity<byte[]> logo() {
        var l = shop.logo();
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(l.contentType()))
                .cacheControl(CacheControl.noCache().cachePrivate())
                .body(l.bytes());
    }

    @GetMapping("/proof")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<byte[]> proof() {
        var l = shop.proof();
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(l.contentType()))
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.inline().filename(l.name()).build().toString())
                .cacheControl(CacheControl.noStore())
                .body(l.bytes());
    }
}
