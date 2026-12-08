package com.kanto.dto;

import com.kanto.domain.User;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.Instant;

public final class AuthDtos {

    private AuthDtos() {}

    public record RegisterRequest(
            @NotBlank(message = "Informe o nome de exibição.")
            @Size(min = 2, max = 100, message = "O nome de exibição deve ter entre 2 e 100 caracteres.")
            String displayName,

            @NotBlank(message = "Informe o identificador de usuário.")
            @Size(min = 3, max = 60, message = "O identificador deve ter entre 3 e 60 caracteres.")
            @Pattern(regexp = "^[a-zA-Z0-9._-]+$", message = "Use apenas letras, números, ponto, traço ou sublinhado no identificador.")
            String username,

            @NotBlank(message = "Informe uma senha.")
            @Size(min = 6, max = 100, message = "A senha deve ter pelo menos 6 caracteres.")
            String password
    ) {}

    public record LoginRequest(
            @NotBlank(message = "Informe o identificador de usuário.")
            String username,

            @NotBlank(message = "Informe a senha.")
            String password
    ) {}

    public record UpdateProfileRequest(
            @NotBlank(message = "Informe o nome de exibição.")
            @Size(min = 2, max = 100, message = "O nome de exibição deve ter entre 2 e 100 caracteres.")
            String displayName
    ) {}

    public record UserResponse(
            Long id,
            String username,
            String displayName,
            Instant createdAt
    ) {
        public static UserResponse from(User user) {
            return new UserResponse(user.getId(), user.getUsername(), user.getDisplayName(), user.getCreatedAt());
        }
    }
}
