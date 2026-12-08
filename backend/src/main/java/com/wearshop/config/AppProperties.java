package com.wearshop.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.List;

@ConfigurationProperties(prefix = "app")
public record AppProperties(Jwt jwt, Cors cors, Limits limits) {
    public record Jwt(String secret, long accessTtlMinutes, long refreshTtlDays) {}
    public record Cors(List<String> allowedOrigins) {}
    public record Limits(int maxLoginAttempts, int lockMinutes, int bulkMaxRows) {}
}
