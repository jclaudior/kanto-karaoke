package com.kanto.dto;

import com.kanto.domain.GroupMember;
import com.kanto.domain.GroupRole;
import com.kanto.domain.GroupSettings;
import com.kanto.domain.KaraokeGroup;
import com.kanto.domain.QueueMode;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;

public final class GroupDtos {

    private GroupDtos() {}

    public record CreateGroupRequest(
            @NotBlank(message = "Informe o nome do grupo.")
            @Size(min = 2, max = 120, message = "O nome do grupo deve ter entre 2 e 120 caracteres.")
            String name
    ) {}

    public record JoinGroupRequest(
            @NotBlank(message = "Informe o código de convite.")
            @Size(min = 4, max = 16, message = "Código de convite inválido.")
            String inviteCode
    ) {}

    public record UpdateGroupRequest(
            @NotBlank(message = "Informe o nome do grupo.")
            @Size(min = 2, max = 120, message = "O nome do grupo deve ter entre 2 e 120 caracteres.")
            String name
    ) {}

    public record UpdateSettingsRequest(
            @Min(value = 0, message = "Use 0 para ilimitado ou um valor entre 1 e 50.")
            @Max(value = 50, message = "O limite máximo é 50 músicas pendentes por participante.")
            int maxPendingSongsPerUser,
            boolean allowDuplicateSongs,
            boolean allowParticipantReorder,
            @Min(value = 0, message = "O tempo de preparo deve ser entre 0 e 60 segundos.")
            @Max(value = 60, message = "O tempo de preparo deve ser entre 0 e 60 segundos.")
            Integer songTransitionSeconds,
            QueueMode activeMode,
            Boolean autoPlayPlaylistWhenKaraokeEmpty
    ) {}

    public record SwitchModeRequest(
            @NotNull(message = "Informe o modo desejado (KARAOKE ou PLAYLIST).")
            QueueMode mode
    ) {}

    public record UpdateMemberRoleRequest(
            @NotNull(message = "Informe o papel do participante.")
            GroupRole role
    ) {}

    public record GroupSettingsResponse(
            int maxPendingSongsPerUser,
            boolean allowDuplicateSongs,
            boolean allowParticipantReorder,
            int songTransitionSeconds,
            QueueMode activeMode,
            boolean autoPlayPlaylistWhenKaraokeEmpty
    ) {
        public static GroupSettingsResponse from(GroupSettings settings) {
            return new GroupSettingsResponse(
                    settings.getMaxPendingSongsPerUser(),
                    settings.isAllowDuplicateSongs(),
                    settings.isAllowParticipantReorder(),
                    settings.getSongTransitionSeconds(),
                    settings.getActiveMode(),
                    settings.isAutoPlayPlaylistWhenKaraokeEmpty()
            );
        }
    }

    public record GroupMemberResponse(
            Long userId,
            String username,
            String displayName,
            GroupRole role,
            Instant joinedAt,
            Instant lastAccessedAt
    ) {
        public static GroupMemberResponse from(GroupMember member) {
            return new GroupMemberResponse(
                    member.getUser().getId(),
                    member.getUser().getUsername(),
                    member.getUser().getDisplayName(),
                    member.getRole(),
                    member.getJoinedAt(),
                    member.getLastAccessedAt()
            );
        }
    }

    public record GroupSummaryResponse(
            Long id,
            String name,
            String slug,
            String inviteCode,
            GroupRole myRole,
            long memberCount,
            long pendingSongsCount,
            String currentSongTitle,
            Instant lastAccessedAt,
            Instant createdAt
    ) {}

    public record GroupDetailResponse(
            Long id,
            String name,
            String slug,
            String inviteCode,
            Long adminUserId,
            String adminDisplayName,
            GroupRole myRole,
            long queueVersion,
            long memberCount,
            long pendingSongsCount,
            GroupSettingsResponse settings,
            String shareUrl,
            Instant createdAt
    ) {
        public static GroupDetailResponse of(
                KaraokeGroup group,
                GroupRole myRole,
                long memberCount,
                long pendingSongsCount,
                GroupSettings settings,
                String shareUrl
        ) {
            return new GroupDetailResponse(
                    group.getId(),
                    group.getName(),
                    group.getSlug(),
                    group.getInviteCode(),
                    group.getAdminUser().getId(),
                    group.getAdminUser().getDisplayName(),
                    myRole,
                    group.getQueueVersion(),
                    memberCount,
                    pendingSongsCount,
                    GroupSettingsResponse.from(settings),
                    shareUrl,
                    group.getCreatedAt()
            );
        }
    }
}
