package com.wearshop.common;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.redis.core.Cursor;
import org.springframework.data.redis.core.RedisCallback;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.ScanOptions;
import org.springframework.stereotype.Service;

import java.time.Duration;

/** Best-effort Redis cache: any Redis failure degrades to "cache miss", never an error. */
@Service
public class CacheService {
    private static final Logger log = LoggerFactory.getLogger(CacheService.class);
    private final RedisTemplate<String, Object> redis;

    public CacheService(RedisTemplate<String, Object> redis) { this.redis = redis; }

    @SuppressWarnings("unchecked")
    public <T> T get(String key) {
        try { return (T) redis.opsForValue().get(key); }
        catch (Exception e) { log.warn("cache get failed: {}", e.getMessage()); return null; }
    }

    public void put(String key, Object value, Duration ttl) {
        try { redis.opsForValue().set(key, value, ttl); }
        catch (Exception e) { log.warn("cache put failed: {}", e.getMessage()); }
    }

    public void evict(String key) {
        try { redis.delete(key); } catch (Exception e) { log.warn("cache evict failed: {}", e.getMessage()); }
    }

    public void evictPrefix(String prefix) {
        try {
            redis.execute((RedisCallback<Void>) conn -> {
                try (Cursor<byte[]> c = conn.keyCommands().scan(ScanOptions.scanOptions().match(prefix + "*").count(200).build())) {
                    while (c.hasNext()) conn.keyCommands().del(c.next());
                }
                return null;
            });
        } catch (Exception e) { log.warn("cache evictPrefix failed: {}", e.getMessage()); }
    }
}
