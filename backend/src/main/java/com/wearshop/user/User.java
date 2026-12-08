package com.wearshop.user;

import com.wearshop.common.Role;
import lombok.Getter;
import lombok.Setter;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

import java.time.Instant;

@Document("users")
@Getter @Setter
public class User {
    @Id private String id;
    @Indexed private String tenantId;
    @Indexed(unique = true) private String email;   // lower-case, globally unique (used as login)
    private String name;
    private String phone;
    private String passwordHash;
    private Role role;
    private boolean owner;       // the account that registered the shop; cannot be deactivated
    private boolean active = true;
    private Instant lastLoginAt;
    @CreatedDate private Instant createdAt;
}
