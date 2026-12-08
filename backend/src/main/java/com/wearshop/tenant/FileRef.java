package com.wearshop.tenant;

import java.time.Instant;

public record FileRef(String fileId, String name, String contentType, long size, Instant uploadedAt) {}
