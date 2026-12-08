package com.wearshop.common;

public record AuthUser(String userId, String tenantId, Role role, String name, String email) {}
