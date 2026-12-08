package com.wearshop.auth;

import com.wearshop.auth.AuthDtos.*;
import com.wearshop.common.ApiException;
import com.wearshop.common.CacheService;
import com.wearshop.common.Ctx;
import com.wearshop.common.Role;
import com.wearshop.config.AppProperties;
import com.wearshop.config.JwtService;
import com.wearshop.tenant.ShopDtos.ShopView;
import com.wearshop.tenant.Tenant;
import com.wearshop.tenant.TenantRepository;
import com.wearshop.user.User;
import com.wearshop.user.UserDtos.UserView;
import com.wearshop.user.UserRepository;
import io.jsonwebtoken.Claims;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Date;

@Service
public class AuthService {
    private static final String BAD = "Invalid email or password";

    private final UserRepository users;
    private final TenantRepository tenants;
    private final PasswordEncoder encoder;
    private final JwtService jwt;
    private final StringRedisTemplate redis;
    private final CacheService cache;
    private final AppProperties props;
    private final SecureRandom random = new SecureRandom();

    public AuthService(UserRepository users, TenantRepository tenants, PasswordEncoder encoder, JwtService jwt,
                       StringRedisTemplate redis, CacheService cache, AppProperties props) {
        this.users = users;
        this.tenants = tenants;
        this.encoder = encoder;
        this.jwt = jwt;
        this.redis = redis;
        this.cache = cache;
        this.props = props;
    }

    public AuthResponse register(RegisterRequest r) {
        String email = r.email().trim().toLowerCase();
        if (users.existsByEmail(email)) throw ApiException.conflict("This email is already registered");

        Tenant t = new Tenant();
        t.setShopName(r.shopName().trim());
        t.setEmail(email);
        t.setPhone(r.shopPhone().trim());
        t.setAddressLine(r.addressLine().trim());
        t.setCity(r.city().trim());
        t.setState(r.state().trim());
        t.setPincode(r.pincode().trim());
        t.setTaxId(r.taxId() == null || r.taxId().isBlank() ? null : r.taxId().trim());
        t = tenants.save(t);

        User u = new User();
        u.setTenantId(t.getId());
        u.setEmail(email);
        u.setName(r.ownerName().trim());
        u.setPhone(r.ownerPhone());
        u.setPasswordHash(encoder.encode(r.password()));
        u.setRole(Role.ADMIN);
        u.setOwner(true);
        try {
            u = users.save(u);
        } catch (org.springframework.dao.DuplicateKeyException e) {
            tenants.deleteById(t.getId());
            throw ApiException.conflict("This email is already registered");
        }
        return issue(u, t);
    }

    public AuthResponse login(LoginRequest r) {
        String email = r.email().trim().toLowerCase();
        String failKey = "login:fail:" + email;
        if (failures(failKey) >= props.limits().maxLoginAttempts())
            throw new ApiException(org.springframework.http.HttpStatus.TOO_MANY_REQUESTS,
                    "Too many failed attempts. Try again in " + props.limits().lockMinutes() + " minutes.");

        User u = users.findByEmail(email).orElse(null);
        if (u == null || !encoder.matches(r.password(), u.getPasswordHash())) {
            recordFailure(failKey);
            throw new BadCredentialsException(BAD);
        }
        if (!u.isActive()) throw ApiException.forbidden("This account has been deactivated");
        Tenant t = tenants.findById(u.getTenantId()).orElseThrow(() -> new BadCredentialsException(BAD));
        if (!t.isActive()) throw ApiException.forbidden("This shop is not active");
        try { redis.delete(failKey); } catch (Exception ignored) {}
        u.setLastLoginAt(Instant.now());
        users.save(u);
        return issue(u, t);
    }

    public AuthResponse refresh(String refreshToken) {
        String key = "rt:" + refreshToken;
        String userId = redis.opsForValue().get(key);
        if (userId == null) throw new BadCredentialsException("Session expired, please sign in again");
        redis.delete(key); // rotate
        User u = users.findById(userId).filter(User::isActive)
                .orElseThrow(() -> new BadCredentialsException("Session expired, please sign in again"));
        Tenant t = tenants.findById(u.getTenantId()).filter(Tenant::isActive)
                .orElseThrow(() -> new BadCredentialsException("Session expired, please sign in again"));
        return issue(u, t);
    }

    public void logout(String accessToken, String refreshToken) {
        if (refreshToken != null && !refreshToken.isBlank()) {
            try { redis.delete("rt:" + refreshToken); } catch (Exception ignored) {}
        }
        if (accessToken != null) {
            try {
                Claims c = jwt.parse(accessToken);
                long ttl = c.getExpiration().getTime() - new Date().getTime();
                if (ttl > 0) cache.put("bl:" + c.getId(), Boolean.TRUE, Duration.ofMillis(ttl));
            } catch (Exception ignored) {}
        }
    }

    public MeResponse me() {
        User u = users.findById(Ctx.user().userId()).orElseThrow(() -> ApiException.notFound("User not found"));
        Tenant t = tenants.findById(u.getTenantId()).orElseThrow(() -> ApiException.notFound("Shop not found"));
        return new MeResponse(UserView.of(u), ShopView.of(t));
    }

    public void changePassword(ChangePasswordRequest r) {
        User u = users.findById(Ctx.user().userId()).orElseThrow(() -> ApiException.notFound("User not found"));
        if (!encoder.matches(r.currentPassword(), u.getPasswordHash()))
            throw ApiException.badRequest("Current password is incorrect");
        u.setPasswordHash(encoder.encode(r.newPassword()));
        users.save(u);
    }

    private AuthResponse issue(User u, Tenant t) {
        byte[] b = new byte[32];
        random.nextBytes(b);
        String refresh = Base64.getUrlEncoder().withoutPadding().encodeToString(b);
        redis.opsForValue().set("rt:" + refresh, u.getId(), Duration.ofDays(props.jwt().refreshTtlDays()));
        return new AuthResponse(jwt.createAccessToken(u.getId()), refresh, jwt.accessTtlSeconds(), UserView.of(u), ShopView.of(t));
    }

    private int failures(String key) {
        try {
            String v = redis.opsForValue().get(key);
            return v == null ? 0 : Integer.parseInt(v);
        } catch (Exception e) { return 0; }
    }

    private void recordFailure(String key) {
        try {
            Long n = redis.opsForValue().increment(key);
            if (n != null && n == 1) redis.expire(key, Duration.ofMinutes(props.limits().lockMinutes()));
        } catch (Exception ignored) {}
    }
}
