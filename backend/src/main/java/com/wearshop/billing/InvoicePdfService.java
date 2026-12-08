package com.wearshop.billing;

import com.lowagie.text.*;
import com.lowagie.text.Font;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfWriter;
import com.wearshop.billing.Invoice.InvoiceItem;
import com.wearshop.tenant.ShopService;
import com.wearshop.tenant.Tenant;
import org.springframework.stereotype.Service;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.text.DecimalFormat;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;

@Service
public class InvoicePdfService {
    private static final Color GREY = new Color(0x55, 0x55, 0x55);
    private static final Color LINE = new Color(0xDD, 0xDD, 0xDD);
    private final ShopService shop;

    public InvoicePdfService(ShopService shop) { this.shop = shop; }

    public byte[] render(Invoice inv) {
        Tenant t = shop.current();
        ZoneId zone = ZoneId.of(t.getTimezone());
        DecimalFormat money = new DecimalFormat("#,##0.00");
        String cur = inv.getCurrency() == null ? "" : inv.getCurrency();

        Font h1 = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 18);
        Font bold = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 10);
        Font norm = FontFactory.getFont(FontFactory.HELVETICA, 10);
        Font small = FontFactory.getFont(FontFactory.HELVETICA, 9, GREY);

        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Document doc = new Document(PageSize.A4, 40, 40, 40, 40);
            PdfWriter.getInstance(doc, out);
            doc.open();

            // header: logo + shop block, invoice block
            PdfPTable head = new PdfPTable(new float[]{3f, 2f});
            head.setWidthPercentage(100);
            PdfPCell left = noBorder();
            var logo = shop.logoBytesOrEmpty(t);
            if (logo.isPresent()) {
                try {
                    Image img = Image.getInstance(logo.get());
                    img.scaleToFit(70, 70);
                    left.addElement(img);
                } catch (Exception ignored) {}
            }
            left.addElement(new Paragraph(inv.getShopName(), h1));
            if (inv.getShopAddress() != null && !inv.getShopAddress().isBlank()) left.addElement(new Paragraph(inv.getShopAddress(), small));
            if (inv.getShopPhone() != null) left.addElement(new Paragraph("Phone: " + inv.getShopPhone(), small));
            if (inv.getShopTaxId() != null) left.addElement(new Paragraph(inv.getTaxLabel() + " No: " + inv.getShopTaxId(), small));
            head.addCell(left);

            PdfPCell right = noBorder();
            Paragraph title = new Paragraph(inv.getStatus() == Invoice.Status.CANCELLED ? "INVOICE (CANCELLED)" : "TAX INVOICE",
                    FontFactory.getFont(FontFactory.HELVETICA_BOLD, 14, inv.getStatus() == Invoice.Status.CANCELLED ? Color.RED : Color.BLACK));
            title.setAlignment(Element.ALIGN_RIGHT);
            right.addElement(title);
            right.addElement(rightText("No: " + inv.getNumber(), bold));
            right.addElement(rightText("Date: " + DateTimeFormatter.ofPattern("dd MMM yyyy, hh:mm a")
                    .format(inv.getCreatedAt().atZone(zone)), norm));
            right.addElement(rightText("Payment: " + inv.getPaymentMode(), norm));
            head.addCell(right);
            doc.add(head);
            doc.add(Chunk.NEWLINE);

            // customer
            Paragraph cust = new Paragraph();
            cust.add(new Chunk("Billed to: ", bold));
            String cn = inv.getCustomerName() == null ? "Walk-in customer" : inv.getCustomerName();
            cust.add(new Chunk(cn + (inv.getCustomerPhone() != null ? "  |  " + inv.getCustomerPhone() : ""), norm));
            doc.add(cust);
            doc.add(Chunk.NEWLINE);

            // items
            PdfPTable tbl = new PdfPTable(new float[]{0.6f, 3.4f, 1.6f, 0.9f, 0.8f, 1.3f, 1.5f});
            tbl.setWidthPercentage(100);
            tbl.setHeaderRows(1);
            for (String h : new String[]{"#", "Item", "SKU", "Size", "Qty", "Rate (" + cur + ")", "Amount (" + cur + ")"})
                tbl.addCell(headerCell(h, h.equals("Item") || h.equals("SKU") || h.equals("#") ? Element.ALIGN_LEFT : Element.ALIGN_RIGHT));
            int n = 1;
            for (InvoiceItem it : inv.getItems()) {
                tbl.addCell(cell(String.valueOf(n++), norm, Element.ALIGN_LEFT));
                tbl.addCell(cell(it.getName() + " (" + it.getType() + ")", norm, Element.ALIGN_LEFT));
                tbl.addCell(cell(it.getSku(), norm, Element.ALIGN_LEFT));
                tbl.addCell(cell(it.getSize(), norm, Element.ALIGN_RIGHT));
                tbl.addCell(cell(String.valueOf(it.getQuantity()), norm, Element.ALIGN_RIGHT));
                tbl.addCell(cell(money.format(it.getUnitPrice()), norm, Element.ALIGN_RIGHT));
                tbl.addCell(cell(money.format(it.getLineTotal()), norm, Element.ALIGN_RIGHT));
            }
            doc.add(tbl);
            doc.add(Chunk.NEWLINE);

            // totals
            PdfPTable tot = new PdfPTable(new float[]{3f, 1.4f});
            tot.setHorizontalAlignment(Element.ALIGN_RIGHT);
            tot.setWidthPercentage(45);
            totalRow(tot, "Subtotal", money.format(inv.getSubTotal()), norm);
            if (inv.getDiscountAmount() != null && inv.getDiscountAmount().signum() > 0) {
                String label = inv.getDiscountType() == Invoice.DiscountType.PERCENT
                        ? "Discount (" + inv.getDiscountValue().stripTrailingZeros().toPlainString() + "%)" : "Discount";
                totalRow(tot, label, "- " + money.format(inv.getDiscountAmount()), norm);
            }
            if (inv.getTaxPercent() != null && inv.getTaxPercent().compareTo(BigDecimal.ZERO) > 0)
                totalRow(tot, inv.getTaxLabel() + " (" + inv.getTaxPercent().stripTrailingZeros().toPlainString() + "%)",
                        money.format(inv.getTaxAmount()), norm);
            totalRow(tot, "Total (" + cur + ")", money.format(inv.getTotal()), bold);
            doc.add(tot);

            if (inv.getNotes() != null) {
                doc.add(Chunk.NEWLINE);
                doc.add(new Paragraph("Note: " + inv.getNotes(), small));
            }
            if (inv.getStatus() == Invoice.Status.CANCELLED) {
                doc.add(new Paragraph("Cancelled" + (inv.getCancelReason() != null ? ": " + inv.getCancelReason() : ""),
                        FontFactory.getFont(FontFactory.HELVETICA_BOLD, 10, Color.RED)));
            }
            doc.add(Chunk.NEWLINE);
            if (t.getInvoiceFooter() != null && !t.getInvoiceFooter().isBlank()) {
                Paragraph f = new Paragraph(t.getInvoiceFooter(), small);
                f.setAlignment(Element.ALIGN_CENTER);
                doc.add(f);
            }
            Paragraph by = new Paragraph("Served by " + inv.getCreatedByName() + "  |  This is a computer generated invoice.", small);
            by.setAlignment(Element.ALIGN_CENTER);
            doc.add(by);
            doc.close();
            return out.toByteArray();
        } catch (Exception e) {
            throw new IllegalStateException("Could not generate invoice PDF", e);
        }
    }

    private static PdfPCell noBorder() {
        PdfPCell c = new PdfPCell();
        c.setBorder(Rectangle.NO_BORDER);
        return c;
    }

    private static Paragraph rightText(String s, Font f) {
        Paragraph p = new Paragraph(s, f);
        p.setAlignment(Element.ALIGN_RIGHT);
        return p;
    }

    private static PdfPCell headerCell(String s, int align) {
        PdfPCell c = new PdfPCell(new Phrase(s, FontFactory.getFont(FontFactory.HELVETICA_BOLD, 9, Color.WHITE)));
        c.setBackgroundColor(new Color(0x33, 0x33, 0x33));
        c.setHorizontalAlignment(align);
        c.setPadding(5);
        c.setBorder(Rectangle.NO_BORDER);
        return c;
    }

    private static PdfPCell cell(String s, Font f, int align) {
        PdfPCell c = new PdfPCell(new Phrase(s, f));
        c.setHorizontalAlignment(align);
        c.setPadding(5);
        c.setBorderColor(LINE);
        c.setBorder(Rectangle.BOTTOM);
        return c;
    }

    private static void totalRow(PdfPTable t, String label, String value, Font f) {
        PdfPCell a = new PdfPCell(new Phrase(label, f));
        a.setBorder(Rectangle.NO_BORDER);
        a.setPadding(3);
        PdfPCell b = new PdfPCell(new Phrase(value, f));
        b.setBorder(Rectangle.NO_BORDER);
        b.setHorizontalAlignment(Element.ALIGN_RIGHT);
        b.setPadding(3);
        t.addCell(a);
        t.addCell(b);
    }
}
