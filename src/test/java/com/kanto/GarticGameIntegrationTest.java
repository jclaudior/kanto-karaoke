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

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class GarticGameIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void nativeGarticMatch_DrawAndGuessFlow_ScoresPoints_AndNeverAffectsMusic() throws Exception {
        MockHttpSession p1 = register("Jogador 1", "gartic_p1", "senha123");
        MockHttpSession p2 = register("Jogador 2", "gartic_p2", "senha123");
        MockHttpSession outsider = register("Fora do Grupo", "gartic_out", "senha123");

        JsonNode group = createGroup(p1, "Churrasco Gartic Live");
        long groupId = group.get("id").asLong();
        joinGroup(p2, group.get("inviteCode").asText());

        // Start a song in Playlist to prove it stays playing untouched
        mockMvc.perform(post("/api/groups/{id}/queue/items?mode=PLAYLIST", groupId)
                        .session(p1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "videoId", "vid_gartic_bg",
                                "title", "Deixa Acontecer",
                                "thumbnailUrl", "https://i.ytimg.com/vi/vid_gartic_bg/mqdefault.jpg",
                                "channelTitle", "Deck",
                                "durationSeconds", 240
                        ))))
                .andExpect(status().isCreated());
        mockMvc.perform(post("/api/groups/{id}/queue/start?mode=PLAYLIST", groupId).session(p1))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentSong.videoId").value("vid_gartic_bg"));

        // Outsider cannot access Gartic of this group
        mockMvc.perform(get("/api/groups/{id}/gartic", groupId).session(outsider))
                .andExpect(status().isForbidden());

        // Player 1 creates lobby, Player 2 joins
        mockMvc.perform(post("/api/groups/{id}/gartic/join", groupId).session(p1))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("LOBBY"))
                .andExpect(jsonPath("$.players.length()").value(1));

        mockMvc.perform(post("/api/groups/{id}/gartic/join", groupId).session(p2))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.players.length()").value(2));

        // Start match
        MvcResult startRes = mockMvc.perform(post("/api/groups/{id}/gartic/start", groupId)
                        .session(p1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("totalRounds", 2, "roundDurationSeconds", 60))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("DRAWING"))
                .andReturn();

        JsonNode startJson = objectMapper.readTree(startRes.getResponse().getContentAsString());
        long drawerId = startJson.get("drawerUserId").asLong();

        // Identify which session is drawer and which is guesser
        JsonNode p1State = objectMapper.readTree(
                mockMvc.perform(get("/api/groups/{id}/gartic", groupId).session(p1))
                        .andExpect(status().isOk())
                        .andReturn().getResponse().getContentAsString()
        );
        JsonNode p2State = objectMapper.readTree(
                mockMvc.perform(get("/api/groups/{id}/gartic", groupId).session(p2))
                        .andExpect(status().isOk())
                        .andReturn().getResponse().getContentAsString()
        );

        boolean p1IsDrawer = !p1State.get("secretWord").isNull();
        MockHttpSession drawerSession = p1IsDrawer ? p1 : p2;
        MockHttpSession guesserSession = p1IsDrawer ? p2 : p1;
        String secretWord = p1IsDrawer ? p1State.get("secretWord").asText() : p2State.get("secretWord").asText();

        assertThat(drawerId).isPositive();
        assertThat(secretWord).isNotBlank();
        // Guesser MUST NOT see the secret word!
        assertThat((p1IsDrawer ? p2State : p1State).get("secretWord").isNull()).isTrue();

        // Guesser cannot draw
        Map<String, Object> strokePayload = Map.of(
                "id", "s1",
                "color", "#111827",
                "width", 6,
                "eraser", false,
                "points", List.of(Map.of("x", 0.1, "y", 0.2), Map.of("x", 0.5, "y", 0.6))
        );
        mockMvc.perform(post("/api/groups/{id}/gartic/strokes", groupId)
                        .session(guesserSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(strokePayload)))
                .andExpect(status().isForbidden());

        // Drawer draws a stroke
        mockMvc.perform(post("/api/groups/{id}/gartic/strokes", groupId)
                        .session(drawerSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(strokePayload)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.strokes.length()").value(1));

        // Guesser submits wrong guess
        mockMvc.perform(post("/api/groups/{id}/gartic/guess", groupId)
                        .session(guesserSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("text", "palpite totalmente errado xyz"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.outcome").value("WRONG"));

        // Guesser submits exact answer -> scores points & ends round since all guessers solved
        mockMvc.perform(post("/api/groups/{id}/gartic/guess", groupId)
                        .session(guesserSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("text", secretWord))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.outcome").value("CORRECT"))
                .andExpect(jsonPath("$.pointsAwarded").isNumber())
                .andExpect(jsonPath("$.state.status").value("ROUND_END"))
                .andExpect(jsonPath("$.state.revealedWord").value(secretWord));

        // End match cleanly
        mockMvc.perform(post("/api/groups/{id}/gartic/end", groupId).session(p1))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("IDLE"));

        // Verify background music was NEVER touched
        mockMvc.perform(get("/api/groups/{id}/queue?mode=PLAYLIST", groupId).session(p1))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentSong.videoId").value("vid_gartic_bg"))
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
