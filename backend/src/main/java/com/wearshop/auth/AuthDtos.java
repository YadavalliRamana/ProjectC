package com.wearshop.auth;

import com.wearshop.tenant.ShopDtos.ShopView;
import com.wearshop.user.UserDtos.UserView;
import jakarta.validation.constraints.*;

public final class AuthDtos {
    private AuthDtos() {}

    public record RegisterRequest(
            @NotBlank @Size(max = 120) String shopName,
            @NotBlank @Size(max = 200) String addressLine,
            @NotBlank @Size(max = 80) String city,
            @NotBlank @Size(max = 80) String state,
            @NotBlank @Size(max = 12) String pincode,
            @NotBlank @Size(max = 20) String shopPhone,
            @Size(max = 30) String taxId,
            @NotBlank @Size(max = 80) String ownerName,
            @NotBlank @Email String email,
            @Size(max = 20) String ownerPhone,
            @NotBlank @Size(min = 8, max = 72) String password) {}

    public record LoginRequest(@NotBlank @Email String email, @NotBlank String password) {}

    public record RefreshRequest(@NotBlank String refreshToken) {}

    public record LogoutRequest(String refreshToken) {}

    public record ChangePasswordRequest(@NotBlank String currentPassword, @NotBlank @Size(min = 8, max = 72) String newPassword) {}

    public record AuthResponse(String accessToken, String refreshToken, long expiresInSeconds, UserView user, ShopView shop) {}

    public record MeResponse(UserView user, ShopView shop) {}
}
