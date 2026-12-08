package com.kanto;

import com.kanto.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class SecurityAndConcurrencyIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Test
    void authentication_HashesPasswordAndProtectsPrivateEndpoints() throws Exception {
        // Private endpoint without auth returns 401
        mockMvc.perform(get("/api/groups"))
                .andExpect(status().isUnauthorized());

        // Register hashes password (not plain text)
        MockHttpSession session = register("Mariana", "mariana_sec", "segredo123");
        var savedUser = userRepository.findByUsernameIgnoreCase("mariana_sec").orElseThrow();
        assertThat(savedUser.getPasswordHash()).isNotEqualTo("segredo123");
        assertThat(savedUser.getPasswordHash()).startsWith("$2a$");

        // /api/auth/me recovers session
        mockMvc.perform(get("/api/auth/me").session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.displayName").value("Mariana"));

        // Logout invalidates session
        mockMvc.perform(post("/api/auth/logout").session(session))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/auth/me").session(session))
                .andExpect(status().isUnauthorized());

        // Login works with valid credentials and fails with invalid
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "username", "mariana_sec",
                                "password", "errada"
                        ))))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "username", "mariana_sec",
                                "password", "segredo123"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("mariana_sec"));
    }

    @Test
    void concurrencyLimitsDuplicatesPermissionsAndGroupIsolation() throws Exception {
        MockHttpSession adminSession = register("Carlos Admin", "carlos_adm", "senha123");
        MockHttpSession memberSession = register("Lúcia", "lucia_part", "senha123");
        MockHttpSession outsiderSession = register("Intruso", "intruso_ext", "senha123");

        // Admin creates group
        JsonNode group = createGroup(adminSession, "Noite Rock");
        long groupId = group.get("id").asLong();
        String inviteCode = group.get("inviteCode").asString();

        // Member joins
        mockMvc.perform(post("/api/groups/join")
                        .session(memberSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("inviteCode", inviteCode))))
                .andExpect(status().isOk());

        // Outsider cannot access group queue, members or audit
        mockMvc.perform(get("/api/groups/{id}/queue", groupId).session(outsiderSession))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/groups/{id}/audit", groupId).session(outsiderSession))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/groups/{id}/members", groupId).session(outsiderSession))
                .andExpect(status().isForbidden());

        // Member cannot call admin endpoints (settings, skip, clear)
        mockMvc.perform(put("/api/groups/{id}/settings", groupId)
                        .session(memberSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "maxPendingSongsPerUser", 10,
                                "allowDuplicateSongs", true,
                                "allowParticipantReorder", true
                        ))))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/groups/{id}/queue/skip", groupId).session(memberSession))
                .andExpect(status().isForbidden());
        mockMvc.perform(delete("/api/groups/{id}/queue/clear", groupId).session(memberSession))
                .andExpect(status().isForbidden());

        // Default is unlimited (0); admin can optionally set a limit of 2
        mockMvc.perform(put("/api/groups/{id}/settings", groupId)
                        .session(adminSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "maxPendingSongsPerUser", 2,
                                "allowDuplicateSongs", false,
                                "allowParticipantReorder", true
                        ))))
                .andExpect(status().isOk());

        // Limit of 2 pending songs per participant enforced when configured
        JsonNode q1 = addSong(memberSession, groupId, "vid_song_01", "Música 1");
        long luciaSong1Id = q1.get("upcomingSongs").get(0).get("id").asLong();

        // Duplicate blocked by default
        mockMvc.perform(post("/api/groups/{id}/queue/items", groupId)
                        .session(adminSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "videoId", "vid_song_01",
                                "title", "Música 1",
                                "thumbnailUrl", "https://i.ytimg.com/vi/vid_song_01/mqdefault.jpg",
                                "channelTitle", "Canal"
                        ))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("DUPLICATE_SONG"));

        // Second pending song for Lúcia succeeds
        JsonNode q2 = addSong(memberSession, groupId, "vid_song_02", "Música 2");
        long luciaSong2Id = q2.get("upcomingSongs").get(1).get("id").asLong();

        // Third pending song for Lúcia blocked by default limit (2)
        mockMvc.perform(post("/api/groups/{id}/queue/items", groupId)
                        .session(memberSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "videoId", "vid_song_03",
                                "title", "Música 3",
                                "thumbnailUrl", "https://i.ytimg.com/vi/vid_song_03/mqdefault.jpg",
                                "channelTitle", "Canal"
                        ))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("PENDING_LIMIT_REACHED"));

        // Admin adds a song; member cannot remove admin's song
        JsonNode q3 = addSong(adminSession, groupId, "vid_song_04", "Música do Admin");
        long adminSongId = q3.get("upcomingSongs").get(2).get("id").asLong();
        long staleVersion = q3.get("queueVersion").asLong();

        mockMvc.perform(delete("/api/groups/{id}/queue/items/{itemId}", groupId, adminSongId).session(memberSession))
                .andExpect(status().isForbidden());

        // Concurrency test: Admin reorders with staleVersion -> succeeds and bumps version
        mockMvc.perform(put("/api/groups/{id}/queue/reorder", groupId)
                        .session(adminSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "expectedVersion", staleVersion,
                                "orderedItemIds", List.of(adminSongId, luciaSong1Id, luciaSong2Id)
                        ))))
                .andExpect(status().isOk());

        // Member tries to reorder with staleVersion -> 409 QUEUE_VERSION_CONFLICT
        mockMvc.perform(put("/api/groups/{id}/queue/reorder", groupId)
                        .session(memberSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "expectedVersion", staleVersion,
                                "orderedItemIds", List.of(luciaSong2Id, luciaSong1Id, adminSongId)
                        ))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("QUEUE_VERSION_CONFLICT"))
                .andExpect(jsonPath("$.metadata.currentVersion").value(staleVersion + 1));

        // Member CAN remove her own pending song
        mockMvc.perform(delete("/api/groups/{id}/queue/items/{itemId}", groupId, luciaSong1Id).session(memberSession))
                .andExpect(status().isOk());

        // Member cannot call play-now (admin only)
        mockMvc.perform(post("/api/groups/{id}/queue/items/{itemId}/play-now", groupId, luciaSong2Id).session(memberSession))
                .andExpect(status().isForbidden());

        // Admin CAN call play-now to immediately start a specific song from the queue
        mockMvc.perform(post("/api/groups/{id}/queue/items/{itemId}/play-now", groupId, luciaSong2Id).session(adminSession))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentSong.id").value(luciaSong2Id))
                .andExpect(jsonPath("$.currentSong.status").value("PLAYING"));
    }

    private MockHttpSession register(String displayName, String username, String password) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "displayName", displayName,
                                "username", username,
                                "password", password
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        return (MockHttpSession) result.getRequest().getSession(false);
    }

    private JsonNode createGroup(MockHttpSession session, String name) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/groups")
                        .session(session)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("name", name))))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString());
    }

    private JsonNode addSong(MockHttpSession session, long groupId, String videoId, String title) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/groups/{groupId}/queue/items", groupId)
                        .session(session)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "videoId", videoId,
                                "title", title,
                                "thumbnailUrl", "https://i.ytimg.com/vi/" + videoId + "/mqdefault.jpg",
                                "channelTitle", "Canal Karaokê"
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString());
    }
}
