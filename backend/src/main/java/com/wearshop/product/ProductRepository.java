package com.wearshop.product;

import org.springframework.data.mongodb.repository.MongoRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface ProductRepository extends MongoRepository<Product, String> {
    Optional<Product> findByIdAndTenantId(String id, String tenantId);
    Optional<Product> findByTenantIdAndSku(String tenantId, String sku);
    List<Product> findByTenantIdAndIdIn(String tenantId, Collection<String> ids);
    List<Product> findByTenantId(String tenantId);
    boolean existsByTenantIdAndType(String tenantId, String type);
    long countByTenantId(String tenantId);
    long countByTenantIdAndLowStockTrue(String tenantId);
}
