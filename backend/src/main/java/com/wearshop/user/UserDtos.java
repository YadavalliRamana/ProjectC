package com.wearshop.user;

import com.wearshop.common.Role;
import jakarta.validation.constraints.*;

import java.time.Instant;

public final class UserDtos {
    private UserDtos() {}

    public record UserView(String id, String name, String email, String phone, Role role,
                           boolean owner, boolean active, Instant lastLoginAt, Instant createdAt) {
        public static UserView of(User u) {
            return new UserView(u.getId(), u.getName(), u.getEmail(), u.getPhone(), u.getRole(),
                    u.isOwner(), u.isActive(), u.getLastLoginAt(), u.getCreatedAt());
        }
    }

    public record CreateStaff(
            @NotBlank @Size(max = 80) String name,
            @NotBlank @Email String email,
            @Size(max = 20) String phone,
            @NotBlank @Size(min = 8, max = 72) String password,
            @NotNull Role role) {}

    public record UpdateStaff(
            @NotBlank @Size(max = 80) String name,
            @Size(max = 20) String phone,
            @NotNull Role role,
            boolean active) {}

    public record ResetPassword(@NotBlank @Size(min = 8, max = 72) String password) {}
}
