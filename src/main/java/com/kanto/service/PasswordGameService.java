package com.kanto.service;

import com.kanto.domain.*;
import com.kanto.dto.PasswordDtos.*;
import com.kanto.dto.RealtimeEvent;
import com.kanto.exception.ApiException;
import com.kanto.repository.*;
import com.kanto.security.GroupAuthorizationService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.Collectors;

/**
 * Motor transacional do jogo Password (Duas Duplas).
 * Totalmente isolado da fila musical, do player e do Gartic.
 */
@Service
public class PasswordGameService {

    private static final int MAX_LOBBY_PLAYERS = 4;

    private final PasswordMatchRepository matchRepository;
    private final PasswordTeamRepository teamRepository;
    private final PasswordPlayerRepository playerRepository;
    private final PasswordTurnRepository turnRepository;
    private final PasswordCardWordRepository wordRepository;
    private final PasswordScoreEventRepository scoreEventRepository;
    private final KaraokeGroupRepository groupRepository;
    private final GroupMemberRepository groupMemberRepository;
    private final GroupAuthorizationService authorizationService;
    private final PasswordCardCatalog cardCatalog;
    private final AuditLogService auditLogService;
    private final RealtimeEventService realtimeEventService;
    private final ActiveGameService activeGameService;
    private final ConcurrentHashMap<Long, PasswordLobbySession> lobbies = new ConcurrentHashMap<>();

    public PasswordGameService(
            PasswordMatchRepository matchRepository,
            PasswordTeamRepository teamRepository,
            PasswordPlayerRepository playerRepository,
            PasswordTurnRepository turnRepository,
            PasswordCardWordRepository wordRepository,
            PasswordScoreEventRepository scoreEventRepository,
            KaraokeGroupRepository groupRepository,
            GroupMemberRepository groupMemberRepository,
            GroupAuthorizationService authorizationService,
            PasswordCardCatalog cardCatalog,
            AuditLogService auditLogService,
            RealtimeEventService realtimeEventService,
            ActiveGameService activeGameService
    ) {
        this.matchRepository = matchRepository;
        this.teamRepository = teamRepository;
        this.playerRepository = playerRepository;
        this.turnRepository = turnRepository;
        this.wordRepository = wordRepository;
        this.scoreEventRepository = scoreEventRepository;
        this.groupRepository = groupRepository;
        this.groupMemberRepository = groupMemberRepository;
        this.authorizationService = authorizationService;
        this.cardCatalog = cardCatalog;
        this.auditLogService = auditLogService;
        this.realtimeEventService = realtimeEventService;
        this.activeGameService = activeGameService;
    }

    public boolean hasOpenLobby(Long groupId) {
        PasswordLobbySession lobby = lobbies.get(groupId);
        if (lobby == null) return false;
        synchronized (lobby) {
            return lobby.open;
        }
    }

    @Transactional(readOnly = true)
    public PasswordPublicStateResponse getCurrentMatch(Long groupId, Long userId) {
        authorizationService.requireMembership(groupId, userId);
        PasswordMatch match = matchRepository
                .findFirstByGroupIdAndStatusOrderByCreatedAtDesc(groupId, PasswordMatchStatus.IN_PROGRESS)
                .or(() -> matchRepository.findFirstByGroupIdOrderByCreatedAtDesc(groupId))
                .orElse(null);
        if (match == null) {
            return null;
        }
        return buildPublicState(match);
    }

    public PasswordLobbyView getLobby(Long groupId, Long userId) {
        authorizationService.requireMembership(groupId, userId);
        PasswordLobbySession lobby = lobbies.get(groupId);
        if (lobby == null) {
            return emptyLobbyView(groupId);
        }
        synchronized (lobby) {
            return lobby.toView();
        }
    }

    public PasswordLobbyView openLobby(Long groupId, Long userId, OpenPasswordLobbyRequest request) {
        GroupMember actor = authorizationService.requireMembership(groupId, userId);
        activeGameService.assertNoOtherActiveGame(groupId, "PASSWORD");
        if (matchRepository.findFirstByGroupIdAndStatusOrderByCreatedAtDesc(groupId, PasswordMatchStatus.IN_PROGRESS).isPresent()) {
            throw ApiException.conflict(
                    "PASSWORD_MATCH_IN_PROGRESS",
                    "Já existe uma partida de Password em andamento neste grupo.",
                    null
            );
        }

        PasswordLobbySession lobby = lobbies.computeIfAbsent(groupId, PasswordLobbySession::new);
        PasswordLobbyView view;
        synchronized (lobby) {
            String t1 = (request != null && request.team1Name() != null && !request.team1Name().isBlank())
                    ? request.team1Name().trim() : "Dupla 1";
            String t2 = (request != null && request.team2Name() != null && !request.team2Name().isBlank())
                    ? request.team2Name().trim() : "Dupla 2";
            int cards = (request != null && request.cardsPerTeam() != null)
                    ? Math.clamp(request.cardsPerTeam(), 1, 20) : 3;
            int starting = (request != null && request.startingTeamNumber() != null)
                    ? (request.startingTeamNumber() == 2 ? 2 : 1) : 1;

            lobby.open(actor.getUser().getId(), actor.getUser().getDisplayName(), t1, t2, cards, starting);
            view = lobby.toView();
        }

        publishLobbyUpdate(groupId, actor.getUser().getDisplayName(),
                actor.getUser().getDisplayName() + " abriu uma sala de Password!", view);
        publishLobbyAnnouncement(groupId, actor.getUser().getDisplayName(), view);
        return view;
    }

    public PasswordLobbyView joinLobby(Long groupId, Long userId, JoinPasswordLobbyRequest request) {
        GroupMember actor = authorizationService.requireMembership(groupId, userId);
        PasswordLobbySession lobby = lobbies.get(groupId);
        if (lobby == null) {
            throw ApiException.badRequest("PASSWORD_LOBBY_CLOSED", "Nenhuma sala de Password aberta no momento. Abra uma nova sala!");
        }

        PasswordLobbyView view;
        synchronized (lobby) {
            if (!lobby.open) {
                throw ApiException.badRequest("PASSWORD_LOBBY_CLOSED", "Nenhuma sala de Password aberta no momento.");
            }
            Integer preferred = request != null ? request.preferredTeamNumber() : null;
            LobbyPlayer existing = lobby.players.get(userId);

            if (existing != null) {
                // Allow switching team if preferred team has an open slot
                if (preferred != null && preferred != existing.teamNumber) {
                    long targetCount = lobby.countTeam(preferred);
                    if (targetCount >= 2) {
                        throw ApiException.conflict(
                                "PASSWORD_TEAM_FULL",
                                "A " + (preferred == 1 ? lobby.team1Name : lobby.team2Name) + " já está completa (2/2).",
                                null
                        );
                    }
                    existing.teamNumber = preferred;
                }
            } else {
                if (lobby.players.size() >= MAX_LOBBY_PLAYERS) {
                    throw ApiException.conflict(
                            "PASSWORD_LOBBY_FULL",
                            "A sala já fechou! Todos os 4 participantes (2 duplas) já entraram.",
                            null
                    );
                }
                int assignedTeam;
                if (preferred != null && lobby.countTeam(preferred) < 2) {
                    assignedTeam = preferred;
                } else {
                    assignedTeam = lobby.countTeam(1) < 2 ? 1 : 2;
                }
                lobby.players.put(userId, new LobbyPlayer(userId, actor.getUser().getDisplayName(), assignedTeam));
            }
            view = lobby.toView();
        }

        publishLobbyUpdate(groupId, actor.getUser().getDisplayName(),
                actor.getUser().getDisplayName() + " entrou na sala de Password (" + view.players().size() + "/4).", view);
        publishLobbyAnnouncement(groupId, actor.getUser().getDisplayName(), view);
        return view;
    }

    public PasswordLobbyView leaveLobby(Long groupId, Long userId) {
        GroupMember actor = authorizationService.requireMembership(groupId, userId);
        PasswordLobbySession lobby = lobbies.get(groupId);
        if (lobby == null) {
            return emptyLobbyView(groupId);
        }

        PasswordLobbyView view;
        boolean closed = false;
        synchronized (lobby) {
            lobby.players.remove(userId);
            if (lobby.players.isEmpty()) {
                lobby.open = false;
                closed = true;
            } else if (Objects.equals(lobby.hostUserId, userId)) {
                LobbyPlayer nextHost = lobby.players.values().iterator().next();
                lobby.hostUserId = nextHost.userId;
                lobby.hostDisplayName = nextHost.displayName;
            }
            view = lobby.toView();
        }
        if (closed) {
            lobbies.remove(groupId);
        }

        publishLobbyUpdate(groupId, actor.getUser().getDisplayName(),
                actor.getUser().getDisplayName() + " saiu da sala de Password.", view);
        publishLobbyAnnouncement(groupId, actor.getUser().getDisplayName(), view);
        return view;
    }

    public PasswordLobbyView cancelLobby(Long groupId, Long userId) {
        GroupMember actor = authorizationService.requireMembership(groupId, userId);
        PasswordLobbySession lobby = lobbies.remove(groupId);
        if (lobby != null) {
            boolean allowed = Objects.equals(lobby.hostUserId, userId) || actor.getRole() == GroupRole.ADMIN;
            if (!allowed) {
                lobbies.put(groupId, lobby);
                throw ApiException.forbidden("Apenas quem abriu a sala ou um administrador pode cancelá-la.");
            }
        }
        PasswordLobbyView empty = emptyLobbyView(groupId);
        publishLobbyUpdate(groupId, actor.getUser().getDisplayName(),
                actor.getUser().getDisplayName() + " cancelou a sala de Password.", empty);
        publishLobbyAnnouncement(groupId, actor.getUser().getDisplayName(), empty);
        return empty;
    }

    @Transactional
    public PasswordPublicStateResponse startMatchFromLobby(Long groupId, Long userId) {
        GroupMember actor = authorizationService.requireMembership(groupId, userId);
        PasswordLobbySession lobby = lobbies.get(groupId);
        if (lobby == null || !lobby.open) {
            throw ApiException.badRequest("PASSWORD_LOBBY_CLOSED", "Abra uma sala de Password antes de iniciar.");
        }

        CreatePasswordMatchRequest createRequest;
        synchronized (lobby) {
            boolean allowed = Objects.equals(lobby.hostUserId, userId) || actor.getRole() == GroupRole.ADMIN;
            if (!allowed) {
                throw ApiException.forbidden("Apenas quem abriu a sala ou um administrador pode iniciar a partida.");
            }
            List<Long> t1 = lobby.players.values().stream().filter(p -> p.teamNumber == 1).map(p -> p.userId).toList();
            List<Long> t2 = lobby.players.values().stream().filter(p -> p.teamNumber == 2).map(p -> p.userId).toList();
            if (t1.size() != 2 || t2.size() != 2) {
                throw ApiException.badRequest(
                        "PASSWORD_LOBBY_INCOMPLETE",
                        "Aguarde os 4 participantes entrarem (2 em cada dupla) para iniciar a partida."
                );
            }
            createRequest = new CreatePasswordMatchRequest(
                    lobby.team1Name,
                    t1,
                    lobby.team2Name,
                    t2,
                    lobby.cardsPerTeam,
                    lobby.startingTeamNumber
            );
        }

        PasswordPublicStateResponse started = createMatch(groupId, userId, createRequest);
        lobbies.remove(groupId);
        publishLobbyAnnouncement(groupId, actor.getUser().getDisplayName(), emptyLobbyView(groupId));
        return started;
    }

    @Transactional(readOnly = true)
    public PasswordPublicStateResponse getMatchById(Long groupId, Long matchId, Long userId) {
        authorizationService.requireMembership(groupId, userId);
        PasswordMatch match = matchRepository.findByIdAndGroupId(matchId, groupId)
                .orElseThrow(() -> ApiException.notFound("Partida de Password não encontrada neste grupo."));
        return buildPublicState(match);
    }

    @Transactional
    public PasswordPublicStateResponse createMatch(Long groupId, Long userId, CreatePasswordMatchRequest request) {
        GroupMember actor = authorizationService.requireMembership(groupId, userId);
        activeGameService.assertNoOtherActiveGame(groupId, "PASSWORD");
        KaraokeGroup group = groupRepository.findById(groupId)
                .orElseThrow(() -> ApiException.notFound("Grupo não encontrado."));

        if (matchRepository.findFirstByGroupIdAndStatusOrderByCreatedAtDesc(groupId, PasswordMatchStatus.IN_PROGRESS).isPresent()) {
            throw ApiException.conflict(
                    "PASSWORD_MATCH_IN_PROGRESS",
                    "Já existe uma partida de Password em andamento neste grupo. Encerre-a antes de iniciar outra.",
                    null
            );
        }

        List<Long> t1Ids = request.team1PlayerIds();
        List<Long> t2Ids = request.team2PlayerIds();
        Set<Long> uniqueIds = new LinkedHashSet<>();
        uniqueIds.addAll(t1Ids);
        uniqueIds.addAll(t2Ids);
        if (uniqueIds.size() != 4) {
            throw ApiException.badRequest(
                    "INVALID_TEAMS",
                    "Selecione exatamente 4 participantes diferentes do grupo (2 em cada dupla)."
            );
        }

        Map<Long, User> usersById = new HashMap<>();
        for (Long pid : uniqueIds) {
            GroupMember gm = groupMemberRepository.findActiveMembership(groupId, pid)
                    .orElseThrow(() -> ApiException.badRequest(
                            "INVALID_PLAYER",
                            "Todos os jogadores selecionados devem ser participantes ativos deste grupo."
                    ));
            usersById.put(pid, gm.getUser());
        }

        int cardsPerTeam = request.cardsPerTeam() != null ? request.cardsPerTeam() : 3;
        int startingTeam = request.startingTeamNumber() != null ? request.startingTeamNumber() : 1;

        PasswordMatch match = new PasswordMatch();
        match.setGroup(group);
        match.setStatus(PasswordMatchStatus.IN_PROGRESS);
        match.setCardsPerTeam(cardsPerTeam);
        match.setStartingTeamNumber(startingTeam);
        match.setActiveTeamNumber(startingTeam);
        match.setCurrentTurnNumber(0);
        match.setCreatedBy(actor.getUser());
        match = matchRepository.save(match);

        PasswordTeam team1 = createTeam(match, 1, request.team1Name().trim());
        PasswordTeam team2 = createTeam(match, 2, request.team2Name().trim());

        createPlayer(match, team1, usersById.get(t1Ids.get(0)), 0);
        createPlayer(match, team1, usersById.get(t1Ids.get(1)), 1);
        createPlayer(match, team2, usersById.get(t2Ids.get(0)), 0);
        createPlayer(match, team2, usersById.get(t2Ids.get(1)), 1);

        PasswordTeam firstTeam = startingTeam == 1 ? team1 : team2;
        dealTurnInternal(match, firstTeam, actor.getUser());

        auditLogService.record(
                group,
                actor.getUser(),
                AuditAction.PASSWORD_GAME_STARTED,
                actor.getUser().getDisplayName() + " iniciou uma partida de Password (" + team1.getName() + " vs " + team2.getName() + ").",
                cardsPerTeam + " carta(s) por dupla.",
                null,
                Map.of("matchId", match.getId(), "team1", team1.getName(), "team2", team2.getName(), "cardsPerTeam", cardsPerTeam)
        );

        PasswordPublicStateResponse state = buildPublicState(match);
        publishPasswordEvent("PASSWORD_GAME_STARTED", groupId, match.getId(), actor.getUser().getDisplayName(),
                "Partida de Password iniciada!", state);
        return state;
    }

    @Transactional
    public PasswordSecretCardResponse confirmClueGiverReady(Long groupId, Long matchId, Long turnId, Long userId) {
        GroupMember actor = authorizationService.requireMembership(groupId, userId);
        PasswordMatch match = lockMatch(groupId, matchId);

        if (match.getStatus() != PasswordMatchStatus.IN_PROGRESS) {
            throw ApiException.badRequest("MATCH_FINISHED", "Esta partida já foi encerrada.");
        }

        PasswordTurn turn = turnRepository.findByIdAndMatchId(turnId, matchId)
                .orElseThrow(() -> ApiException.notFound("Rodada não encontrada."));

        if (!turn.getClueGiver().getId().equals(userId)) {
            throw ApiException.forbidden("Apenas " + turn.getClueGiver().getDisplayName() + " pode revelar e conduzir esta carta.");
        }

        if (turn.getStatus() == PasswordTurnStatus.COMPLETED) {
            throw ApiException.badRequest("TURN_COMPLETED", "Esta carta já foi concluída.");
        }

        if (!turn.isClueGiverReady()) {
            turn.setClueGiverReady(true);
            turn.setStatus(PasswordTurnStatus.ACTIVE);
            turn.setStartedAt(Instant.now());
            turnRepository.save(turn);

            PasswordPublicStateResponse publicState = buildPublicState(match);
            publishPasswordEvent("PASSWORD_TURN_STARTED", groupId, matchId, actor.getUser().getDisplayName(),
                    actor.getUser().getDisplayName() + " revelou a carta da " + turn.getTeam().getName() + ".", publicState);
        }

        return buildSecretCard(match, turn);
    }

    /**
     * Endpoint privado protegido por autorização no backend:
     * APENAS o integrante responsável pelas dicas da rodada pode visualizar as 4 palavras secretas.
     */
    @Transactional(readOnly = true)
    public PasswordSecretCardResponse getSecretCard(Long groupId, Long matchId, Long turnId, Long userId) {
        authorizationService.requireMembership(groupId, userId);
        PasswordMatch match = matchRepository.findByIdAndGroupId(matchId, groupId)
                .orElseThrow(() -> ApiException.notFound("Partida não encontrada neste grupo."));
        PasswordTurn turn = turnRepository.findByIdAndMatchId(turnId, matchId)
                .orElseThrow(() -> ApiException.notFound("Rodada não encontrada."));

        if (!turn.getClueGiver().getId().equals(userId)) {
            throw ApiException.forbidden("Apenas o integrante responsável pelas dicas desta rodada pode ver as palavras secretas.");
        }
        if (!turn.isClueGiverReady()) {
            throw ApiException.badRequest("CLUE_GIVER_NOT_READY", "Confirme que está pronto antes de visualizar a carta secreta.");
        }

        return buildSecretCard(match, turn);
    }

    @Transactional
    public PasswordPublicStateResponse markWordCorrect(Long groupId, Long matchId, Long turnId, Long wordId, Long userId) {
        GroupMember actor = authorizationService.requireMembership(groupId, userId);
        PasswordMatch match = lockMatch(groupId, matchId);

        if (match.getStatus() != PasswordMatchStatus.IN_PROGRESS) {
            throw ApiException.badRequest("MATCH_FINISHED", "Esta partida já foi encerrada.");
        }

        PasswordTurn turn = turnRepository.findByIdAndMatchId(turnId, matchId)
                .orElseThrow(() -> ApiException.notFound("Rodada não encontrada."));

        if (!turn.getClueGiver().getId().equals(userId)) {
            throw ApiException.forbidden("Apenas o integrante responsável pelas dicas pode marcar acertos nesta carta.");
        }
        if (turn.getStatus() != PasswordTurnStatus.ACTIVE || !turn.isClueGiverReady()) {
            throw ApiException.badRequest("TURN_NOT_ACTIVE", "A carta precisa estar ativa para marcar palavras.");
        }

        PasswordCardWord word = wordRepository.findByIdAndTurnId(wordId, turnId)
                .orElseThrow(() -> ApiException.notFound("Palavra não encontrada nesta carta."));

        if (word.getStatus() == PasswordWordStatus.CORRECT) {
            throw ApiException.conflict("WORD_ALREADY_CORRECT", "Esta palavra já foi marcada como acertada.", null);
        }
        if (word.getStatus() == PasswordWordStatus.SKIPPED) {
            throw ApiException.badRequest("WORD_SKIPPED", "Esta palavra já foi pulada.");
        }

        word.setStatus(PasswordWordStatus.CORRECT);
        wordRepository.save(word);

        PasswordTeam team = turn.getTeam();

        PasswordScoreEvent scoreEvent = new PasswordScoreEvent();
        scoreEvent.setMatch(match);
        scoreEvent.setTurn(turn);
        scoreEvent.setWord(word);
        scoreEvent.setTeam(team);
        scoreEvent.setEventType(PasswordScoreEventType.POINT_AWARDED);
        scoreEvent.setPointsDelta(1);
        scoreEvent.setActor(actor.getUser());
        scoreEvent.setReversed(false);
        scoreEventRepository.saveAndFlush(scoreEvent);

        int updatedScore = scoreEventRepository.sumPointsByTeamId(team.getId());
        team.setScore(Math.max(0, updatedScore));
        teamRepository.save(team);

        auditLogService.record(
                match.getGroup(),
                actor.getUser(),
                AuditAction.PASSWORD_WORD_CORRECT,
                actor.getUser().getDisplayName() + " marcou \"" + word.getWordText() + "\" como correta.",
                team.getName() + " recebeu +1 ponto (total: " + team.getScore() + ").",
                null,
                Map.of("matchId", matchId, "teamId", team.getId(), "wordId", word.getId(), "pointsDelta", 1, "newScore", team.getScore())
        );

        PasswordPublicStateResponse state = buildPublicState(match);
        publishPasswordEvent("PASSWORD_WORD_CORRECT", groupId, matchId, actor.getUser().getDisplayName(),
                actor.getUser().getDisplayName() + " marcou \"" + word.getWordText() + "\" (+1 pt para " + team.getName() + ").", state);
        return state;
    }

    @Transactional
    public PasswordPublicStateResponse skipWord(Long groupId, Long matchId, Long turnId, Long wordId, Long userId) {
        GroupMember actor = authorizationService.requireMembership(groupId, userId);
        PasswordMatch match = lockMatch(groupId, matchId);

        if (match.getStatus() != PasswordMatchStatus.IN_PROGRESS) {
            throw ApiException.badRequest("MATCH_FINISHED", "Esta partida já foi encerrada.");
        }

        PasswordTurn turn = turnRepository.findByIdAndMatchId(turnId, matchId)
                .orElseThrow(() -> ApiException.notFound("Rodada não encontrada."));

        if (!turn.getClueGiver().getId().equals(userId)) {
            throw ApiException.forbidden("Apenas o integrante responsável pelas dicas pode pular palavras nesta carta.");
        }
        if (turn.getStatus() != PasswordTurnStatus.ACTIVE || !turn.isClueGiverReady()) {
            throw ApiException.badRequest("TURN_NOT_ACTIVE", "A carta precisa estar ativa para pular palavras.");
        }

        PasswordCardWord word = wordRepository.findByIdAndTurnId(wordId, turnId)
                .orElseThrow(() -> ApiException.notFound("Palavra não encontrada nesta carta."));

        if (word.getStatus() == PasswordWordStatus.CORRECT) {
            throw ApiException.badRequest("WORD_ALREADY_CORRECT", "Palavras já acertadas não podem ser puladas. Use Reverter ponto.");
        }
        if (word.getStatus() == PasswordWordStatus.SKIPPED) {
            return buildPublicState(match);
        }

        word.setStatus(PasswordWordStatus.SKIPPED);
        wordRepository.save(word);

        auditLogService.record(
                match.getGroup(),
                actor.getUser(),
                AuditAction.PASSWORD_WORD_SKIPPED,
                actor.getUser().getDisplayName() + " pulou uma palavra da carta da " + turn.getTeam().getName() + ".",
                "Sem pontuação.",
                null,
                Map.of("matchId", matchId, "turnId", turnId, "wordOrder", word.getWordOrder())
        );

        PasswordPublicStateResponse state = buildPublicState(match);
        publishPasswordEvent("PASSWORD_WORD_SKIPPED", groupId, matchId, actor.getUser().getDisplayName(),
                actor.getUser().getDisplayName() + " pulou uma palavra.", state);
        return state;
    }

    @Transactional
    public PasswordPublicStateResponse completeTurn(Long groupId, Long matchId, Long turnId, Long userId) {
        GroupMember actor = authorizationService.requireMembership(groupId, userId);
        PasswordMatch match = lockMatch(groupId, matchId);

        if (match.getStatus() != PasswordMatchStatus.IN_PROGRESS) {
            throw ApiException.badRequest("MATCH_FINISHED", "Esta partida já foi encerrada.");
        }

        PasswordTurn turn = turnRepository.findByIdAndMatchId(turnId, matchId)
                .orElseThrow(() -> ApiException.notFound("Rodada não encontrada."));

        boolean allowed = turn.getClueGiver().getId().equals(userId) || actor.getRole() == GroupRole.ADMIN;
        if (!allowed) {
            throw ApiException.forbidden("Apenas o integrante da vez ou um administrador pode concluir a carta.");
        }

        if (turn.getStatus() == PasswordTurnStatus.COMPLETED) {
            return buildPublicState(match);
        }

        List<PasswordCardWord> words = wordRepository.findByTurnIdOrderByWordOrderAsc(turnId);
        int correctCount = 0;
        for (PasswordCardWord w : words) {
            if (w.getStatus() == PasswordWordStatus.PENDING || w.getStatus() == PasswordWordStatus.REVERSED) {
                w.setStatus(PasswordWordStatus.SKIPPED);
            } else if (w.getStatus() == PasswordWordStatus.CORRECT) {
                correctCount++;
            }
        }
        wordRepository.saveAll(words);

        turn.setStatus(PasswordTurnStatus.COMPLETED);
        turn.setCompletedAt(Instant.now());
        turnRepository.save(turn);

        recalculateTeamCardsCompleted(match);

        auditLogService.record(
                match.getGroup(),
                actor.getUser(),
                AuditAction.PASSWORD_CARD_COMPLETED,
                actor.getUser().getDisplayName() + " concluiu uma carta da " + turn.getTeam().getName() + ".",
                turn.getTeam().getName() + " acertou " + correctCount + " de 4 palavras.",
                null,
                Map.of("matchId", matchId, "turnId", turnId, "correctCount", correctCount)
        );

        List<PasswordTeam> teams = teamRepository.findByMatchIdOrderByTeamNumberAsc(matchId);
        boolean allCardsDone = teams.stream().allMatch(t -> t.getCardsCompleted() >= match.getCardsPerTeam());
        if (allCardsDone) {
            finalizeMatchInternal(match, teams, actor.getUser());
            PasswordPublicStateResponse state = buildPublicState(match);
            publishPasswordEvent("PASSWORD_GAME_FINISHED", groupId, matchId, actor.getUser().getDisplayName(),
                    "Partida de Password finalizada!", state);
            return state;
        }

        PasswordPublicStateResponse state = buildPublicState(match);
        publishPasswordEvent("PASSWORD_CARD_COMPLETED", groupId, matchId, actor.getUser().getDisplayName(),
                turn.getTeam().getName() + " concluiu a carta (" + correctCount + "/4).", state);
        return state;
    }

    @Transactional
    public PasswordPublicStateResponse startNextTurn(Long groupId, Long matchId, Long userId) {
        GroupMember actor = authorizationService.requireMembership(groupId, userId);
        PasswordMatch match = lockMatch(groupId, matchId);

        if (match.getStatus() != PasswordMatchStatus.IN_PROGRESS) {
            throw ApiException.badRequest("MATCH_FINISHED", "Esta partida já foi encerrada.");
        }

        List<PasswordTurn> allTurns = turnRepository.findByMatchIdOrderByTurnNumberAsc(matchId);
        boolean hasOpenTurn = allTurns.stream().anyMatch(t -> t.getStatus() != PasswordTurnStatus.COMPLETED);
        if (hasOpenTurn) {
            throw ApiException.badRequest(
                    "TURN_STILL_OPEN",
                    "Conclua a carta atual (ou a palavra revertida) antes de passar para a próxima dupla."
            );
        }

        List<PasswordTeam> teams = teamRepository.findByMatchIdOrderByTeamNumberAsc(matchId);
        PasswordTeam team1 = teams.get(0);
        PasswordTeam team2 = teams.get(1);

        if (team1.getCardsCompleted() >= match.getCardsPerTeam() && team2.getCardsCompleted() >= match.getCardsPerTeam()) {
            finalizeMatchInternal(match, teams, actor.getUser());
            PasswordPublicStateResponse state = buildPublicState(match);
            publishPasswordEvent("PASSWORD_GAME_FINISHED", groupId, matchId, actor.getUser().getDisplayName(),
                    "Partida de Password finalizada!", state);
            return state;
        }

        PasswordTeam nextTeam;
        int otherNumber = match.getActiveTeamNumber() == 1 ? 2 : 1;
        PasswordTeam candidate = otherNumber == 1 ? team1 : team2;
        if (candidate.getCardsCompleted() < match.getCardsPerTeam()) {
            nextTeam = candidate;
        } else {
            nextTeam = match.getActiveTeamNumber() == 1 ? team1 : team2;
        }

        match.setActiveTeamNumber(nextTeam.getTeamNumber());
        dealTurnInternal(match, nextTeam, actor.getUser());

        PasswordPublicStateResponse state = buildPublicState(match);
        publishPasswordEvent("PASSWORD_TURN_STARTED", groupId, matchId, actor.getUser().getDisplayName(),
                "Vez da " + nextTeam.getName() + "!", state);
        return state;
    }

    /**
     * FUNCIONALIDADE OBRIGATÓRIA: Reverter pontuação.
     * QUALQUER participante autenticado do grupo pode reverter uma marcação válida (sem exigir admin).
     */
    @Transactional
    public PasswordPublicStateResponse reverseScoreEvent(Long groupId, Long matchId, Long eventId, Long userId) {
        GroupMember actor = authorizationService.requireMembership(groupId, userId);
        PasswordMatch match = lockMatch(groupId, matchId);

        PasswordScoreEvent original = scoreEventRepository.findByIdAndMatchId(eventId, matchId)
                .orElseThrow(() -> ApiException.notFound("Evento de pontuação não encontrado."));

        if (original.getEventType() != PasswordScoreEventType.POINT_AWARDED) {
            throw ApiException.badRequest("CANNOT_REVERSE_EVENT", "Apenas eventos de pontuação positiva podem ser revertidos.");
        }
        if (original.isReversed()) {
            throw ApiException.conflict("EVENT_ALREADY_REVERSED", "Esta pontuação já foi revertida anteriormente.", null);
        }

        Instant now = Instant.now();
        original.setReversed(true);
        original.setReversedBy(actor.getUser());
        original.setReversedAt(now);
        scoreEventRepository.save(original);

        PasswordScoreEvent reversal = new PasswordScoreEvent();
        reversal.setMatch(match);
        reversal.setTurn(original.getTurn());
        reversal.setWord(original.getWord());
        reversal.setTeam(original.getTeam());
        reversal.setEventType(PasswordScoreEventType.POINT_REVERSED);
        reversal.setPointsDelta(-1);
        reversal.setActor(actor.getUser());
        reversal.setReversesEventId(original.getId());
        reversal.setReversed(false);
        scoreEventRepository.saveAndFlush(reversal);

        // Recalculate team score strictly from events
        PasswordTeam team = original.getTeam();
        int updatedScore = scoreEventRepository.sumPointsByTeamId(team.getId());
        team.setScore(Math.max(0, updatedScore));
        teamRepository.save(team);

        // Return word to REVERSED (available for re-attempt!)
        PasswordCardWord word = original.getWord();
        word.setStatus(PasswordWordStatus.REVERSED);
        wordRepository.save(word);

        // If the card/turn was already completed, reopen it so the team can resolve the correction!
        PasswordTurn turn = original.getTurn();
        if (turn.getStatus() == PasswordTurnStatus.COMPLETED) {
            turn.setStatus(PasswordTurnStatus.ACTIVE);
            turn.setCompletedAt(null);
            turn.setClueGiverReady(true);
            turnRepository.save(turn);
            match.setActiveTeamNumber(team.getTeamNumber());
            if (match.getStatus() == PasswordMatchStatus.FINISHED) {
                match.setStatus(PasswordMatchStatus.IN_PROGRESS);
                match.setFinishedAt(null);
                match.setWinnerTeamId(null);
                match.setTie(false);
            }
            matchRepository.save(match);
            recalculateTeamCardsCompleted(match);
        }

        auditLogService.record(
                match.getGroup(),
                actor.getUser(),
                AuditAction.PASSWORD_POINT_REVERSED,
                actor.getUser().getDisplayName() + " reverteu o ponto de \"" + word.getWordText() + "\".",
                team.getName() + " perdeu 1 ponto (marcação original de " + original.getActor().getDisplayName() + ").",
                Map.of("originalEventId", original.getId(), "originalActor", original.getActor().getDisplayName()),
                Map.of("reversalEventId", reversal.getId(), "reversedBy", actor.getUser().getDisplayName(), "newScore", team.getScore())
        );

        PasswordPublicStateResponse state = buildPublicState(match);
        publishPasswordEvent("PASSWORD_WORD_REVERTED", groupId, matchId, actor.getUser().getDisplayName(),
                actor.getUser().getDisplayName() + " reverteu o ponto de \"" + word.getWordText() + "\" (" + team.getName() + " -1 pt).", state);
        return state;
    }

    @Transactional
    public PasswordPublicStateResponse finishMatch(Long groupId, Long matchId, Long userId) {
        GroupMember actor = authorizationService.requireMembership(groupId, userId);
        PasswordMatch match = lockMatch(groupId, matchId);

        boolean allowed = actor.getRole() == GroupRole.ADMIN || match.getCreatedBy().getId().equals(userId);
        if (!allowed) {
            throw ApiException.forbidden("Apenas o administrador ou quem criou a partida pode encerrá-la.");
        }

        if (match.getStatus() == PasswordMatchStatus.FINISHED) {
            return buildPublicState(match);
        }

        List<PasswordTeam> teams = teamRepository.findByMatchIdOrderByTeamNumberAsc(matchId);
        finalizeMatchInternal(match, teams, actor.getUser());

        PasswordPublicStateResponse state = buildPublicState(match);
        publishPasswordEvent("PASSWORD_GAME_FINISHED", groupId, matchId, actor.getUser().getDisplayName(),
                actor.getUser().getDisplayName() + " encerrou a partida de Password.", state);
        return state;
    }

    private PasswordMatch lockMatch(Long groupId, Long matchId) {
        return matchRepository.findByIdAndGroupIdForUpdate(matchId, groupId)
                .orElseThrow(() -> ApiException.notFound("Partida de Password não encontrada neste grupo."));
    }

    private PasswordTeam createTeam(PasswordMatch match, int teamNumber, String name) {
        PasswordTeam team = new PasswordTeam();
        team.setMatch(match);
        team.setTeamNumber(teamNumber);
        team.setName(name.isBlank() ? "Dupla " + teamNumber : name);
        team.setScore(0);
        team.setCardsCompleted(0);
        team.setNextClueGiverIndex(0);
        return teamRepository.save(team);
    }

    private void createPlayer(PasswordMatch match, PasswordTeam team, User user, int order) {
        PasswordPlayer p = new PasswordPlayer();
        p.setMatch(match);
        p.setTeam(team);
        p.setUser(user);
        p.setPlayerOrder(order);
        playerRepository.save(p);
    }

    private PasswordTurn dealTurnInternal(PasswordMatch match, PasswordTeam team, User actor) {
        List<PasswordTurn> existingTurns = turnRepository.findByMatchIdOrderByTurnNumberAsc(match.getId());
        Set<Integer> usedIndexes = existingTurns.stream()
                .map(PasswordTurn::getCardCatalogIndex)
                .collect(Collectors.toSet());

        PasswordCardCatalog.CatalogCard card = cardCatalog.drawRandomCard(usedIndexes);

        List<PasswordPlayer> teamPlayers = playerRepository.findByTeamIdOrderByPlayerOrderAsc(team.getId());
        int clueIdx = team.getNextClueGiverIndex() % 2;
        int guesserIdx = (clueIdx + 1) % 2;
        User clueGiver = teamPlayers.get(clueIdx).getUser();
        User guesser = teamPlayers.get(guesserIdx).getUser();

        team.setNextClueGiverIndex((clueIdx + 1) % 2);
        teamRepository.save(team);

        int nextTurnNumber = existingTurns.size() + 1;
        match.setCurrentTurnNumber(nextTurnNumber);
        matchRepository.save(match);

        PasswordTurn turn = new PasswordTurn();
        turn.setMatch(match);
        turn.setTeam(team);
        turn.setTurnNumber(nextTurnNumber);
        turn.setCardCatalogIndex(card.index());
        turn.setClueGiver(clueGiver);
        turn.setGuesser(guesser);
        turn.setClueGiverReady(false);
        turn.setStatus(PasswordTurnStatus.AWAITING_READY);
        turn = turnRepository.save(turn);

        for (int i = 0; i < card.words().size(); i++) {
            PasswordCardWord word = new PasswordCardWord();
            word.setTurn(turn);
            word.setWordOrder(i + 1);
            word.setWordText(card.words().get(i));
            word.setStatus(PasswordWordStatus.PENDING);
            wordRepository.save(word);
        }

        auditLogService.record(
                match.getGroup(),
                actor,
                AuditAction.PASSWORD_CARD_DEALT,
                "Carta #" + nextTurnNumber + " distribuída para " + team.getName() + ".",
                "Dicas com " + clueGiver.getDisplayName() + " para " + guesser.getDisplayName() + ".",
                null,
                Map.of("matchId", match.getId(), "turnNumber", nextTurnNumber, "teamId", team.getId())
        );

        return turn;
    }

    private void recalculateTeamCardsCompleted(PasswordMatch match) {
        List<PasswordTeam> teams = teamRepository.findByMatchIdOrderByTeamNumberAsc(match.getId());
        List<PasswordTurn> turns = turnRepository.findByMatchIdOrderByTurnNumberAsc(match.getId());
        for (PasswordTeam team : teams) {
            int completed = (int) turns.stream()
                    .filter(t -> t.getTeam().getId().equals(team.getId()) && t.getStatus() == PasswordTurnStatus.COMPLETED)
                    .count();
            team.setCardsCompleted(completed);
            teamRepository.save(team);
        }
    }

    private void finalizeMatchInternal(PasswordMatch match, List<PasswordTeam> teams, User actor) {
        PasswordTeam t1 = teams.get(0);
        PasswordTeam t2 = teams.get(1);
        match.setStatus(PasswordMatchStatus.FINISHED);
        match.setFinishedAt(Instant.now());
        if (t1.getScore() == t2.getScore()) {
            match.setTie(true);
            match.setWinnerTeamId(null);
        } else if (t1.getScore() > t2.getScore()) {
            match.setTie(false);
            match.setWinnerTeamId(t1.getId());
        } else {
            match.setTie(false);
            match.setWinnerTeamId(t2.getId());
        }
        matchRepository.save(match);

        String resultSummary = match.isTie()
                ? "Empate (" + t1.getScore() + " x " + t2.getScore() + ")."
                : (t1.getScore() > t2.getScore() ? t1.getName() : t2.getName())
                + " venceu (" + t1.getScore() + " x " + t2.getScore() + ").";

        auditLogService.record(
                match.getGroup(),
                actor,
                AuditAction.PASSWORD_GAME_FINISHED,
                "Partida de Password finalizada: " + resultSummary,
                t1.getName() + ": " + t1.getScore() + " pts • " + t2.getName() + ": " + t2.getScore() + " pts.",
                null,
                Map.of("matchId", match.getId(), "team1Score", t1.getScore(), "team2Score", t2.getScore(), "tie", match.isTie())
        );
    }

    private PasswordSecretCardResponse buildSecretCard(PasswordMatch match, PasswordTurn turn) {
        List<PasswordCardWord> words = wordRepository.findByTurnIdOrderByWordOrderAsc(turn.getId());
        List<PasswordScoreEvent> events = scoreEventRepository.findByMatchIdOrderByCreatedAtDescIdDesc(match.getId());

        Map<Long, Long> activeScoreEventByWordId = new HashMap<>();
        for (PasswordScoreEvent ev : events) {
            if (ev.getEventType() == PasswordScoreEventType.POINT_AWARDED && !ev.isReversed()) {
                activeScoreEventByWordId.putIfAbsent(ev.getWord().getId(), ev.getId());
            }
        }

        List<PasswordSecretWordView> wordViews = words.stream()
                .map(w -> new PasswordSecretWordView(
                        w.getId(),
                        w.getWordOrder(),
                        w.getWordText(),
                        w.getStatus(),
                        activeScoreEventByWordId.get(w.getId())
                ))
                .toList();

        return new PasswordSecretCardResponse(
                match.getId(),
                turn.getId(),
                turn.getTurnNumber(),
                turn.getTeam().getId(),
                turn.getTeam().getTeamNumber(),
                turn.getTeam().getName(),
                turn.getClueGiver().getId(),
                turn.getClueGiver().getDisplayName(),
                turn.getGuesser().getId(),
                turn.getGuesser().getDisplayName(),
                turn.getStatus(),
                wordViews
        );
    }

    private PasswordPublicStateResponse buildPublicState(PasswordMatch match) {
        List<PasswordTeam> teams = teamRepository.findByMatchIdOrderByTeamNumberAsc(match.getId());
        List<PasswordPlayer> players = playerRepository.findByMatchIdOrderByTeamIdAscPlayerOrderAsc(match.getId());
        List<PasswordTurn> turns = turnRepository.findByMatchIdOrderByTurnNumberAsc(match.getId());
        List<PasswordScoreEvent> events = scoreEventRepository.findByMatchIdOrderByCreatedAtDescIdDesc(match.getId());

        Map<Long, List<PasswordPlayerView>> playersByTeam = new HashMap<>();
        for (PasswordPlayer p : players) {
            playersByTeam.computeIfAbsent(p.getTeam().getId(), k -> new ArrayList<>())
                    .add(new PasswordPlayerView(p.getUser().getId(), p.getUser().getDisplayName(), p.getPlayerOrder()));
        }

        List<PasswordTeamView> teamViews = teams.stream()
                .map(t -> new PasswordTeamView(
                        t.getId(),
                        t.getTeamNumber(),
                        t.getName(),
                        t.getScore(),
                        t.getCardsCompleted(),
                        playersByTeam.getOrDefault(t.getId(), List.of())
                ))
                .toList();

        // Pick the open turn (if a reversal reopened an earlier turn, prioritize that!), else the latest turn
        PasswordTurn focusTurn = turns.stream()
                .filter(t -> t.getStatus() != PasswordTurnStatus.COMPLETED)
                .findFirst()
                .orElse(turns.isEmpty() ? null : turns.get(turns.size() - 1));

        Map<Long, Long> activeScoreEventByWordId = new HashMap<>();
        for (PasswordScoreEvent ev : events) {
            if (ev.getEventType() == PasswordScoreEventType.POINT_AWARDED && !ev.isReversed()) {
                activeScoreEventByWordId.putIfAbsent(ev.getWord().getId(), ev.getId());
            }
        }

        PasswordTurnPublicView currentTurnView = null;
        if (focusTurn != null) {
            List<PasswordCardWord> turnWords = wordRepository.findByTurnIdOrderByWordOrderAsc(focusTurn.getId());
            boolean revealAll = focusTurn.getStatus() == PasswordTurnStatus.COMPLETED;
            int correct = 0;
            int skipped = 0;
            int pending = 0;
            List<PasswordPublicWordView> publicWords = new ArrayList<>();
            for (PasswordCardWord w : turnWords) {
                if (w.getStatus() == PasswordWordStatus.CORRECT) correct++;
                else if (w.getStatus() == PasswordWordStatus.SKIPPED) skipped++;
                else pending++;

                // PRIVACY: Only expose wordText publicly if turn is COMPLETED or word was already marked CORRECT/REVERSED
                String visibleText = (revealAll
                        || w.getStatus() == PasswordWordStatus.CORRECT
                        || w.getStatus() == PasswordWordStatus.REVERSED)
                        ? w.getWordText()
                        : null;

                publicWords.add(new PasswordPublicWordView(
                        w.getId(),
                        w.getWordOrder(),
                        visibleText,
                        w.getStatus(),
                        activeScoreEventByWordId.get(w.getId())
                ));
            }

            currentTurnView = new PasswordTurnPublicView(
                    focusTurn.getId(),
                    focusTurn.getTurnNumber(),
                    focusTurn.getTeam().getId(),
                    focusTurn.getTeam().getTeamNumber(),
                    focusTurn.getTeam().getName(),
                    focusTurn.getClueGiver().getId(),
                    focusTurn.getClueGiver().getDisplayName(),
                    focusTurn.getGuesser().getId(),
                    focusTurn.getGuesser().getDisplayName(),
                    focusTurn.isClueGiverReady(),
                    focusTurn.getStatus(),
                    correct,
                    skipped,
                    pending,
                    focusTurn.getStartedAt(),
                    focusTurn.getCompletedAt(),
                    publicWords
            );
        }

        List<PasswordScoreEventView> eventViews = events.stream()
                .map(ev -> new PasswordScoreEventView(
                        ev.getId(),
                        ev.getTurn().getId(),
                        ev.getTurn().getTurnNumber(),
                        ev.getWord().getId(),
                        ev.getWord().getWordText(),
                        ev.getTeam().getId(),
                        ev.getTeam().getTeamNumber(),
                        ev.getTeam().getName(),
                        ev.getEventType(),
                        ev.getPointsDelta(),
                        ev.getActor().getId(),
                        ev.getActor().getDisplayName(),
                        ev.getReversesEventId(),
                        ev.isReversed(),
                        ev.getReversedBy() != null ? ev.getReversedBy().getId() : null,
                        ev.getReversedBy() != null ? ev.getReversedBy().getDisplayName() : null,
                        ev.getReversedAt(),
                        ev.getEventType() == PasswordScoreEventType.POINT_AWARDED && !ev.isReversed(),
                        ev.getCreatedAt()
                ))
                .toList();

        int totalTurnsCompleted = (int) turns.stream().filter(t -> t.getStatus() == PasswordTurnStatus.COMPLETED).count();
        int totalCorrect = (int) events.stream()
                .filter(e -> e.getEventType() == PasswordScoreEventType.POINT_AWARDED && !e.isReversed())
                .count();
        int totalReversals = (int) events.stream()
                .filter(e -> e.getEventType() == PasswordScoreEventType.POINT_REVERSED)
                .count();
        int totalSkipped = 0;
        for (PasswordTurn t : turns) {
            if (t.getStatus() == PasswordTurnStatus.COMPLETED) {
                totalSkipped += (int) wordRepository.findByTurnIdOrderByWordOrderAsc(t.getId()).stream()
                        .filter(w -> w.getStatus() == PasswordWordStatus.SKIPPED)
                        .count();
            }
        }

        String winnerName = null;
        if (match.getWinnerTeamId() != null) {
            winnerName = teams.stream()
                    .filter(t -> t.getId().equals(match.getWinnerTeamId()))
                    .map(PasswordTeam::getName)
                    .findFirst()
                    .orElse(null);
        }

        return new PasswordPublicStateResponse(
                match.getId(),
                match.getGroup().getId(),
                match.getStatus(),
                match.getCardsPerTeam(),
                match.getStartingTeamNumber(),
                match.getActiveTeamNumber(),
                match.getCurrentTurnNumber(),
                match.getWinnerTeamId(),
                winnerName,
                match.isTie(),
                match.getCreatedAt(),
                match.getFinishedAt(),
                teamViews,
                currentTurnView,
                eventViews,
                new PasswordMatchStatsView(totalTurnsCompleted, totalCorrect, totalSkipped, totalReversals)
        );
    }

    private void publishPasswordEvent(
            String type,
            Long groupId,
            Long matchId,
            String actorName,
            String message,
            PasswordPublicStateResponse state
    ) {
        realtimeEventService.publishPasswordEventAfterCommit(
                groupId,
                PasswordRealtimeEvent.of(type, groupId, matchId, actorName, message, state)
        );
    }

    private void publishLobbyUpdate(Long groupId, String actorName, String message, PasswordLobbyView lobby) {
        realtimeEventService.publishPasswordEventAfterCommit(
                groupId,
                PasswordRealtimeEvent.ofLobby("PASSWORD_LOBBY_UPDATED", groupId, actorName, message, lobby)
        );
    }

    private void publishLobbyAnnouncement(Long groupId, String actorName, PasswordLobbyView lobby) {
        boolean showInvite = lobby.open() && !lobby.full();
        GameLobbyAnnouncement announcement = new GameLobbyAnnouncement(
                "PASSWORD",
                showInvite,
                lobby.hostDisplayName(),
                lobby.players().size(),
                MAX_LOBBY_PLAYERS,
                showInvite
                        ? lobby.hostDisplayName() + " abriu uma sala de Password (" + lobby.players().size() + "/4 jogadores)"
                        : ""
        );
        realtimeEventService.publishAfterCommit(
                groupId,
                RealtimeEvent.of("GAME_LOBBY_ANNOUNCEMENT", groupId, 0L, actorName, announcement.message(), announcement)
        );
    }

    private PasswordLobbyView emptyLobbyView(Long groupId) {
        return new PasswordLobbyView(groupId, false, false, null, null, "Dupla 1", "Dupla 2", 3, 1, MAX_LOBBY_PLAYERS, List.of());
    }

    private static final class LobbyPlayer {
        final Long userId;
        final String displayName;
        int teamNumber;

        LobbyPlayer(Long userId, String displayName, int teamNumber) {
            this.userId = userId;
            this.displayName = displayName;
            this.teamNumber = teamNumber;
        }
    }

    private static final class PasswordLobbySession {
        final Long groupId;
        boolean open = false;
        Long hostUserId;
        String hostDisplayName;
        String team1Name = "Dupla 1";
        String team2Name = "Dupla 2";
        int cardsPerTeam = 3;
        int startingTeamNumber = 1;
        final LinkedHashMap<Long, LobbyPlayer> players = new LinkedHashMap<>();

        PasswordLobbySession(Long groupId) {
            this.groupId = groupId;
        }

        void open(Long hostId, String hostName, String t1, String t2, int cards, int starting) {
            this.open = true;
            this.hostUserId = hostId;
            this.hostDisplayName = hostName;
            this.team1Name = t1;
            this.team2Name = t2;
            this.cardsPerTeam = cards;
            this.startingTeamNumber = starting;
            this.players.clear();
            this.players.put(hostId, new LobbyPlayer(hostId, hostName, 1));
        }

        long countTeam(int teamNumber) {
            return players.values().stream().filter(p -> p.teamNumber == teamNumber).count();
        }

        PasswordLobbyView toView() {
            List<PasswordLobbyPlayerView> list = players.values().stream()
                    .map(p -> new PasswordLobbyPlayerView(p.userId, p.displayName, p.teamNumber, Objects.equals(p.userId, hostUserId)))
                    .toList();
            return new PasswordLobbyView(
                    groupId,
                    open,
                    open && players.size() >= MAX_LOBBY_PLAYERS,
                    hostUserId,
                    hostDisplayName,
                    team1Name,
                    team2Name,
                    cardsPerTeam,
                    startingTeamNumber,
                    MAX_LOBBY_PLAYERS,
                    list
            );
        }
    }
}
