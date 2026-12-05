package com.civictrack.dto;

import jakarta.validation.constraints.*;

public class AccountDtos {
    /** currentPassword is required only when the account already has a password. */
    public record PasswordChange(String currentPassword, @NotBlank @Size(min = 6) String newPassword) {
    }

    public record AccountInfo(String email, String provider, boolean hasPassword) {
    }
}