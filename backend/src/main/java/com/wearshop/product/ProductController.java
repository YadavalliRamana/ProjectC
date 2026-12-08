package com.wearshop.product;

import com.wearshop.product.ProductDtos.*;
import jakarta.validation.Valid;
import org.springframework.http.*;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

@RestController
@RequestMapping("/api/products")
public class ProductController {
    private final ProductService service;
    private final BulkImportService bulk;

    public ProductController(ProductService service, BulkImportService bulk) {
        this.service = service;
        this.bulk = bulk;
    }

    @GetMapping
    public PageView<ProductView> list(@RequestParam(required = false) String q,
                                      @RequestParam(required = false) String type,
                                      @RequestParam(required = false) Boolean lowStock,
                                      @RequestParam(defaultValue = "0") int page,
                                      @RequestParam(defaultValue = "20") int size) {
        return service.list(q, type, lowStock, page, size);
    }

    @GetMapping("/summary")
    public StockSummary summary() { return service.summary(); }

    @GetMapping("/{id}")
    public ProductView get(@PathVariable String id) { return ProductView.of(service.get(id)); }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ProductView create(@Valid @RequestBody ProductRequest r) { return ProductView.of(service.create(r)); }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ProductView update(@PathVariable String id, @Valid @RequestBody ProductRequest r) {
        return ProductView.of(service.update(id, r));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public void delete(@PathVariable String id) { service.delete(id); }

    @PostMapping("/{id}/restock")
    @PreAuthorize("hasRole('ADMIN')")
    public ProductView restock(@PathVariable String id, @Valid @RequestBody RestockRequest r) {
        return ProductView.of(service.restock(id, r));
    }

    @GetMapping("/{id}/movements")
    public List<MovementView> movements(@PathVariable String id) { return service.movements(id); }

    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping(value = "/bulk", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public BulkResult bulkUpload(@RequestParam("file") MultipartFile file,
                                 @RequestParam(defaultValue = "ADD") String mode) {
        return bulk.importFile(file, "SET".equalsIgnoreCase(mode));
    }

    @GetMapping("/bulk/template")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<byte[]> template() {
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename("inventory-template.xlsx").build().toString())
                .body(bulk.template());
    }
}
