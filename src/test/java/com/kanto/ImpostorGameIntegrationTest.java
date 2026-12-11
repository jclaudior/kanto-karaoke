package com.kanto;

import com.kanto.impostor.domain.ImpostorEnums;
import com.kanto.impostor.domain.ImpostorGame;
import com.kanto.impostor.domain.ImpostorGameEquipment;
import com.kanto.impostor.repository.ImpostorGameEquipmentRepository;
import com.kanto.impostor.repository.ImpostorGameRepository;
import com.kanto.impostor.repository.ImpostorSecretWordRepository;
import com.kanto.impostor.repository.ImpostorWordUsageRepository;
import com.kanto.impostor.service.ImpostorGameService;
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

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class ImpostorGameIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private ImpostorGameRepository gameRepository;

    @Autowired
    private ImpostorGameEquipmentRepository gameEquipmentRepository;

    @Autowired
    private ImpostorSecretWordRepository secretWordRepository;

    @Autowired
    private ImpostorWordUsageRepository wordUsageRepository;

    @Autowired
    private ImpostorGameService impostorGameService;

    @Test
    void fullImpostorLifecycle_Roles_Infection_SabotageRecovery_Repair_EliminationWithoutOwnerLeak_WordRenewal_Voting_AndCrewmateVictory() throws Exception {
        // 5 players in Group 1 + 1 outsider
        List<RegisteredUser> players = List.of(
                register("João", "imp_joao", "senha123"),
                register("Maria", "imp_maria", "senha123"),
                register("Carlos", "imp_carlos", "senha123"),
                register("Ana", "imp_ana", "senha123"),
                register("Pedro", "imp_pedro", "senha123")
        );
        RegisteredUser admin = players.get(0);
        RegisteredUser outsider = register("Externo", "imp_outsider", "senha123");

        JsonNode group = createGroup(admin.session(), "Nave Impostor");
        long groupId = group.get("id").asLong();
        String invite = group.get("inviteCode").asText();
        for (int i = 1; i < players.size(); i++) {
            joinGroup(players.get(i).session(), invite);
        }

        // Seed default equipments & verify permanent QR codes + print job tracking
        MvcResult eqRes = mockMvc.perform(post("/api/groups/{id}/impostor/equipments/seed-defaults", groupId)
                        .session(admin.session()))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode equipments = objectMapper.readTree(eqRes.getResponse().getContentAsString());
        assertThat(equipments.size()).isGreaterThanOrEqualTo(6);
        long firstEqId = equipments.get(0).get("id").asLong();
        String eq1Code = equipments.get(0).get("code").asText();
        String eq2Code = equipments.get(1).get("code").asText();

        // Outsider cannot scan group's equipment
        mockMvc.perform(get("/api/impostor/equipamento/{code}", eq1Code).session(outsider.session()))
                .andExpect(status().isForbidden());

        // Record & update print job lifecycle (PREPARED -> SENT -> CONFIRMED_BY_PRINTER -> PHYSICALLY_VALIDATED)
        MvcResult jobRes = mockMvc.perform(post("/api/groups/{id}/impostor/print-jobs", groupId)
                        .session(admin.session())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "equipmentId", firstEqId,
                                "printerModel", "NIIMBOT B1",
                                "status", "PREPARED"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PREPARED"))
                .andReturn();
        long jobId = objectMapper.readTree(jobRes.getResponse().getContentAsString()).get("id").asLong();

        mockMvc.perform(patch("/api/groups/{id}/impostor/print-jobs/{jobId}", groupId, jobId)
                        .session(admin.session())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("status", "CONFIRMED_BY_PRINTER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CONFIRMED_BY_PRINTER"));

        mockMvc.perform(patch("/api/groups/{id}/impostor/print-jobs/{jobId}", groupId, jobId)
                        .session(admin.session())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("status", "PHYSICALLY_VALIDATED"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PHYSICALLY_VALIDATED"));

        // Non-admin cannot create print jobs
        mockMvc.perform(post("/api/groups/{id}/impostor/print-jobs", groupId)
                        .session(players.get(1).session())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "equipmentId", firstEqId,
                                "status", "PREPARED"
                        ))))
                .andExpect(status().isForbidden());

        // Create game lobby (1 impostor, 1 infected word)
        MvcResult createRes = mockMvc.perform(post("/api/groups/{id}/impostor/games", groupId)
                        .session(admin.session())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Partida Teste",
                                "impostorCount", 1,
                                "maxInfectedWords", 1,
                                "discussionSeconds", 60,
                                "votingSeconds", 45,
                                "eliminationAnnounceSeconds", 10,
                                "sabotageMinDelaySeconds", 10,
                                "sabotageMaxDelaySeconds", 20
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("LOBBY"))
                .andReturn();
        long gameId = objectMapper.readTree(createRes.getResponse().getContentAsString()).get("gameId").asLong();

        // All other 4 players join lobby
        for (int i = 1; i < players.size(); i++) {
            mockMvc.perform(post("/api/groups/{id}/impostor/games/{gameId}/join", groupId, gameId)
                            .session(players.get(i).session()))
                    .andExpect(status().isOk());
        }

        // Start game -> transitions through DISTRIBUINDO_PAPEIS and enters EM_ANDAMENTO with half equipments already SABOTADO
        MvcResult startRes = mockMvc.perform(post("/api/groups/{id}/impostor/games/{gameId}/start", groupId, gameId)
                        .session(admin.session()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("EM_ANDAMENTO"))
                .andReturn();
        String publicStartBody = startRes.getResponse().getContentAsString();
        JsonNode startJson = objectMapper.readTree(publicStartBody);

        // Verify half of the 6 equipments started SABOTADO (3) and half OPERACIONAL (3)
        List<String> operationalCodes = new ArrayList<>();
        int initiallySabotaged = 0;
        for (JsonNode eqNode : startJson.get("equipments")) {
            if ("SABOTADO".equals(eqNode.get("status").asText())) {
                initiallySabotaged++;
            } else if ("OPERACIONAL".equals(eqNode.get("status").asText())) {
                operationalCodes.add(eqNode.get("code").asText());
            }
        }
        assertThat(initiallySabotaged).isEqualTo(3);
        assertThat(operationalCodes).hasSize(3);
        eq1Code = operationalCodes.get(0);
        eq2Code = operationalCodes.get(1);

        // Inspect each player's private secret (/me) and verify ZERO secrets leaked in public state
        RegisteredUser impostor = null;
        String impostorWord = null;
        List<RegisteredUser> crewmates = new ArrayList<>();
        Map<Long, String> round1Words = new HashMap<>();

        for (RegisteredUser p : players) {
            MvcResult meRes = mockMvc.perform(get("/api/groups/{id}/impostor/games/{gameId}/me", groupId, gameId)
                            .session(p.session()))
                    .andExpect(status().isOk())
                    .andReturn();
            JsonNode me = objectMapper.readTree(meRes.getResponse().getContentAsString());
            String role = me.get("role").asText();
            String word = me.get("secretWord").asText();
            assertThat(word).isNotBlank();
            assertThat(publicStartBody).doesNotContain(word);
            round1Words.put(p.userId(), word);
            if ("IMPOSTOR".equals(role)) {
                impostor = p;
                impostorWord = word;
            } else {
                crewmates.add(p);
            }
        }
        assertThat(impostor).isNotNull();
        assertThat(crewmates).hasSize(4);

        // Crewmate cannot infect
        mockMvc.perform(post("/api/groups/{id}/impostor/games/{gameId}/infect", groupId, gameId)
                        .session(crewmates.get(0).session())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("targetUserId", crewmates.get(1).userId()))))
                .andExpect(status().isForbidden());

        // Impostor infects crewmate[0]'s word (crewmate[0] remains innocent TRIPULANTE!)
        RegisteredUser infectedOwner = crewmates.get(0);
        RegisteredUser innocentNormalOwner = crewmates.get(1);
        RegisteredUser repairer = crewmates.get(2);

        mockMvc.perform(post("/api/groups/{id}/impostor/games/{gameId}/infect", groupId, gameId)
                        .session(impostor.session())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("targetUserId", infectedOwner.userId()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.infectedCountThisRound").value(1));

        // Impostor cannot sabotage with someone else's word
        mockMvc.perform(post("/api/groups/{id}/impostor/games/{gameId}/equipments/{code}/sabotage", groupId, gameId, eq1Code)
                        .session(impostor.session())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("secretWord", round1Words.get(innocentNormalOwner.userId())))))
                .andExpect(status().isBadRequest());

        // Impostor schedules delayed sabotage on eq1 with OWN secret word
        mockMvc.perform(post("/api/groups/{id}/impostor/games/{gameId}/equipments/{code}/sabotage", groupId, gameId, eq1Code)
                        .session(impostor.session())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("secretWord", impostorWord))))
                .andExpect(status().isOk());

        // Duplicate pending sabotage on eq2 must be blocked (409 Conflict)
        mockMvc.perform(post("/api/groups/{id}/impostor/games/{gameId}/equipments/{code}/sabotage", groupId, gameId, eq2Code)
                        .session(impostor.session())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("secretWord", impostorWord))))
                .andExpect(status().isConflict());

        // Before activation time, eq1 still looks OPERACIONAL publicly
        mockMvc.perform(get("/api/impostor/equipamento/{code}", eq1Code).session(repairer.session()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.visibleEquipmentStatus").value("OPERACIONAL"))
                .andExpect(jsonPath("$.canRepair").value(false));

        // Simulate time passing / server restart recovery: set sabotageActivatesAt in the past in DB
        ImpostorGameEquipment ge1 = gameEquipmentRepository.findByGameIdAndEquipmentCodeIgnoreCase(gameId, eq1Code).orElseThrow();
        ge1.setSabotageActivatesAt(Instant.now().minusSeconds(5));
        gameEquipmentRepository.saveAndFlush(ge1);

        // Lazy transition on scan activates sabotage -> SABOTADO and presents repair options!
        MvcResult scanSabotagedRes = mockMvc.perform(get("/api/impostor/equipamento/{code}", eq1Code)
                        .session(repairer.session()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.visibleEquipmentStatus").value("SABOTADO"))
                .andExpect(jsonPath("$.canRepair").value(true))
                .andReturn();
        JsonNode scanJson = objectMapper.readTree(scanSabotagedRes.getResponse().getContentAsString());
        JsonNode repairOptions = scanJson.get("repairOptions");
        assertThat(repairOptions.size()).isEqualTo(5);

        // Find normal word option and infected word option
        long normalWordId = -1;
        long infectedWordId = -1;
        String infectedWordText = round1Words.get(infectedOwner.userId());
        for (JsonNode opt : repairOptions) {
            if (opt.get("wordText").asText().equals(round1Words.get(innocentNormalOwner.userId()))) {
                normalWordId = opt.get("wordId").asLong();
            }
            if (opt.get("wordText").asText().equals(infectedWordText)) {
                infectedWordId = opt.get("wordId").asLong();
            }
        }
        assertThat(normalWordId).isPositive();
        assertThat(infectedWordId).isPositive();

        // Repair with NORMAL word succeeds and restores equipment
        String op1 = UUID.randomUUID().toString();
        mockMvc.perform(post("/api/groups/{id}/impostor/games/{gameId}/equipments/{code}/repair", groupId, gameId, eq1Code)
                        .session(repairer.session())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "wordId", normalWordId,
                                "operationId", op1
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.outcome").value("REPAIRED"));

        // Replaying same operationId is safely idempotent (returns previous outcome without re-executing)
        mockMvc.perform(post("/api/groups/{id}/impostor/games/{gameId}/equipments/{code}/repair", groupId, gameId, eq1Code)
                        .session(repairer.session())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "wordId", normalWordId,
                                "operationId", op1
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.outcome").value("REPAIRED"));

        // Impostor sabotages eq2, trigger activation -> verify word-owner repetition rules:
        // 1) repairer ALREADY used innocentNormalOwner's word in cycle 1 -> must NOT appear in repairer's options & direct API replay with new opId is 409 Conflict!
        // 2) ANOTHER player (crewmates.get(3)) CAN still see innocentNormalOwner's word (individual restriction)!
        mockMvc.perform(post("/api/groups/{id}/impostor/games/{gameId}/equipments/{code}/sabotage", groupId, gameId, eq2Code)
                        .session(impostor.session())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("secretWord", impostorWord))))
                .andExpect(status().isOk());

        ImpostorGameEquipment ge2 = gameEquipmentRepository.findByGameIdAndEquipmentCodeIgnoreCase(gameId, eq2Code).orElseThrow();
        ge2.setSabotageActivatesAt(Instant.now().minusSeconds(5));
        gameEquipmentRepository.saveAndFlush(ge2);

        MvcResult repairerScanEq2 = mockMvc.perform(get("/api/impostor/equipamento/{code}", eq2Code)
                        .session(repairer.session()))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode repairerEq2Options = objectMapper.readTree(repairerScanEq2.getResponse().getContentAsString()).get("repairOptions");
        assertThat(repairerEq2Options.size()).isEqualTo(4); // 5 alive - 1 already used by repairer!
        for (JsonNode opt : repairerEq2Options) {
            assertThat(opt.get("wordId").asLong()).isNotEqualTo(normalWordId);
        }

        // Direct API attempt by repairer to reuse innocentNormalOwner's word in same cycle -> 409 Conflict!
        mockMvc.perform(post("/api/groups/{id}/impostor/games/{gameId}/equipments/{code}/repair", groupId, gameId, eq2Code)
                        .session(repairer.session())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "wordId", normalWordId,
                                "operationId", UUID.randomUUID().toString()
                        ))))
                .andExpect(status().isConflict());

        // Another player (crewmates.get(3)) still sees all 5 options including innocentNormalOwner!
        MvcResult otherScanEq2 = mockMvc.perform(get("/api/impostor/equipamento/{code}", eq2Code)
                        .session(crewmates.get(3).session()))
                .andExpect(status().isOk())
                .andReturn();
        assertThat(objectMapper.readTree(otherScanEq2.getResponse().getContentAsString()).get("repairOptions").size())
                .isEqualTo(5);

        // Persisted usage history recorded in DB
        assertThat(wordUsageRepository.findByGameIdOrderByCreatedAtAsc(gameId)).hasSize(1);

        // Repairer picks INFECTED word -> ELIMINACAO!

        MvcResult elimRes = mockMvc.perform(post("/api/groups/{id}/impostor/games/{gameId}/equipments/{code}/repair", groupId, gameId, eq2Code)
                        .session(repairer.session())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "wordId", infectedWordId,
                                "operationId", UUID.randomUUID().toString()
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.outcome").value("ELIMINATED_INFECTED_WORD"))
                .andExpect(jsonPath("$.gameState.status").value("ELIMINACAO"))
                .andExpect(jsonPath("$.gameState.latestElimination.eliminatedDisplayName").value(repairer.displayName()))
                .andExpect(jsonPath("$.gameState.latestElimination.usedWordText").value(infectedWordText))
                .andReturn();

        // Public elimination payload MUST NOT expose owner of the infected word!
        JsonNode latestElim = objectMapper.readTree(elimRes.getResponse().getContentAsString())
                .get("gameState").get("latestElimination");
        assertThat(latestElim.has("wordOwnerUserId")).isFalse();
        assertThat(latestElim.has("wordOwnerDisplayName")).isFalse();

        // Words are NOT renewed yet during ELIMINACAO announcement (still round 1)
        mockMvc.perform(get("/api/groups/{id}/impostor/games/{gameId}/me", groupId, gameId)
                        .session(innocentNormalOwner.session()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.wordRound").value(1));

        // Advance ELIMINACAO -> REUNIAO: NOW words are renewed to round 2 for alive players, history preserved!
        mockMvc.perform(post("/api/groups/{id}/impostor/games/{gameId}/advance", groupId, gameId)
                        .session(admin.session()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("REUNIAO"))
                .andExpect(jsonPath("$.wordRound").value(2));

        // Alive player gets new word in round 2; eliminated player gets NO new word; round 1 history preserved in DB
        MvcResult aliveMeRound2 = mockMvc.perform(get("/api/groups/{id}/impostor/games/{gameId}/me", groupId, gameId)
                        .session(innocentNormalOwner.session()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.wordRound").value(2))
                .andReturn();
        assertThat(objectMapper.readTree(aliveMeRound2.getResponse().getContentAsString()).get("secretWord").asText())
                .isNotEqualTo(round1Words.get(innocentNormalOwner.userId()));

        mockMvc.perform(get("/api/groups/{id}/impostor/games/{gameId}/me", groupId, gameId)
                        .session(repairer.session()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.alive").value(false))
                .andExpect(jsonPath("$.secretWord").doesNotExist());

        var allWords = secretWordRepository.findByGameIdOrderByWordRoundDescIdAsc(gameId);
        assertThat(allWords.stream().filter(w -> w.getWordRound() == 1).count()).isEqualTo(5);
        assertThat(allWords.stream().filter(w -> w.getWordRound() == 2).count()).isEqualTo(4);

        // Advance REUNIAO -> VOTACAO
        mockMvc.perform(post("/api/groups/{id}/impostor/games/{gameId}/advance", groupId, gameId)
                        .session(admin.session()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("VOTACAO"));

        // Eliminated player cannot vote (403 Forbidden)
        mockMvc.perform(post("/api/groups/{id}/impostor/games/{gameId}/vote", groupId, gameId)
                        .session(repairer.session())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("targetUserId", impostor.userId()))))
                .andExpect(status().isForbidden());

        // All 4 alive players vote: 3 crewmates vote for the impostor, impostor votes skip -> Crewmates win!
        List<RegisteredUser> aliveCrewmates = crewmates.stream()
                .filter(c -> c.userId() != repairer.userId())
                .toList();
        for (RegisteredUser c : aliveCrewmates) {
            mockMvc.perform(post("/api/groups/{id}/impostor/games/{gameId}/vote", groupId, gameId)
                            .session(c.session())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of("targetUserId", impostor.userId()))))
                    .andExpect(status().isOk());
        }

        // Duplicate vote by same player must fail (409 Conflict)
        mockMvc.perform(post("/api/groups/{id}/impostor/games/{gameId}/vote", groupId, gameId)
                        .session(aliveCrewmates.get(0).session())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("targetUserId", impostor.userId()))))
                .andExpect(status().isConflict());

        // Last alive player (impostor) votes skip -> closes voting immediately -> ejects impostor -> FINALIZADA with TRIPULANTES victory!
        mockMvc.perform(post("/api/groups/{id}/impostor/games/{gameId}/vote", groupId, gameId)
                        .session(impostor.session())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetUserId\":null}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("FINALIZADA"))
                .andExpect(jsonPath("$.winnerTeam").value("TRIPULANTES"))
                .andExpect(jsonPath("$.currentMeeting.ejectedDisplayName").value(impostor.displayName()))
                .andExpect(jsonPath("$.currentMeeting.ejectedRole").value(ImpostorEnums.ImpostorRole.IMPOSTOR.name()));
    }

    @Test
    void adminCanAddAndRemoveTestPlayersToReachMinimumFiveAndStartSoloTestMatch() throws Exception {
        RegisteredUser admin = register("Admin Solo", "imp_solo_admin", "senha123");
        RegisteredUser guest = register("Convidado", "imp_solo_guest", "senha123");

        JsonNode group = createGroup(admin.session(), "Sala Solo Teste");
        long groupId = group.get("id").asLong();
        joinGroup(guest.session(), group.get("inviteCode").asText());

        MvcResult createRes = mockMvc.perform(post("/api/groups/{id}/impostor/games", groupId)
                        .session(admin.session())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Teste Solo",
                                "impostorCount", 1
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        long gameId = objectMapper.readTree(createRes.getResponse().getContentAsString()).get("gameId").asLong();

        // Active game coordinator reports IMPOSTOR and blocks opening Gartic or Password while Impostor is active!
        mockMvc.perform(get("/api/groups/{id}/games/active", groupId).session(admin.session()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.hasActiveGame").value(true))
                .andExpect(jsonPath("$.activeGame").value("IMPOSTOR"));

        mockMvc.perform(post("/api/groups/{id}/gartic/join", groupId).session(admin.session()))
                .andExpect(status().isConflict());

        mockMvc.perform(post("/api/groups/{id}/password/lobby/open", groupId)
                        .session(admin.session())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isConflict());

        // Non-admin cannot add test players
        mockMvc.perform(post("/api/groups/{id}/impostor/games/{gameId}/test-players", groupId, gameId)
                        .session(guest.session())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"count\":4}"))
                .andExpect(status().isForbidden());

        // Starting with only 1 player fails (minimum 5)
        mockMvc.perform(post("/api/groups/{id}/impostor/games/{gameId}/start", groupId, gameId)
                        .session(admin.session()))
                .andExpect(status().isBadRequest());

        // Admin adds 4 test players -> total 5 players
        MvcResult addedRes = mockMvc.perform(post("/api/groups/{id}/impostor/games/{gameId}/test-players", groupId, gameId)
                        .session(admin.session())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"count\":4}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.players.length()").value(5))
                .andReturn();

        // Admin adds 1 custom-named test player and removes it
        MvcResult customRes = mockMvc.perform(post("/api/groups/{id}/impostor/games/{gameId}/test-players", groupId, gameId)
                        .session(admin.session())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"displayName\":\"Bot Extra\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.players.length()").value(6))
                .andReturn();
        JsonNode customPlayers = objectMapper.readTree(customRes.getResponse().getContentAsString()).get("players");
        long extraUserId = customPlayers.get(customPlayers.size() - 1).get("userId").asLong();

        mockMvc.perform(delete("/api/groups/{id}/impostor/games/{gameId}/players/{targetUserId}", groupId, gameId, extraUserId)
                        .session(admin.session()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.players.length()").value(5));

        // Now admin can start the 5-player game cleanly!
        mockMvc.perform(post("/api/groups/{id}/impostor/games/{gameId}/start", groupId, gameId)
                        .session(admin.session()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("EM_ANDAMENTO"));

        // Immediately after start, Emergency Meeting is in 3-minute cooldown (400 Bad Request)
        mockMvc.perform(post("/api/groups/{id}/impostor/games/{gameId}/emergency-meeting", groupId, gameId)
                        .session(admin.session()))
                .andExpect(status().isBadRequest());

        // Simulate 3-minute cooldown elapsed
        ImpostorGame soloGame = gameRepository.findById(gameId).orElseThrow();
        soloGame.setStartedAt(Instant.now().minusSeconds(200));
        gameRepository.saveAndFlush(soloGame);

        // Alive player can call an Emergency Meeting once cooldown elapsed
        mockMvc.perform(post("/api/groups/{id}/impostor/games/{gameId}/emergency-meeting", groupId, gameId)
                        .session(admin.session()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("REUNIAO"))
                .andExpect(jsonPath("$.currentMeeting.status").value("DISCUSSAO"));

        // Calling emergency meeting again while already in REUNIAO is rejected
        mockMvc.perform(post("/api/groups/{id}/impostor/games/{gameId}/emergency-meeting", groupId, gameId)
                        .session(admin.session()))
                .andExpect(status().isBadRequest());

        // Verify @Scheduled automatic transition works via TransactionTemplate:
        // Expire REUNIAO -> processAllDueTransitions() MUST advance automatically to VOTACAO!
        ImpostorGame g1 = gameRepository.findById(gameId).orElseThrow();
        g1.setPhaseEndsAt(Instant.now().minusSeconds(2));
        gameRepository.saveAndFlush(g1);
        impostorGameService.processAllDueTransitions();

        mockMvc.perform(get("/api/groups/{id}/impostor/games/{gameId}", groupId, gameId)
                        .session(admin.session()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("VOTACAO"));

        // Expire VOTACAO -> processAllDueTransitions() MUST conclude voting automatically -> RESULTADO_VOTACAO!
        ImpostorGame g2 = gameRepository.findById(gameId).orElseThrow();
        g2.setPhaseEndsAt(Instant.now().minusSeconds(2));
        gameRepository.saveAndFlush(g2);
        impostorGameService.processAllDueTransitions();

        mockMvc.perform(get("/api/groups/{id}/impostor/games/{gameId}", groupId, gameId)
                        .session(admin.session()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("RESULTADO_VOTACAO"));

        // Expire RESULTADO_VOTACAO -> processAllDueTransitions() MUST resume EM_ANDAMENTO automatically!
        ImpostorGame g3 = gameRepository.findById(gameId).orElseThrow();
        g3.setPhaseEndsAt(Instant.now().minusSeconds(2));
        gameRepository.saveAndFlush(g3);
        impostorGameService.processAllDueTransitions();

        mockMvc.perform(get("/api/groups/{id}/impostor/games/{gameId}", groupId, gameId)
                        .session(admin.session()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("EM_ANDAMENTO"));
    }

    private RegisteredUser register(String displayName, String username, String password) throws Exception {
        MockHttpSession session = new MockHttpSession();
        MvcResult result = mockMvc.perform(post("/api/auth/register")
                        .session(session)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "displayName", displayName,
                                "username", username,
                                "password", password
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        JsonNode json = objectMapper.readTree(result.getResponse().getContentAsString());
        return new RegisteredUser(json.get("id").asLong(), displayName, session);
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

    private record RegisteredUser(long userId, String displayName, MockHttpSession session) {
    }
}
