package com.wearshop.product;

import org.springframework.data.domain.Pageable;
import org.springframework.data.mongodb.repository.MongoRepository;

import java.util.List;

public interface StockMovementRepository extends MongoRepository<StockMovement, String> {
    List<StockMovement> findByTenantIdAndProductIdOrderByCreatedAtDesc(String tenantId, String productId, Pageable pageable);
}
