package com.wearshop.user;

import com.wearshop.common.ApiException;
import com.wearshop.common.Ctx;
import com.wearshop.common.Role;
import com.wearshop.user.UserDtos.*;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** Staff management for the current shop. ADMIN only. */
@RestController
@RequestMapping("/api/users")
@PreAuthorize("hasRole('ADMIN')")
public class UserController {
    private final UserRepository users;
    private final PasswordEncoder encoder;

    public UserController(UserRepository users, PasswordEncoder encoder) {
        this.users = users;
        this.encoder = encoder;
    }

    @GetMapping
    public List<UserView> list() {
        return users.findByTenantIdOrderByCreatedAtAsc(Ctx.tenantId()).stream().map(UserView::of).toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public UserView create(@Valid @RequestBody CreateStaff req) {
        String email = req.email().trim().toLowerCase();
        if (users.existsByEmail(email)) throw ApiException.conflict("This email is already registered");
        User u = new User();
        u.setTenantId(Ctx.tenantId());
        u.setEmail(email);
        u.setName(req.name().trim());
        u.setPhone(req.phone());
        u.setPasswordHash(encoder.encode(req.password()));
        u.setRole(req.role());
        return UserView.of(users.save(u));
    }

    @PutMapping("/{id}")
    public UserView update(@PathVariable String id, @Valid @RequestBody UpdateStaff req) {
        User u = users.findByIdAndTenantId(id, Ctx.tenantId()).orElseThrow(() -> ApiException.notFound("User not found"));
        if (u.isOwner() && (req.role() != Role.ADMIN || !req.active()))
            throw ApiException.badRequest("The shop owner must stay an active admin");
        if (u.getId().equals(Ctx.user().userId()) && (!req.active() || req.role() != u.getRole()))
            throw ApiException.badRequest("You cannot change your own role or deactivate yourself");
        u.setName(req.name().trim());
        u.setPhone(req.phone());
        u.setRole(req.role());
        u.setActive(req.active());
        return UserView.of(users.save(u));
    }

    @PostMapping("/{id}/reset-password")
    public void resetPassword(@PathVariable String id, @Valid @RequestBody ResetPassword req) {
        User u = users.findByIdAndTenantId(id, Ctx.tenantId()).orElseThrow(() -> ApiException.notFound("User not found"));
        u.setPasswordHash(encoder.encode(req.password()));
        users.save(u);
    }
}
