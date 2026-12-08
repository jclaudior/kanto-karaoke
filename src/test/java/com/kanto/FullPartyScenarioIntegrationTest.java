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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class FullPartyScenarioIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void fullPartyFlow_JoaoDanielaPedro_ReorderAndAutoAdvanceWithAudit() throws Exception {
        // 1. João, Daniela e Pedro se cadastram
        MockHttpSession joaoSession = registerAndGetSession("João", "joao_festa", "senha123");
        MockHttpSession danielaSession = registerAndGetSession("Daniela", "daniela_festa", "senha123");
        MockHttpSession pedroSession = registerAndGetSession("Pedro", "pedro_festa", "senha123");

        // 1. João cria um grupo
        MvcResult createGroupRes = mockMvc.perform(post("/api/groups")
                        .session(joaoSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("name", "Karaokê de Sábado"))))
                .andExpect(status().isCreated())
                .andReturn();
        JsonNode groupJson = objectMapper.readTree(createGroupRes.getResponse().getContentAsString());
        long groupId = groupJson.get("id").asLong();
        String inviteCode = groupJson.get("inviteCode").asString();
        assertThat(inviteCode).hasSize(6);

        // 2. Daniela entra pelo código de convite
        mockMvc.perform(post("/api/groups/join")
                        .session(danielaSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("inviteCode", inviteCode))))
                .andExpect(status().isOk());

        // 3. Pedro entra pelo código de convite
        mockMvc.perform(post("/api/groups/join")
                        .session(pedroSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("inviteCode", inviteCode))))
                .andExpect(status().isOk());

        // João altera o limite para 4 músicas pendentes por participante (padrão inicial é 2)
        mockMvc.perform(put("/api/groups/{groupId}/settings", groupId)
                        .session(joaoSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "maxPendingSongsPerUser", 4,
                                "allowDuplicateSongs", false,
                                "allowParticipantReorder", true
                        ))))
                .andExpect(status().isOk());

        // 4. João adiciona três músicas
        addSong(joaoSession, groupId, "vid_evidencias", "Evidências", "Chitãozinho e Xororó Karaokê");
        addSong(joaoSession, groupId, "vid_paisefilhos", "Pais e Filhos", "Legião Urbana Karaokê");
        addSong(joaoSession, groupId, "vid_tempo", "Tempo Perdido", "Legião Urbana Karaokê");

        // 5. Daniela adiciona uma música
        JsonNode queueAfterDaniela = addSong(danielaSession, groupId, "vid_annajulia", "Anna Júlia", "Los Hermanos Karaokê");
        long versionBeforeReorder = queueAfterDaniela.get("queueVersion").asLong();
        JsonNode upcoming = queueAfterDaniela.get("upcomingSongs");
        assertThat(upcoming).hasSize(4);

        long idEvidencias = upcoming.get(0).get("id").asLong();
        long idPaisEFilhos = upcoming.get(1).get("id").asLong();
        long idTempo = upcoming.get(2).get("id").asLong();
        long idAnnaJulia = upcoming.get(3).get("id").asLong();

        // 6. Pedro reorganiza a fila: coloca "Anna Júlia" em 1º e "Pais e Filhos" em 2º
        MvcResult reorderRes = mockMvc.perform(put("/api/groups/{groupId}/queue/reorder", groupId)
                        .session(pedroSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "expectedVersion", versionBeforeReorder,
                                "orderedItemIds", List.of(idAnnaJulia, idPaisEFilhos, idEvidencias, idTempo)
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode reorderedQueue = objectMapper.readTree(reorderRes.getResponse().getContentAsString());
        assertThat(reorderedQueue.get("queueVersion").asLong()).isGreaterThan(versionBeforeReorder);

        // 7. Todos visualizam a nova ordem
        for (MockHttpSession session : List.of(joaoSession, danielaSession, pedroSession)) {
            MvcResult getQ = mockMvc.perform(get("/api/groups/{groupId}/queue", groupId).session(session))
                    .andExpect(status().isOk())
                    .andReturn();
            JsonNode q = objectMapper.readTree(getQ.getResponse().getContentAsString());
            assertThat(q.get("upcomingSongs").get(0).get("title").asString()).isEqualTo("Anna Júlia");
            assertThat(q.get("upcomingSongs").get(1).get("title").asString()).isEqualTo("Pais e Filhos");
            assertThat(q.get("upcomingSongs").get(2).get("title").asString()).isEqualTo("Evidências");
            assertThat(q.get("upcomingSongs").get(3).get("title").asString()).isEqualTo("Tempo Perdido");
        }

        // 8. O histórico registra que Pedro reorganizou a fila
        MvcResult auditRes = mockMvc.perform(get("/api/groups/{groupId}/audit", groupId).session(joaoSession))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode auditList = objectMapper.readTree(auditRes.getResponse().getContentAsString());
        assertThat(auditList.get(0).get("action").asString()).isEqualTo("QUEUE_REORDERED");
        assertThat(auditList.get(0).get("userDisplayName").asString()).isEqualTo("Pedro");
        assertThat(auditList.get(0).get("summary").asString()).contains("Pedro reorganizou a fila");

        // 9. A TV inicia a reprodução (Anna Júlia entra em PLAYING)
        MvcResult startRes = mockMvc.perform(post("/api/groups/{groupId}/queue/start", groupId).session(joaoSession))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode startedState = objectMapper.readTree(startRes.getResponse().getContentAsString());
        assertThat(startedState.get("currentSong").get("title").asString()).isEqualTo("Anna Júlia");
        assertThat(startedState.get("currentSong").get("status").asString()).isEqualTo("PLAYING");
        assertThat(startedState.get("upcomingSongs")).hasSize(3);

        // 10 & 11. A música termina -> a próxima ("Pais e Filhos") começa automaticamente
        long playingId = startedState.get("currentSong").get("id").asLong();
        MvcResult finishRes = mockMvc.perform(post("/api/groups/{groupId}/queue/items/{itemId}/finish", groupId, playingId)
                        .session(joaoSession))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode afterFinish = objectMapper.readTree(finishRes.getResponse().getContentAsString());
        assertThat(afterFinish.get("currentSong").get("title").asString()).isEqualTo("Pais e Filhos");
        assertThat(afterFinish.get("currentSong").get("status").asString()).isEqualTo("PLAYING");
        assertThat(afterFinish.get("upcomingSongs")).hasSize(2);

        // 12. O histórico registra o encerramento da música anterior e início da próxima
        MvcResult finalAuditRes = mockMvc.perform(get("/api/groups/{groupId}/audit", groupId).session(danielaSession))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode finalAudit = objectMapper.readTree(finalAuditRes.getResponse().getContentAsString());
        boolean hasFinishedAnnaJulia = false;
        boolean hasStartedPaisEFilhos = false;
        for (JsonNode entry : finalAudit) {
            if ("PLAYBACK_FINISHED".equals(entry.get("action").asString())
                    && entry.get("summary").asString().contains("Anna Júlia")) {
                hasFinishedAnnaJulia = true;
            }
            if ("PLAYBACK_STARTED".equals(entry.get("action").asString())
                    && entry.get("summary").asString().contains("Pais e Filhos")) {
                hasStartedPaisEFilhos = true;
            }
        }
        assertThat(hasFinishedAnnaJulia).isTrue();
        assertThat(hasStartedPaisEFilhos).isTrue();
    }

    private MockHttpSession registerAndGetSession(String displayName, String username, String password) throws Exception {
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

    private JsonNode addSong(MockHttpSession session, long groupId, String videoId, String title, String channel) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/groups/{groupId}/queue/items", groupId)
                        .session(session)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "videoId", videoId,
                                "title", title,
                                "thumbnailUrl", "https://i.ytimg.com/vi/" + videoId + "/mqdefault.jpg",
                                "channelTitle", channel,
                                "durationSeconds", 240
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString());
    }
}
