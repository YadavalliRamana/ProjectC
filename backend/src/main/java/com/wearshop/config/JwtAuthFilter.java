package com.wearshop.config;

import com.wearshop.common.AuthUser;
import com.wearshop.common.CacheService;
import com.wearshop.tenant.TenantRepository;
import com.wearshop.user.User;
import com.wearshop.user.UserRepository;
import io.jsonwebtoken.Claims;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;

/**
 * Validates the bearer token, then loads the user from the DB so that role changes and
 * deactivation take effect immediately. Tenant id/role come from the DB, never from the token.
 */
@Component
public class JwtAuthFilter extends OncePerRequestFilter {
    private final JwtService jwt;
    private final UserRepository users;
    private final TenantRepository tenants;
    private final CacheService cache;

    public JwtAuthFilter(JwtService jwt, UserRepository users, TenantRepository tenants, CacheService cache) {
        this.jwt = jwt;
        this.users = users;
        this.tenants = tenants;
        this.cache = cache;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws ServletException, IOException {
        String h = req.getHeader("Authorization");
        if (h != null && h.startsWith("Bearer ")) {
            try {
                Claims c = jwt.parse(h.substring(7));
                if (cache.get("bl:" + c.getId()) == null) {
                    User u = users.findById(c.getSubject()).orElse(null);
                    if (u != null && u.isActive() && tenants.findById(u.getTenantId()).map(t -> t.isActive()).orElse(false)) {
                        AuthUser principal = new AuthUser(u.getId(), u.getTenantId(), u.getRole(), u.getName(), u.getEmail());
                        var auth = new UsernamePasswordAuthenticationToken(principal, null,
                                List.of(new SimpleGrantedAuthority("ROLE_" + u.getRole().name())));
                        SecurityContextHolder.getContext().setAuthentication(auth);
                    }
                }
            } catch (Exception ignored) {
                // invalid/expired token -> stays unauthenticated -> 401 from entry point
            }
        }
        chain.doFilter(req, res);
    }
}
