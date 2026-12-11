package com.kanto;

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

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class GameRoomIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void garticLifecycle_UpdatesSharedRoom_RecordsAudit_AndNeverAffectsMusicQueue() throws Exception {
        MockHttpSession adminSession = register("Admin Games", "admin_games_1", "senha123");
        MockHttpSession memberSession = register("Convidado Games", "member_games_1", "senha123");

        JsonNode group = createGroup(adminSession, "Churrasco & Gartic");
        long groupId = group.get("id").asLong();
        String inviteCode = group.get("inviteCode").asText();
        joinGroup(memberSession, inviteCode);

        // Start a song in Playlist mode first
        mockMvc.perform(post("/api/groups/{id}/queue/items?mode=PLAYLIST", groupId)
                        .session(adminSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "videoId", "vid_churrasco_1",
                                "title", "Evidências - Ao Vivo",
                                "thumbnailUrl", "https://i.ytimg.com/vi/vid_churrasco_1/mqdefault.jpg",
                                "channelTitle", "Sertanejo Oficial",
                                "durationSeconds", 260
                        ))))
                .andExpect(status().isCreated());

        mockMvc.perform(post("/api/groups/{id}/queue/start?mode=PLAYLIST", groupId)
                        .session(adminSession))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentSong.videoId").value("vid_churrasco_1"));

        // Non-admin cannot configure Gartic room
        mockMvc.perform(put("/api/groups/{id}/games/GARTIC", groupId)
                        .session(memberSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "roomName", "Sala do Convidado",
                                "roomUrl", "https://gartic.io/abc12345"
                        ))))
                .andExpect(status().isForbidden());

        // Invalid phishing URL is rejected even for admin
        mockMvc.perform(put("/api/groups/{id}/games/GARTIC", groupId)
                        .session(adminSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "roomName", "Fake",
                                "roomUrl", "https://phishing.example.com/gartic"
                        ))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_GAME_URL"));

        // Cenário 2: Admin configures Gartic room
        mockMvc.perform(put("/api/groups/{id}/games/GARTIC", groupId)
                        .session(adminSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "roomName", "Churrasco dos Amigos",
                                "roomUrl", "https://gartic.io/0123abcd"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.roomName").value("Churrasco dos Amigos"))
                .andExpect(jsonPath("$.roomUrl").value("https://gartic.io/0123abcd"))
                .andExpect(jsonPath("$.roomCode").value("0123abcd"))
                .andExpect(jsonPath("$.active").value(true));

        // Participant sees configured room
        mockMvc.perform(get("/api/groups/{id}/games", groupId).session(memberSession))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].roomUrl").value("https://gartic.io/0123abcd"))
                .andExpect(jsonPath("$[0].active").value(true));

        // Cenário 3: Admin updates Gartic link -> old link replaced
        mockMvc.perform(put("/api/groups/{id}/games/GARTIC", groupId)
                        .session(adminSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "roomName", "Rodada 2 - Gartic",
                                "roomUrl", "https://gartic.io/9999zzzz",
                                "roomCode", "9999zzzz"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.roomUrl").value("https://gartic.io/9999zzzz"));

        MvcResult updatedListRes = mockMvc.perform(get("/api/groups/{id}/games", groupId).session(memberSession))
                .andExpect(status().isOk())
                .andReturn();
        String updatedListBody = updatedListRes.getResponse().getContentAsString();
        assertThat(updatedListBody).contains("https://gartic.io/9999zzzz");
        assertThat(updatedListBody).doesNotContain("https://gartic.io/0123abcd");

        // Close room
        mockMvc.perform(post("/api/groups/{id}/games/GARTIC/close", groupId).session(adminSession))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false));

        // Remove room
        mockMvc.perform(delete("/api/groups/{id}/games/GARTIC", groupId).session(adminSession))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/groups/{id}/games", groupId).session(memberSession))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));

        // Music queue & currentSong remain completely untouched!
        mockMvc.perform(get("/api/groups/{id}/queue?mode=PLAYLIST", groupId).session(memberSession))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentSong.videoId").value("vid_churrasco_1"))
                .andExpect(jsonPath("$.currentSong.status").value("PLAYING"));

        // Audit log contains all 4 game room actions
        MvcResult auditRes = mockMvc.perform(get("/api/groups/{id}/audit", groupId).session(adminSession))
                .andExpect(status().isOk())
                .andReturn();
        String auditBody = auditRes.getResponse().getContentAsString();
        assertThat(auditBody).contains("GAME_ROOM_CONFIGURED");
        assertThat(auditBody).contains("GAME_ROOM_UPDATED");
        assertThat(auditBody).contains("GAME_ROOM_CLOSED");
        assertThat(auditBody).contains("GAME_ROOM_REMOVED");
    }

    @Test
    void groupIsolation_MembersCannotAccessOtherGroupGameRooms() throws Exception {
        MockHttpSession adminA = register("Admin A", "admin_iso_a", "senha123");
        MockHttpSession adminB = register("Admin B", "admin_iso_b", "senha123");

        long groupAId = createGroup(adminA, "Grupo A").get("id").asLong();
        long groupBId = createGroup(adminB, "Grupo B").get("id").asLong();

        mockMvc.perform(put("/api/groups/{id}/games/GARTIC", groupAId)
                        .session(adminA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "roomName", "Sala A",
                                "roomUrl", "https://gartic.io/aaaa1111"
                        ))))
                .andExpect(status().isOk());

        mockMvc.perform(put("/api/groups/{id}/games/GARTIC", groupBId)
                        .session(adminB)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "roomName", "Sala B",
                                "roomUrl", "https://gartic.io/bbbb2222"
                        ))))
                .andExpect(status().isOk());

        // Admin A sees only Sala A
        mockMvc.perform(get("/api/groups/{id}/games", groupAId).session(adminA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].roomUrl").value("https://gartic.io/aaaa1111"));

        // Admin A cannot access or modify Grupo B's games
        mockMvc.perform(get("/api/groups/{id}/games", groupBId).session(adminA))
                .andExpect(status().isForbidden());

        mockMvc.perform(put("/api/groups/{id}/games/GARTIC", groupBId)
                        .session(adminA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "roomName", "Invasao",
                                "roomUrl", "https://gartic.io/cccc3333"
                        ))))
                .andExpect(status().isForbidden());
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
        MvcResult result = mockMvc.perform(post("/api/groups")
                        .session(session)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("name", name))))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString());
    }

    private void joinGroup(MockHttpSession session, String inviteCode) throws Exception {
        mockMvc.perform(post("/api/groups/join")
                        .session(session)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("inviteCode", inviteCode))))
                .andExpect(status().isOk());
    }
}
