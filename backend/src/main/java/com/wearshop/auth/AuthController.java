package com.wearshop.auth;

import com.wearshop.auth.AuthDtos.*;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final AuthService auth;

    public AuthController(AuthService auth) { this.auth = auth; }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    public AuthResponse register(@Valid @RequestBody RegisterRequest r) { return auth.register(r); }

    @PostMapping("/login")
    public AuthResponse login(@Valid @RequestBody LoginRequest r) { return auth.login(r); }

    @PostMapping("/refresh")
    public AuthResponse refresh(@Valid @RequestBody RefreshRequest r) { return auth.refresh(r.refreshToken()); }

    @PostMapping("/logout")
    public void logout(@RequestHeader(value = "Authorization", required = false) String header,
                       @RequestBody(required = false) LogoutRequest r) {
        String token = header != null && header.startsWith("Bearer ") ? header.substring(7) : null;
        auth.logout(token, r == null ? null : r.refreshToken());
    }

    @GetMapping("/me")
    public MeResponse me() { return auth.me(); }

    @PostMapping("/change-password")
    public void changePassword(@Valid @RequestBody ChangePasswordRequest r) { auth.changePassword(r); }
}
