package com.wearshop.billing;

import org.springframework.data.mongodb.repository.MongoRepository;

import java.util.Optional;

public interface InvoiceRepository extends MongoRepository<Invoice, String> {
    Optional<Invoice> findByIdAndTenantId(String id, String tenantId);
}
