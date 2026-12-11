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
class PasswordGameIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void fullPasswordFlow_Privacy_Scoring_ReversalByOtherTeam_ReScoring_Audit_MusicContinuity_AndIsolation() throws Exception {
        // 4 participants in Group 1 + 1 outsider in Group 2
        RegisteredUser joao = register("João", "pwd_joao", "senha123");
        RegisteredUser daniela = register("Daniela", "pwd_daniela", "senha123");
        RegisteredUser pedro = register("Pedro", "pwd_pedro", "senha123");
        RegisteredUser mariana = register("Mariana", "pwd_mariana", "senha123");
        RegisteredUser outsider = register("Externo", "pwd_outsider", "senha123");

        JsonNode group = createGroup(joao.session(), "Churrasco Password");
        long groupId = group.get("id").asLong();
        String invite = group.get("inviteCode").asText();
        joinGroup(daniela.session(), invite);
        joinGroup(pedro.session(), invite);
        joinGroup(mariana.session(), invite);

        // Start a song in Playlist (Cenário 6 — Continuidade musical)
        mockMvc.perform(post("/api/groups/{id}/queue/items?mode=PLAYLIST", groupId)
                        .session(joao.session())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "videoId", "vid_pwd_music",
                                "title", "Cheia de Manias",
                                "thumbnailUrl", "https://i.ytimg.com/vi/vid_pwd_music/mqdefault.jpg",
                                "channelTitle", "Raça Negra",
                                "durationSeconds", 210
                        ))))
                .andExpect(status().isCreated());
        mockMvc.perform(post("/api/groups/{id}/queue/start?mode=PLAYLIST", groupId).session(joao.session()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentSong.videoId").value("vid_pwd_music"));

        // Duplicate player across teams must be rejected
        mockMvc.perform(post("/api/groups/{id}/password/matches", groupId)
                        .session(joao.session())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "team1Name", "Dupla 1",
                                "team1PlayerIds", List.of(joao.userId(), daniela.userId()),
                                "team2Name", "Dupla 2",
                                "team2PlayerIds", List.of(joao.userId(), mariana.userId()),
                                "cardsPerTeam", 2,
                                "startingTeamNumber", 1
                        ))))
                .andExpect(status().isBadRequest());

        // Cenário 1: Create match with 4 distinct members (2 teams)
        MvcResult createRes = mockMvc.perform(post("/api/groups/{id}/password/matches", groupId)
                        .session(joao.session())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "team1Name", "João e Daniela",
                                "team1PlayerIds", List.of(joao.userId(), daniela.userId()),
                                "team2Name", "Pedro e Mariana",
                                "team2PlayerIds", List.of(pedro.userId(), mariana.userId()),
                                "cardsPerTeam", 1,
                                "startingTeamNumber", 1
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("IN_PROGRESS"))
                .andExpect(jsonPath("$.teams.length()").value(2))
                .andExpect(jsonPath("$.currentTurn.status").value("AWAITING_READY"))
                .andExpect(jsonPath("$.currentTurn.words.length()").value(4))
                .andReturn();

        JsonNode matchJson = objectMapper.readTree(createRes.getResponse().getContentAsString());
        long matchId = matchJson.get("matchId").asLong();
        long turnId = matchJson.get("currentTurn").get("turnId").asLong();

        // Cenário 5 (Privacidade): Public state MUST NOT leak PENDING secret words
        for (JsonNode w : matchJson.get("currentTurn").get("words")) {
            assertThat(w.get("wordText").isNull()).isTrue();
        }

        // Before confirming ready, even clue-giver cannot fetch secret card yet
        mockMvc.perform(get("/api/groups/{g}/password/matches/{m}/turns/{t}/secret-card", groupId, matchId, turnId)
                        .session(joao.session()))
                .andExpect(status().isBadRequest());

        // Opposing team (Pedro) and teammate guesser (Daniela) CANNOT confirm ready or view secret card
        mockMvc.perform(post("/api/groups/{g}/password/matches/{m}/turns/{t}/ready", groupId, matchId, turnId)
                        .session(pedro.session()))
                .andExpect(status().isForbidden());

        // João confirms ready and receives all 4 secret words
        MvcResult secretRes = mockMvc.perform(post("/api/groups/{g}/password/matches/{m}/turns/{t}/ready", groupId, matchId, turnId)
                        .session(joao.session()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.words.length()").value(4))
                .andReturn();

        JsonNode secretJson = objectMapper.readTree(secretRes.getResponse().getContentAsString());
        long word1Id = secretJson.get("words").get(0).get("wordId").asLong();
        long word2Id = secretJson.get("words").get(1).get("wordId").asLong();
        String word1Text = secretJson.get("words").get(0).get("wordText").asText();
        assertThat(word1Text).isNotBlank();

        // Daniela (guesser) and Pedro (Dupla 2) are FORBIDDEN from secret-card endpoint
        mockMvc.perform(get("/api/groups/{g}/password/matches/{m}/turns/{t}/secret-card", groupId, matchId, turnId)
                        .session(daniela.session()))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/groups/{g}/password/matches/{m}/turns/{t}/secret-card", groupId, matchId, turnId)
                        .session(pedro.session()))
                .andExpect(status().isForbidden());

        // Cenário 2: Mark word 1 (+1 pt) & duplicate blocked (409) & mark word 2 (+2 pts total)
        MvcResult mark1Res = mockMvc.perform(post("/api/groups/{g}/password/matches/{m}/turns/{t}/words/{w}/correct",
                        groupId, matchId, turnId, word1Id).session(joao.session()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.teams[0].score").value(1))
                .andReturn();
        long event1Id = objectMapper.readTree(mark1Res.getResponse().getContentAsString())
                .get("scoreEvents").get(0).get("eventId").asLong();

        mockMvc.perform(post("/api/groups/{g}/password/matches/{m}/turns/{t}/words/{w}/correct",
                        groupId, matchId, turnId, word1Id).session(joao.session()))
                .andExpect(status().isConflict());

        mockMvc.perform(post("/api/groups/{g}/password/matches/{m}/turns/{t}/words/{w}/correct",
                        groupId, matchId, turnId, word2Id).session(joao.session()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.teams[0].score").value(2));

        // Cenário 3: Pedro (non-admin, opposing team!) reverses word 1's point
        mockMvc.perform(post("/api/groups/{g}/password/matches/{m}/score-events/{e}/reverse",
                        groupId, matchId, event1Id).session(pedro.session()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.teams[0].score").value(1))
                .andExpect(jsonPath("$.currentTurn.words[0].status").value("REVERSED"))
                .andExpect(jsonPath("$.scoreEvents.length()").value(3));

        // Double reversal of same event MUST be blocked (409)
        mockMvc.perform(post("/api/groups/{g}/password/matches/{m}/score-events/{e}/reverse",
                        groupId, matchId, event1Id).session(mariana.session()))
                .andExpect(status().isConflict());

        // Cenário 4: Re-marking the reversed word creates a NEW score event and scores +1 (total 2)
        mockMvc.perform(post("/api/groups/{g}/password/matches/{m}/turns/{t}/words/{w}/correct",
                        groupId, matchId, turnId, word1Id).session(joao.session()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.teams[0].score").value(2))
                .andExpect(jsonPath("$.scoreEvents.length()").value(4));

        // Complete Dupla 1's card
        mockMvc.perform(post("/api/groups/{g}/password/matches/{m}/turns/{t}/complete",
                        groupId, matchId, turnId).session(joao.session()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentTurn.status").value("COMPLETED"))
                .andExpect(jsonPath("$.teams[0].cardsCompleted").value(1));

        // Cenário 7 (Isolamento): Outsider from outside group cannot read or reverse
        mockMvc.perform(get("/api/groups/{g}/password/current", groupId).session(outsider.session()))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/groups/{g}/password/matches/{m}/score-events/{e}/reverse",
                        groupId, matchId, event1Id).session(outsider.session()))
                .andExpect(status().isForbidden());

        // Cenário 6 (Continuidade musical): Playlist song is still PLAYING untouched
        mockMvc.perform(get("/api/groups/{id}/queue?mode=PLAYLIST", groupId).session(joao.session()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentSong.videoId").value("vid_pwd_music"))
                .andExpect(jsonPath("$.currentSong.status").value("PLAYING"));

        // Verify audit trail contains Password events
        String auditBody = mockMvc.perform(get("/api/groups/{id}/audit", groupId).session(joao.session()))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(auditBody).contains("PASSWORD_GAME_STARTED");
        assertThat(auditBody).contains("PASSWORD_WORD_CORRECT");
        assertThat(auditBody).contains("PASSWORD_POINT_REVERSED");
        assertThat(auditBody).contains("PASSWORD_CARD_COMPLETED");
    }

    @Test
    void passwordLobby_Accepts4Players_Rejects5thWithRoomClosed_AndStartsMatch() throws Exception {
        RegisteredUser p1 = register("Ana", "lob_p1", "senha123");
        RegisteredUser p2 = register("Bruno", "lob_p2", "senha123");
        RegisteredUser p3 = register("Carla", "lob_p3", "senha123");
        RegisteredUser p4 = register("Diego", "lob_p4", "senha123");
        RegisteredUser p5 = register("Eduarda", "lob_p5", "senha123");

        JsonNode group = createGroup(p1.session(), "Sala Lobby Password");
        long groupId = group.get("id").asLong();
        String invite = group.get("inviteCode").asText();
        joinGroup(p2.session(), invite);
        joinGroup(p3.session(), invite);
        joinGroup(p4.session(), invite);
        joinGroup(p5.session(), invite);

        // Open lobby (p1 enters automatically)
        mockMvc.perform(post("/api/groups/{id}/password/lobby/open", groupId)
                        .session(p1.session())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("cardsPerTeam", 2))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.open").value(true))
                .andExpect(jsonPath("$.full").value(false))
                .andExpect(jsonPath("$.players.length()").value(1));

        // 3 more join -> full (4/4)
        mockMvc.perform(post("/api/groups/{id}/password/lobby/join", groupId).session(p2.session()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.players.length()").value(2));
        mockMvc.perform(post("/api/groups/{id}/password/lobby/join", groupId).session(p3.session()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.players.length()").value(3));
        mockMvc.perform(post("/api/groups/{id}/password/lobby/join", groupId).session(p4.session()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.players.length()").value(4))
                .andExpect(jsonPath("$.full").value(true));

        // 5th player gets 409 PASSWORD_LOBBY_FULL ("A sala já fechou!")
        mockMvc.perform(post("/api/groups/{id}/password/lobby/join", groupId).session(p5.session()))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PASSWORD_LOBBY_FULL"));

        // Host starts match from lobby
        mockMvc.perform(post("/api/groups/{id}/password/lobby/start", groupId).session(p1.session()))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("IN_PROGRESS"))
                .andExpect(jsonPath("$.teams.length()").value(2));
    }

    private record RegisteredUser(long userId, MockHttpSession session) {}

    private RegisteredUser register(String displayName, String username, String password) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "displayName", displayName,
                                "username", username,
                                "password", password
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        long id = objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asLong();
        return new RegisteredUser(id, (MockHttpSession) result.getRequest().getSession(false));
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
