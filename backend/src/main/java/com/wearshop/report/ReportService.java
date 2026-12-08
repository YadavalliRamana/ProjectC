package com.wearshop.report;

import com.wearshop.billing.Invoice;
import com.wearshop.billing.Invoice.InvoiceItem;
import com.wearshop.common.ApiException;
import com.wearshop.common.CacheService;
import com.wearshop.common.Ctx;
import com.wearshop.product.Product;
import com.wearshop.product.Sizes;
import com.wearshop.report.ReportDtos.*;
import com.wearshop.tenant.Tenant;
import com.wearshop.tenant.TenantRepository;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.stereotype.Service;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.time.temporal.TemporalAdjusters;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class ReportService {
    private static final Duration TTL = Duration.ofMinutes(5);
    private final MongoTemplate mongo;
    private final TenantRepository tenants;
    private final CacheService cache;

    public ReportService(MongoTemplate mongo, TenantRepository tenants, CacheService cache) {
        this.mongo = mongo;
        this.tenants = tenants;
        this.cache = cache;
    }

    private Tenant tenant() {
        return tenants.findById(Ctx.tenantId()).orElseThrow(() -> ApiException.notFound("Shop not found"));
    }

    /** period: DAY | WEEK | MONTH | YEAR (relative to `date`, default today) | CUSTOM (from..to inclusive). */
    public SalesReport sales(String period, LocalDate date, LocalDate from, LocalDate to) { return sales(period, date, from, to, null); }

    /** userId != null limits the report to bills created by that user (staff personal dashboard). */
    public SalesReport sales(String period, LocalDate date, LocalDate from, LocalDate to, String userId) {
        Tenant t = tenant();
        ZoneId zone = ZoneId.of(t.getTimezone());
        String p = period == null ? "DAY" : period.toUpperCase();
        LocalDate anchor = date != null ? date : LocalDate.now(zone);
        LocalDate f, e;
        switch (p) {
            case "DAY" -> { f = anchor; e = anchor; }
            case "WEEK" -> { f = anchor.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)); e = f.plusDays(6); }
            case "MONTH" -> { f = anchor.withDayOfMonth(1); e = anchor.with(TemporalAdjusters.lastDayOfMonth()); }
            case "YEAR" -> { f = anchor.withDayOfYear(1); e = anchor.with(TemporalAdjusters.lastDayOfYear()); }
            case "CUSTOM" -> {
                if (from == null || to == null) throw ApiException.badRequest("Choose a from and to date");
                if (to.isBefore(from)) throw ApiException.badRequest("'To' date cannot be before 'from' date");
                if (ChronoUnit.DAYS.between(from, to) > 1100) throw ApiException.badRequest("Range too large (max ~3 years)");
                f = from; e = to;
            }
            default -> throw ApiException.badRequest("Unknown period");
        }
        String key = "rpt:" + t.getId() + ":" + p + ":" + f + ":" + e + (userId == null ? "" : ":u" + userId);
        SalesReport hit = cache.get(key);
        if (hit != null) return hit;

        long days = ChronoUnit.DAYS.between(f, e) + 1;
        String bucket = days <= 62 ? "DAY" : days <= 800 ? "MONTH" : "YEAR";

        Instant start = f.atStartOfDay(zone).toInstant();
        Instant end = e.plusDays(1).atStartOfDay(zone).toInstant();
        Criteria paidC = Criteria.where("tenantId").is(t.getId())
                .and("status").is(Invoice.Status.PAID).and("createdAt").gte(start).lt(end);
        Criteria cancC = Criteria.where("tenantId").is(t.getId())
                .and("status").is(Invoice.Status.CANCELLED).and("createdAt").gte(start).lt(end);
        if (userId != null) { paidC.and("createdById").is(userId); cancC.and("createdById").is(userId); }
        List<Invoice> paid = mongo.find(new Query(paidC), Invoice.class);
        long cancelled = mongo.count(new Query(cancC), Invoice.class);
        Map<String, String> staffName = new HashMap<>();
        Map<String, long[]> staffCount = new HashMap<>();
        Map<String, BigDecimal> staffSales = new HashMap<>();

        // zero-filled buckets so charts have continuous axes
        LinkedHashMap<String, long[]> units = new LinkedHashMap<>();
        LinkedHashMap<String, BigDecimal> sales = new LinkedHashMap<>();
        for (String b : bucketLabels(f, e, bucket)) { units.put(b, new long[]{0, 0}); sales.put(b, BigDecimal.ZERO); }

        BigDecimal totalSales = BigDecimal.ZERO, discount = BigDecimal.ZERO, tax = BigDecimal.ZERO;
        long unitsSold = 0;
        Map<String, long[]> prodUnits = new HashMap<>();
        Map<String, BigDecimal> prodSales = new HashMap<>();
        Map<String, InvoiceItem> prodMeta = new HashMap<>();
        Map<String, long[]> typeUnits = new TreeMap<>();
        Map<String, BigDecimal> typeSales = new HashMap<>();
        Map<String, Long> sizeUnits = new HashMap<>();
        Map<String, long[]> payCount = new TreeMap<>();
        Map<String, BigDecimal> paySales = new HashMap<>();

        for (Invoice inv : paid) {
            String b = bucketOf(inv.getCreatedAt().atZone(zone).toLocalDate(), bucket);
            long invUnits = 0;
            for (InvoiceItem it : inv.getItems()) {
                invUnits += it.getQuantity();
                prodUnits.computeIfAbsent(it.getProductId(), k -> new long[1])[0] += it.getQuantity();
                prodSales.merge(it.getProductId(), it.getLineTotal(), BigDecimal::add);
                prodMeta.putIfAbsent(it.getProductId(), it);
                typeUnits.computeIfAbsent(it.getType(), k -> new long[1])[0] += it.getQuantity();
                typeSales.merge(it.getType(), it.getLineTotal(), BigDecimal::add);
                sizeUnits.merge(it.getSize(), (long) it.getQuantity(), Long::sum);
            }
            unitsSold += invUnits;
            totalSales = totalSales.add(inv.getTotal());
            discount = discount.add(inv.getDiscountAmount() == null ? BigDecimal.ZERO : inv.getDiscountAmount());
            tax = tax.add(inv.getTaxAmount() == null ? BigDecimal.ZERO : inv.getTaxAmount());
            long[] u = units.get(b);
            if (u != null) { u[0] += invUnits; u[1] += 1; sales.merge(b, inv.getTotal(), BigDecimal::add); }
            String sid = inv.getCreatedById() == null ? "-" : inv.getCreatedById();
            staffName.putIfAbsent(sid, inv.getCreatedByName() == null ? "Unknown" : inv.getCreatedByName());
            long[] sc = staffCount.computeIfAbsent(sid, k -> new long[2]); sc[0]++; sc[1] += invUnits;
            staffSales.merge(sid, inv.getTotal(), BigDecimal::add);
            String mode = inv.getPaymentMode().name();
            payCount.computeIfAbsent(mode, k -> new long[1])[0]++;
            paySales.merge(mode, inv.getTotal(), BigDecimal::add);
        }

        List<TrendPoint> trend = new ArrayList<>();
        for (var en : units.entrySet())
            trend.add(new TrendPoint(en.getKey(), sales.get(en.getKey()), en.getValue()[0], en.getValue()[1]));

        List<TopProduct> top = prodUnits.entrySet().stream()
                .map(en -> {
                    InvoiceItem m = prodMeta.get(en.getKey());
                    return new TopProduct(en.getKey(), m.getSku(), m.getName(), m.getType(), en.getValue()[0], prodSales.get(en.getKey()));
                })
                .sorted(Comparator.comparingLong(TopProduct::units).reversed().thenComparing(TopProduct::name))
                .limit(10).toList();

        List<TypeRow> byType = typeUnits.entrySet().stream()
                .map(en -> new TypeRow(en.getKey(), en.getValue()[0], typeSales.get(en.getKey()))).toList();
        List<SizeRow> bySize = Sizes.ALL.stream().map(s -> new SizeRow(s, sizeUnits.getOrDefault(s, 0L))).toList();
        List<PaymentRow> byPay = payCount.entrySet().stream()
                .map(en -> new PaymentRow(en.getKey(), en.getValue()[0], paySales.get(en.getKey()))).toList();

        BigDecimal avg = paid.isEmpty() ? BigDecimal.ZERO
                : totalSales.divide(BigDecimal.valueOf(paid.size()), 2, java.math.RoundingMode.HALF_UP);
        SalesReport r = new SalesReport(p, f, e, bucket, t.getCurrency(),
                new Summary(totalSales, paid.size(), unitsSold, avg, discount, tax, cancelled),
                trend, top, byType, bySize, byPay,
                staffCount.entrySet().stream()
                        .map(en -> new StaffRow(en.getKey(), staffName.get(en.getKey()), en.getValue()[0], en.getValue()[1], staffSales.get(en.getKey())))
                        .sorted(Comparator.comparing(StaffRow::sales).reversed()).toList());
        cache.put(key, r, TTL);
        return r;
    }

    public List<StockRow> stock(String type, boolean lowOnly) {
        Criteria c = Criteria.where("tenantId").is(Ctx.tenantId());
        if (type != null && !type.isBlank()) c.and("type").is(type);
        if (lowOnly) c.and("lowStock").is(true);
        return mongo.find(new Query(c), Product.class).stream()
                .map(p -> new StockRow(p.getId(), p.getSku(), p.getName(), p.getType(),
                        p.getTotalStock() + p.getTotalSold(), p.getTotalSold(), p.getTotalStock(),
                        p.isLowStock(), p.getLowStockThreshold(), p.getStock()))
                .sorted(Comparator.comparing(StockRow::lowStock).reversed().thenComparing(StockRow::name))
                .toList();
    }

    // ---------- exports ----------

    public byte[] exportSales(String period, LocalDate date, LocalDate from, LocalDate to) {
        SalesReport r = sales(period, date, from, to);
        try (Workbook wb = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            CellStyle bold = boldStyle(wb);
            Sheet s = wb.createSheet("Summary");
            String[][] rows = {
                    {"Period", r.from() + " to " + r.to()},
                    {"Total sales (" + r.currency() + ")", r.summary().totalSales().toPlainString()},
                    {"Invoices", String.valueOf(r.summary().invoices())},
                    {"Units sold", String.valueOf(r.summary().unitsSold())},
                    {"Average bill", r.summary().avgBill().toPlainString()},
                    {"Discounts given", r.summary().discountTotal().toPlainString()},
                    {"Tax collected", r.summary().taxTotal().toPlainString()},
                    {"Cancelled invoices", String.valueOf(r.summary().cancelledInvoices())}};
            for (int i = 0; i < rows.length; i++) {
                Row row = s.createRow(i);
                Cell a = row.createCell(0); a.setCellValue(rows[i][0]); a.setCellStyle(bold);
                row.createCell(1).setCellValue(rows[i][1]);
            }
            s.setColumnWidth(0, 9000); s.setColumnWidth(1, 9000);

            sheet(wb, bold, "Trend", new String[]{"Date/Month", "Sales", "Units", "Invoices"},
                    r.trend().stream().map(x -> new Object[]{x.label(), x.sales(), x.units(), x.invoices()}).toList());
            sheet(wb, bold, "Products", new String[]{"SKU", "Name", "Type", "Units sold", "Sales"},
                    r.topProducts().stream().map(x -> new Object[]{x.sku(), x.name(), x.type(), x.units(), x.sales()}).toList());

            Tenant t = tenant();
            ZoneId zone = ZoneId.of(t.getTimezone());
            DateTimeFormatter df = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");
            List<Invoice> invs = mongo.find(new Query(Criteria.where("tenantId").is(t.getId())
                    .and("createdAt").gte(r.from().atStartOfDay(zone).toInstant()).lt(r.to().plusDays(1).atStartOfDay(zone).toInstant()))
                    .with(org.springframework.data.domain.Sort.by("createdAt")), Invoice.class);
            sheet(wb, bold, "Invoices", new String[]{"Number", "Date", "Customer", "Payment", "Status", "Subtotal", "Discount", "Tax", "Total"},
                    invs.stream().map(i -> new Object[]{i.getNumber(), df.format(i.getCreatedAt().atZone(zone)),
                            i.getCustomerName(), i.getPaymentMode().name(), i.getStatus().name(), i.getSubTotal(),
                            i.getDiscountAmount(), i.getTaxAmount(), i.getTotal()}).toList());
            wb.write(out);
            return out.toByteArray();
        } catch (IOException e) { throw new IllegalStateException(e); }
    }

    public byte[] exportStock(String type, boolean lowOnly) {
        try (Workbook wb = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            List<Object[]> rows = stock(type, lowOnly).stream().map(x -> {
                Object[] o = new Object[8 + Sizes.ALL.size()];
                o[0] = x.sku(); o[1] = x.name(); o[2] = x.type(); o[3] = x.stocked(); o[4] = x.sold(); o[5] = x.remaining();
                o[6] = x.lowStockThreshold(); o[7] = x.lowStock() ? "LOW" : "";
                for (int i = 0; i < Sizes.ALL.size(); i++) o[8 + i] = x.stock().get(Sizes.ALL.get(i));
                return o;
            }).toList();
            List<String> h = new ArrayList<>(List.of("SKU", "Name", "Type", "Total stocked", "Sold", "Remaining", "Threshold", "Alert"));
            h.addAll(Sizes.ALL);
            sheet(wb, boldStyle(wb), "Stock", h.toArray(new String[0]), rows);
            wb.write(out);
            return out.toByteArray();
        } catch (IOException e) { throw new IllegalStateException(e); }
    }

    private static CellStyle boldStyle(Workbook wb) {
        CellStyle st = wb.createCellStyle();
        Font f = wb.createFont();
        f.setBold(true);
        st.setFont(f);
        return st;
    }

    private static void sheet(Workbook wb, CellStyle bold, String name, String[] headers, List<Object[]> data) {
        Sheet s = wb.createSheet(name);
        Row h = s.createRow(0);
        for (int i = 0; i < headers.length; i++) {
            Cell c = h.createCell(i);
            c.setCellValue(headers[i]);
            c.setCellStyle(bold);
            s.setColumnWidth(i, 4200);
        }
        int r = 1;
        for (Object[] row : data) {
            Row x = s.createRow(r++);
            for (int i = 0; i < row.length; i++) {
                Object v = row[i];
                if (v == null) continue;
                // cell values starting with = + - @ are written as text-safe strings (spreadsheet formula injection)
                if (v instanceof BigDecimal b) x.createCell(i).setCellValue(b.doubleValue());
                else if (v instanceof Number n) x.createCell(i).setCellValue(n.doubleValue());
                else {
                    String str = v.toString();
                    if (!str.isEmpty() && "=+-@".indexOf(str.charAt(0)) >= 0) str = "'" + str;
                    x.createCell(i).setCellValue(str);
                }
            }
        }
        s.createFreezePane(0, 1);
    }

    // ---------- bucket helpers ----------

    private static String bucketOf(LocalDate d, String bucket) {
        return switch (bucket) {
            case "DAY" -> d.toString();
            case "MONTH" -> d.toString().substring(0, 7);
            default -> d.toString().substring(0, 4);
        };
    }

    private static List<String> bucketLabels(LocalDate f, LocalDate e, String bucket) {
        LinkedHashSet<String> out = new LinkedHashSet<>();
        for (LocalDate d = f; !d.isAfter(e); d = bucket.equals("DAY") ? d.plusDays(1) : bucket.equals("MONTH") ? d.plusMonths(1).withDayOfMonth(1) : d.plusYears(1).withDayOfYear(1))
            out.add(bucketOf(d, bucket));
        out.add(bucketOf(e, bucket));
        return out.stream().collect(Collectors.toList());
    }
}
