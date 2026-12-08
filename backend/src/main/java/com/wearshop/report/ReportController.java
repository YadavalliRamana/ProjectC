package com.wearshop.report;

import com.wearshop.report.ReportDtos.SalesReport;
import com.wearshop.report.ReportDtos.StockRow;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.*;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/reports")
@PreAuthorize("hasRole('ADMIN')")
public class ReportController {
    private static final MediaType XLSX = MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    private final ReportService reports;

    public ReportController(ReportService reports) { this.reports = reports; }

    @GetMapping("/sales")
    public SalesReport sales(@RequestParam(defaultValue = "DAY") String period,
                             @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
                             @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                             @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return reports.sales(period, date, from, to);
    }

    /** Personal sales dashboard: any signed-in user, limited to bills they created. */
    @GetMapping("/my-sales")
    @PreAuthorize("isAuthenticated()")
    public SalesReport mySales(@RequestParam(defaultValue = "DAY") String period,
                               @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
                               @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                               @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return reports.sales(period, date, from, to, com.wearshop.common.Ctx.user().userId());
    }

    @GetMapping("/sales/export")
    public ResponseEntity<byte[]> exportSales(@RequestParam(defaultValue = "DAY") String period,
                                              @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
                                              @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                              @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return file(reports.exportSales(period, date, from, to), "sales-report.xlsx");
    }

    @GetMapping("/stock")
    public List<StockRow> stock(@RequestParam(required = false) String type,
                                @RequestParam(defaultValue = "false") boolean lowOnly) {
        return reports.stock(type, lowOnly);
    }

    @GetMapping("/stock/export")
    public ResponseEntity<byte[]> exportStock(@RequestParam(required = false) String type,
                                              @RequestParam(defaultValue = "false") boolean lowOnly) {
        return file(reports.exportStock(type, lowOnly), "stock-report.xlsx");
    }

    private static ResponseEntity<byte[]> file(byte[] b, String name) {
        return ResponseEntity.ok().contentType(XLSX)
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(name).build().toString())
                .body(b);
    }
}
