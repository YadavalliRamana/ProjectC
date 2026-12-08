package com.wearshop.product;

import com.wearshop.common.ApiException;
import com.wearshop.common.AuthUser;
import com.wearshop.common.Ctx;
import com.wearshop.config.AppProperties;
import com.wearshop.product.ProductDtos.BulkResult;
import com.wearshop.product.ProductDtos.RowError;
import com.wearshop.tenant.Tenant;
import org.apache.commons.csv.CSVFormat;
import org.apache.commons.csv.CSVParser;
import org.apache.commons.csv.CSVRecord;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.*;

/**
 * Bulk inventory upload (.xlsx or .csv). Rows are applied independently: valid rows are saved,
 * invalid rows are reported back with their row number.
 * Columns: sku, name, type, brand, color, price, lowStockThreshold, XS, S, M, L, XL, XXL
 */
@Service
public class BulkImportService {
    private static final List<String> HEADERS =
            List.of("sku", "name", "type", "brand", "color", "price", "lowStockThreshold", "XS", "S", "M", "L", "XL", "XXL");

    private final ProductService products;
    private final ProductRepository repo;
    private final MongoTemplate mongo;
    private final AppProperties props;

    public BulkImportService(ProductService products, ProductRepository repo, MongoTemplate mongo, AppProperties props) {
        this.products = products;
        this.repo = repo;
        this.mongo = mongo;
        this.props = props;
    }

    public BulkResult importFile(MultipartFile file, boolean setMode) {
        if (file == null || file.isEmpty()) throw ApiException.badRequest("Please choose a file");
        String name = Optional.ofNullable(file.getOriginalFilename()).orElse("").toLowerCase();
        List<Map<String, String>> rows;
        try (InputStream in = file.getInputStream()) {
            if (name.endsWith(".csv")) rows = readCsv(in);
            else if (name.endsWith(".xlsx")) rows = readXlsx(in);
            else throw ApiException.badRequest("Upload an .xlsx or .csv file (use the template)");
        } catch (IOException | RuntimeException e) {
            if (e instanceof ApiException a) throw a;
            throw ApiException.badRequest("Could not read the file. Is it a valid .xlsx/.csv?");
        }
        if (rows.size() > props.limits().bulkMaxRows())
            throw ApiException.badRequest("Too many rows (max " + props.limits().bulkMaxRows() + " per upload)");

        Tenant tenant = products.tenant();
        AuthUser user = Ctx.user();
        int created = 0, updated = 0;
        List<RowError> errors = new ArrayList<>();

        for (int i = 0; i < rows.size(); i++) {
            Map<String, String> r = rows.get(i);
            int rowNo = i + 2; // header is row 1
            String sku = r.getOrDefault("sku", "").trim().toUpperCase();
            try {
                boolean wasCreated = applyRow(tenant, user, r, sku, setMode);
                if (wasCreated) created++; else updated++;
            } catch (ApiException e) {
                errors.add(new RowError(rowNo, sku, e.getMessage()));
            } catch (Exception e) {
                errors.add(new RowError(rowNo, sku, "Unexpected error in this row"));
            }
        }
        return new BulkResult(rows.size(), created, updated, errors.size(), errors);
    }

    private boolean applyRow(Tenant t, AuthUser user, Map<String, String> r, String sku, boolean setMode) {
        if (sku.isEmpty()) throw ApiException.badRequest("SKU is required");
        if (sku.length() > 40) throw ApiException.badRequest("SKU is too long");

        Map<String, Integer> qty = new LinkedHashMap<>();
        for (String s : Sizes.ALL) {
            String v = r.getOrDefault(s.toLowerCase(), "").trim();
            if (v.isEmpty()) continue;
            qty.put(s, parseQty(v, s));
        }
        BigDecimal price = null;
        String ps = r.getOrDefault("price", "").trim();
        if (!ps.isEmpty()) {
            try { price = new BigDecimal(ps.replace(",", "")); } catch (NumberFormatException e) { throw ApiException.badRequest("Price is not a number"); }
            if (price.signum() <= 0 || price.scale() > 2 && price.stripTrailingZeros().scale() > 2) throw ApiException.badRequest("Price must be positive with up to 2 decimals");
        }
        Integer threshold = null;
        String ts = r.getOrDefault("lowstockthreshold", "").trim();
        if (!ts.isEmpty()) threshold = parseQty(ts, "lowStockThreshold");
        String type = r.getOrDefault("type", "").trim();
        String pname = r.getOrDefault("name", "").trim();

        Product existing = repo.findByTenantIdAndSku(t.getId(), sku).orElse(null);
        if (existing == null) {
            if (pname.isEmpty()) throw ApiException.badRequest("Name is required for a new product");
            if (type.isEmpty()) throw ApiException.badRequest("Type is required for a new product");
            if (price == null) throw ApiException.badRequest("Price is required for a new product");
            if (qty.isEmpty()) throw ApiException.badRequest("Enter a quantity for at least one size");
            Product p = new Product();
            p.setTenantId(t.getId());
            p.setSku(sku);
            p.setName(pname);
            p.setType(ProductService.canonicalType(t, type));
            p.setBrand(blank(r.get("brand")));
            p.setColor(blank(r.get("color")));
            p.setPrice(price);
            p.setLowStockThreshold(threshold == null ? t.getDefaultLowStockThreshold() : threshold);
            p.setStock(qty);
            p.setTotalStock(Product.sum(qty));
            p.setLowStock(p.computeLow());
            p = repo.save(p);
            for (var e : qty.entrySet())
                if (e.getValue() > 0) products.log(p, e.getKey(), StockMovement.Type.INITIAL, e.getValue(), "bulk upload", user.name());
            return true;
        }

        Update u = new Update().set("updatedAt", java.time.Instant.now());
        if (!pname.isEmpty()) u.set("name", pname);
        if (!type.isEmpty()) u.set("type", ProductService.canonicalType(t, type));
        if (blank(r.get("brand")) != null) u.set("brand", blank(r.get("brand")));
        if (blank(r.get("color")) != null) u.set("color", blank(r.get("color")));
        if (price != null) u.set("price", price);
        if (threshold != null) u.set("lowStockThreshold", threshold);
        Map<String, Integer> before = existing.getStock();
        Map<String, Integer> deltas = new LinkedHashMap<>();
        for (var e : qty.entrySet()) {
            int delta = setMode ? e.getValue() - before.getOrDefault(e.getKey(), 0) : e.getValue();
            u.inc("stock." + e.getKey(), delta);
            deltas.put(e.getKey(), delta);
        }
        mongo.updateFirst(new Query(Criteria.where("_id").is(existing.getId()).and("tenantId").is(t.getId())), u, Product.class);
        for (var e : deltas.entrySet())
            if (e.getValue() != 0)
                products.log(existing, e.getKey(), setMode ? StockMovement.Type.ADJUSTMENT : StockMovement.Type.RESTOCK,
                        e.getValue(), "bulk upload", user.name());
        products.recompute(existing.getId());
        return false;
    }

    private static int parseQty(String v, String col) {
        try {
            BigDecimal d = new BigDecimal(v);
            if (d.stripTrailingZeros().scale() > 0) throw new NumberFormatException();
            int n = d.intValueExact();
            if (n < 0 || n > 1_000_000) throw new NumberFormatException();
            return n;
        } catch (ArithmeticException | NumberFormatException e) {
            throw ApiException.badRequest("'" + col + "' must be a whole number (0 or more)");
        }
    }

    private static String blank(String s) { return s == null || s.isBlank() ? null : s.trim(); }

    // ---------- parsing ----------

    private static String key(String h) { return h == null ? "" : h.replaceAll("[^A-Za-z]", "").toLowerCase(); }

    private List<Map<String, String>> readCsv(InputStream in) throws IOException {
        try (CSVParser p = CSVFormat.DEFAULT.builder().setHeader().setSkipHeaderRecord(true).setIgnoreEmptyLines(true)
                .setTrim(true).build().parse(new InputStreamReader(in, StandardCharsets.UTF_8))) {
            List<String> names = p.getHeaderNames();
            requireHeaders(names);
            List<Map<String, String>> out = new ArrayList<>();
            for (CSVRecord rec : p) {
                Map<String, String> m = new HashMap<>();
                for (String h : names) if (h != null && rec.isMapped(h)) m.put(key(h), rec.get(h));
                if (m.values().stream().anyMatch(v -> v != null && !v.isBlank())) out.add(m);
            }
            return out;
        }
    }

    private List<Map<String, String>> readXlsx(InputStream in) throws IOException {
        try (Workbook wb = new XSSFWorkbook(in)) {
            Sheet sheet = wb.getSheetAt(0);
            DataFormatter fmt = new DataFormatter(Locale.ROOT);
            Row head = sheet.getRow(sheet.getFirstRowNum());
            if (head == null) throw ApiException.badRequest("The file is empty");
            List<String> names = new ArrayList<>();
            for (int c = 0; c < head.getLastCellNum(); c++) names.add(fmt.formatCellValue(head.getCell(c)));
            requireHeaders(names);
            List<Map<String, String>> out = new ArrayList<>();
            for (int r = sheet.getFirstRowNum() + 1; r <= sheet.getLastRowNum(); r++) {
                Row row = sheet.getRow(r);
                if (row == null) continue;
                Map<String, String> m = new HashMap<>();
                boolean any = false;
                for (int c = 0; c < names.size(); c++) {
                    Cell cell = row.getCell(c);
                    String v = cell == null ? "" : fmt.formatCellValue(cell, wb.getCreationHelper().createFormulaEvaluator()).trim();
                    if (!v.isEmpty()) any = true;
                    m.put(key(names.get(c)), v);
                }
                if (any) out.add(m);
            }
            return out;
        }
    }

    private static void requireHeaders(List<String> names) {
        Set<String> have = new HashSet<>();
        names.forEach(n -> have.add(key(n)));
        for (String h : List.of("sku", "name", "type", "price"))
            if (!have.contains(h)) throw ApiException.badRequest("Missing column '" + h + "'. Download and use the template.");
    }

    // ---------- template ----------

    public byte[] template() {
        try (Workbook wb = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Sheet s = wb.createSheet("Inventory");
            CellStyle bold = wb.createCellStyle();
            Font f = wb.createFont();
            f.setBold(true);
            bold.setFont(f);
            Row h = s.createRow(0);
            for (int i = 0; i < HEADERS.size(); i++) {
                Cell c = h.createCell(i);
                c.setCellValue(HEADERS.get(i));
                c.setCellStyle(bold);
                s.setColumnWidth(i, i == 1 ? 8000 : 3600);
            }
            Object[][] sample = {
                    {"SH-BLU-001", "Slim Fit Cotton Shirt", "Shirt", "Urban", "Blue", 899, 5, 3, 10, 12, 10, 6, 2},
                    {"TS-BLK-010", "Round Neck T-Shirt", "T-Shirt", "Urban", "Black", 499, 5, null, 15, 20, 15, 10, 5},
                    {"PN-KHK-004", "Chino Pant", "Pant", "", "Khaki", 1299, 4, null, 8, 10, 10, 6, null}};
            for (int r = 0; r < sample.length; r++) {
                Row row = s.createRow(r + 1);
                for (int c = 0; c < sample[r].length; c++) {
                    Object v = sample[r][c];
                    if (v instanceof Number n) row.createCell(c).setCellValue(n.doubleValue());
                    else if (v != null) row.createCell(c).setCellValue(v.toString());
                }
            }
            Sheet n = wb.createSheet("Instructions");
            String[] lines = {
                    "One row per product. Size columns hold the quantity for that size; leave blank if you do not carry the size.",
                    "sku, name, type, price are required for new products. Type must match one of your shop's product types.",
                    "If the SKU already exists the product is updated. Quantities are ADDED to stock (or replace stock if you pick 'Set' mode).",
                    "Delete the three sample rows before uploading your own data.",
                    "Max 2000 rows per upload."};
            for (int i = 0; i < lines.length; i++) n.createRow(i).createCell(0).setCellValue(lines[i]);
            n.setColumnWidth(0, 22000);
            wb.write(out);
            return out.toByteArray();
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }
}
