package com.revcheck.authentication;

import com.revcheck.authentication.entity.AuthEvent;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface AuthEventRepository extends JpaRepository<AuthEvent, UUID> {
}
