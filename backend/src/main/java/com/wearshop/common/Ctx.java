package com.wearshop.common;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

/** Access to the authenticated user. Tenant id always comes from here, never from request input. */
public final class Ctx {
    private Ctx() {}

    public static AuthUser user() {
        Authentication a = SecurityContextHolder.getContext().getAuthentication();
        if (a == null || !(a.getPrincipal() instanceof AuthUser u)) {
            throw new ApiException(org.springframework.http.HttpStatus.UNAUTHORIZED, "Not authenticated");
        }
        return u;
    }

    public static String tenantId() { return user().tenantId(); }
}
