package com.wearshop.tenant;

import com.mongodb.client.gridfs.model.GridFSFile;
import com.wearshop.common.ApiException;
import org.bson.Document;
import org.bson.types.ObjectId;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.gridfs.GridFsResource;
import org.springframework.data.mongodb.gridfs.GridFsTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.time.Instant;
import java.util.Set;

/** Stores shop files (logo, proof) as bytes inside MongoDB via GridFS. */
@Service
public class FileStorageService {
    public record Loaded(byte[] bytes, String contentType, String name) {}

    private final GridFsTemplate gridFs;

    public FileStorageService(GridFsTemplate gridFs) { this.gridFs = gridFs; }

    /** Validates by file content (magic bytes), not by the client-declared type or extension. */
    public FileRef store(String tenantId, String kind, MultipartFile file, Set<String> allowedTypes, long maxBytes) {
        if (file == null || file.isEmpty()) throw ApiException.badRequest("Please choose a file");
        if (file.getSize() > maxBytes) throw ApiException.badRequest("File is too large (max " + (maxBytes / 1024 / 1024) + " MB)");
        byte[] bytes;
        try { bytes = file.getBytes(); } catch (IOException e) { throw ApiException.badRequest("Could not read the file"); }
        String type = sniff(bytes);
        if (type == null || !allowedTypes.contains(type))
            throw ApiException.badRequest("Unsupported file type. Allowed: " + String.join(", ", allowedTypes));
        String name = safeName(file.getOriginalFilename());
        ObjectId id = gridFs.store(new ByteArrayInputStream(bytes), name, type,
                new Document("tenantId", tenantId).append("kind", kind));
        return new FileRef(id.toHexString(), name, type, bytes.length, Instant.now());
    }

    public Loaded load(String tenantId, FileRef ref) {
        if (ref == null) throw ApiException.notFound("File not found");
        GridFSFile f = gridFs.findOne(Query.query(Criteria.where("_id").is(new ObjectId(ref.fileId()))
                .and("metadata.tenantId").is(tenantId)));
        if (f == null) throw ApiException.notFound("File not found");
        try (InputStream in = gridFs.getResource(f).getInputStream()) {
            return new Loaded(in.readAllBytes(), ref.contentType(), ref.name());
        } catch (IOException e) {
            throw new IllegalStateException("Could not read file", e);
        }
    }

    public void delete(String tenantId, FileRef ref) {
        if (ref == null) return;
        gridFs.delete(Query.query(Criteria.where("_id").is(new ObjectId(ref.fileId()))
                .and("metadata.tenantId").is(tenantId)));
    }

    private static String safeName(String n) {
        if (n == null || n.isBlank()) return "file";
        String s = n.replaceAll("[^A-Za-z0-9._ -]", "_");
        return s.length() > 80 ? s.substring(s.length() - 80) : s;
    }

    static String sniff(byte[] b) {
        if (b.length >= 8 && (b[0] & 0xFF) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G') return "image/png";
        if (b.length >= 3 && (b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8 && (b[2] & 0xFF) == 0xFF) return "image/jpeg";
        if (b.length >= 12 && b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F'
                && b[8] == 'W' && b[9] == 'E' && b[10] == 'B' && b[11] == 'P') return "image/webp";
        if (b.length >= 5 && b[0] == '%' && b[1] == 'P' && b[2] == 'D' && b[3] == 'F') return "application/pdf";
        return null;
    }
}
