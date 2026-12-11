package com.kanto.service;

import com.kanto.domain.GroupMember;
import com.kanto.domain.GroupRole;
import com.kanto.dto.GarticDtos.*;
import com.kanto.dto.PasswordDtos.GameLobbyAnnouncement;
import com.kanto.dto.RealtimeEvent;
import com.kanto.exception.ApiException;
import com.kanto.security.GroupAuthorizationService;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ThreadLocalRandom;

/**
 * Motor em tempo real do KANTO Gartic (Desenhe & Adivinhe na TV).
 * 100% isolado da fila musical, do player e do banco de dados.
 */
@Service
public class GarticGameService {

    private static final int DEFAULT_TOTAL_ROUNDS = 3;
    private static final int DEFAULT_ROUND_SECONDS = 80;
    private static final long ROUND_END_PAUSE_MS = 6_000L;
    private static final int MAX_STROKES_PER_ROUND = 400;
    private static final int MAX_GUESS_HISTORY = 45;

    private final GroupAuthorizationService authorizationService;
    private final GarticWordBank wordBank;
    private final RealtimeEventService realtimeEventService;
    private final ActiveGameService activeGameService;

    private final ConcurrentHashMap<Long, MatchSession> sessions = new ConcurrentHashMap<>();

    public GarticGameService(
            GroupAuthorizationService authorizationService,
            GarticWordBank wordBank,
            RealtimeEventService realtimeEventService,
            ActiveGameService activeGameService
    ) {
        this.authorizationService = authorizationService;
        this.wordBank = wordBank;
        this.realtimeEventService = realtimeEventService;
        this.activeGameService = activeGameService;
    }

    public boolean hasActiveSession(Long groupId) {
        MatchSession session = sessions.get(groupId);
        if (session == null) return false;
        synchronized (session) {
            return session.status != GarticStatus.IDLE && session.status != GarticStatus.FINISHED;
        }
    }

    public GarticStateView getState(Long groupId, Long userId) {
        authorizationService.requireMembership(groupId, userId);
        MatchSession session = sessions.get(groupId);
        if (session == null) {
            return emptyIdleState(groupId);
        }
        synchronized (session) {
            return session.toViewFor(userId);
        }
    }

    public GarticStateView createOrJoin(Long groupId, Long userId) {
        GroupMember member = authorizationService.requireMembership(groupId, userId);
        String displayName = member.getUser().getDisplayName();

        MatchSession session = sessions.computeIfAbsent(groupId, MatchSession::new);
        GarticStateView publicView;
        GarticStateView userView;
        synchronized (session) {
            if (session.status == GarticStatus.IDLE || session.status == GarticStatus.FINISHED) {
                activeGameService.assertNoOtherActiveGame(groupId, "GARTIC");
                session.resetToLobby(userId, displayName);
            } else {
                boolean added = session.addPlayerIfAbsent(userId, displayName);
                if (added) {
                    session.addSystemMessage(displayName + " entrou na partida!");
                }
            }
            publicView = session.toPublicView();
            userView = session.toViewFor(userId);
        }
        realtimeEventService.publishGarticEvent(groupId, GarticRealtimeEvent.stateUpdated(groupId, publicView));
        publishGarticLobbyAnnouncement(groupId, displayName, publicView);
        return userView;
    }

    public GarticStateView leave(Long groupId, Long userId) {
        authorizationService.requireMembership(groupId, userId);
        MatchSession session = sessions.get(groupId);
        if (session == null) {
            return emptyIdleState(groupId);
        }
        GarticStateView publicView;
        synchronized (session) {
            PlayerState removed = session.players.remove(userId);
            if (removed == null) {
                return session.toViewFor(userId);
            }
            session.turnOrder.remove(userId);
            session.addSystemMessage(removed.displayName + " saiu da partida.");

            if (session.players.isEmpty()) {
                session.status = GarticStatus.IDLE;
                session.hostUserId = null;
                session.drawerUserId = null;
                session.roundEndsAtEpochMs = null;
                session.strokes.clear();
            } else {
                if (Objects.equals(session.hostUserId, userId)) {
                    session.hostUserId = session.players.keySet().iterator().next();
                }
                if (session.status == GarticStatus.DRAWING && Objects.equals(session.drawerUserId, userId)) {
                    finishRoundInternal(session, "O desenhista saiu da rodada.");
                } else if (session.status == GarticStatus.DRAWING && allGuessersSolved(session)) {
                    finishRoundInternal(session, "Todos os jogadores acertaram!");
                }
            }
            publicView = session.toPublicView();
        }
        realtimeEventService.publishGarticEvent(groupId, GarticRealtimeEvent.stateUpdated(groupId, publicView));
        return publicView;
    }

    public GarticStateView startMatch(Long groupId, Long userId, StartMatchRequest request) {
        GroupMember member = authorizationService.requireMembership(groupId, userId);
        MatchSession session = sessions.get(groupId);
        if (session == null) {
            throw ApiException.badRequest("GARTIC_NO_LOBBY", "Crie uma partida antes de iniciar.");
        }

        GarticStateView publicView;
        GarticStateView userView;
        synchronized (session) {
            if (session.status != GarticStatus.LOBBY && session.status != GarticStatus.FINISHED) {
                throw ApiException.badRequest("GARTIC_ALREADY_RUNNING", "Já existe uma partida em andamento.");
            }
            boolean isHostOrAdmin = Objects.equals(session.hostUserId, userId) || member.getRole() == GroupRole.ADMIN;
            if (!isHostOrAdmin) {
                throw ApiException.forbidden("Apenas quem criou a partida ou um administrador pode iniciar.");
            }
            if (session.players.isEmpty()) {
                session.addPlayerIfAbsent(userId, member.getUser().getDisplayName());
            }

            session.totalRounds = (request != null && request.totalRounds() != null)
                    ? Math.clamp(request.totalRounds(), 1, 10)
                    : DEFAULT_TOTAL_ROUNDS;
            session.roundDurationSeconds = (request != null && request.roundDurationSeconds() != null)
                    ? Math.clamp(request.roundDurationSeconds(), 30, 180)
                    : DEFAULT_ROUND_SECONDS;

            for (PlayerState p : session.players.values()) {
                p.score = 0;
                p.guessedThisRound = false;
            }
            session.usedWords.clear();
            session.guesses.clear();
            session.roundNumber = 1;
            session.turnOrder.clear();
            session.turnOrder.addAll(session.players.keySet());
            Collections.shuffle(session.turnOrder);
            session.currentTurnIndex = 0;
            session.winnerDisplayName = null;

            beginTurnInternal(session);
            publicView = session.toPublicView();
            userView = session.toViewFor(userId);
        }

        realtimeEventService.publishGarticEvent(groupId, GarticRealtimeEvent.stateUpdated(groupId, publicView));
        publishGarticLobbyAnnouncement(groupId, member.getUser().getDisplayName(), publicView);
        return userView;
    }

    public GarticStateView addStroke(Long groupId, Long userId, DrawingStroke stroke) {
        authorizationService.requireMembership(groupId, userId);
        MatchSession session = sessions.get(groupId);
        if (session == null) {
            throw ApiException.badRequest("GARTIC_NOT_ACTIVE", "Nenhuma partida ativa.");
        }

        DrawingStroke cleanStroke;
        GarticStateView userView;
        synchronized (session) {
            if (session.status != GarticStatus.DRAWING) {
                throw ApiException.badRequest("GARTIC_NOT_DRAWING", "Não há uma rodada de desenho ativa.");
            }
            if (!Objects.equals(session.drawerUserId, userId)) {
                throw ApiException.forbidden("Apenas o desenhista da vez pode desenhar.");
            }
            if (session.strokes.size() >= MAX_STROKES_PER_ROUND) {
                throw ApiException.badRequest("GARTIC_MAX_STROKES", "Limite de traços da rodada atingido. Limpe o quadro se precisar.");
            }
            List<StrokePoint> clampedPoints = stroke.points().stream()
                    .map(p -> new StrokePoint(
                            Math.max(0.0, Math.min(1.0, p.x())),
                            Math.max(0.0, Math.min(1.0, p.y()))
                    ))
                    .toList();
            cleanStroke = new DrawingStroke(
                    (stroke.id() == null || stroke.id().isBlank()) ? UUID.randomUUID().toString() : stroke.id(),
                    stroke.color(),
                    Math.max(1.0, Math.min(40.0, stroke.width())),
                    stroke.eraser(),
                    clampedPoints
            );
            session.strokes.add(cleanStroke);
            userView = session.toViewFor(userId);
        }

        realtimeEventService.publishGarticEvent(groupId, GarticRealtimeEvent.strokeAdded(groupId, cleanStroke));
        return userView;
    }

    public GarticStateView undoStroke(Long groupId, Long userId) {
        authorizationService.requireMembership(groupId, userId);
        MatchSession session = sessions.get(groupId);
        if (session == null) {
            throw ApiException.badRequest("GARTIC_NOT_ACTIVE", "Nenhuma partida ativa.");
        }
        GarticStateView publicView;
        GarticStateView userView;
        synchronized (session) {
            if (session.status != GarticStatus.DRAWING || !Objects.equals(session.drawerUserId, userId)) {
                throw ApiException.forbidden("Apenas o desenhista da vez pode desfazer.");
            }
            if (!session.strokes.isEmpty()) {
                session.strokes.remove(session.strokes.size() - 1);
            }
            publicView = session.toPublicView();
            userView = session.toViewFor(userId);
        }
        realtimeEventService.publishGarticEvent(groupId, GarticRealtimeEvent.stateUpdated(groupId, publicView));
        return userView;
    }

    public GarticStateView clearCanvas(Long groupId, Long userId) {
        authorizationService.requireMembership(groupId, userId);
        MatchSession session = sessions.get(groupId);
        if (session == null) {
            throw ApiException.badRequest("GARTIC_NOT_ACTIVE", "Nenhuma partida ativa.");
        }
        GarticStateView publicView;
        GarticStateView userView;
        synchronized (session) {
            if (session.status != GarticStatus.DRAWING || !Objects.equals(session.drawerUserId, userId)) {
                throw ApiException.forbidden("Apenas o desenhista da vez pode limpar o quadro.");
            }
            session.strokes.clear();
            publicView = session.toPublicView();
            userView = session.toViewFor(userId);
        }
        realtimeEventService.publishGarticEvent(groupId, GarticRealtimeEvent.stateUpdated(groupId, publicView));
        return userView;
    }

    public SubmitGuessResponse submitGuess(Long groupId, Long userId, String rawText) {
        GroupMember member = authorizationService.requireMembership(groupId, userId);
        MatchSession session = sessions.get(groupId);
        if (session == null) {
            throw ApiException.badRequest("GARTIC_NOT_ACTIVE", "Nenhuma partida ativa.");
        }

        String text = rawText == null ? "" : rawText.trim();
        if (text.isEmpty()) {
            throw ApiException.badRequest("EMPTY_GUESS", "Digite um palpite.");
        }

        GarticStateView publicViewToBroadcast = null;
        GarticGuessEntry guessToBroadcast = null;
        SubmitGuessResponse response;

        synchronized (session) {
            if (session.status != GarticStatus.DRAWING) {
                throw ApiException.badRequest("GARTIC_NOT_DRAWING", "Aguarde a próxima rodada de desenho.");
            }
            if (Objects.equals(session.drawerUserId, userId)) {
                throw ApiException.badRequest("DRAWER_CANNOT_GUESS", "Quem está desenhando não pode enviar palpites.");
            }

            PlayerState player = session.players.get(userId);
            if (player == null) {
                // Auto-join group member who sends a guess!
                session.addPlayerIfAbsent(userId, member.getUser().getDisplayName());
                player = session.players.get(userId);
            }

            if (player.guessedThisRound) {
                return new SubmitGuessResponse(
                        "ALREADY_GUESSED",
                        0,
                        "Você já acertou esta rodada!",
                        session.toViewFor(userId)
                );
            }

            if (GarticWordBank.isExactMatch(text, session.currentWord)) {
                player.guessedThisRound = true;
                long now = System.currentTimeMillis();
                long remainingMs = Math.max(0L, (session.roundEndsAtEpochMs != null ? session.roundEndsAtEpochMs - now : 0L));
                double ratio = session.roundDurationSeconds > 0
                        ? Math.min(1.0, remainingMs / (session.roundDurationSeconds * 1000.0))
                        : 0.5;
                int points = (int) Math.round(40 + 60 * ratio);
                player.score += points;

                PlayerState drawer = session.players.get(session.drawerUserId);
                if (drawer != null) {
                    drawer.score += 30;
                }

                GarticGuessEntry entry = new GarticGuessEntry(
                        UUID.randomUUID().toString(),
                        userId,
                        player.displayName,
                        player.displayName + " acertou! (+" + points + " pts)",
                        "CORRECT",
                        Instant.now()
                );
                session.appendGuess(entry);

                if (allGuessersSolved(session)) {
                    finishRoundInternal(session, "Todos acertaram!");
                }
                publicViewToBroadcast = session.toPublicView();
                response = new SubmitGuessResponse(
                        "CORRECT",
                        points,
                        "Acertou! +" + points + " pontos!",
                        session.toViewFor(userId)
                );
            } else if (GarticWordBank.isCloseMatch(text, session.currentWord)) {
                // Do not leak close word to everyone; give private "Quase!" feedback
                response = new SubmitGuessResponse(
                        "CLOSE",
                        0,
                        "Quase! Você chegou muito perto da resposta!",
                        session.toViewFor(userId)
                );
            } else {
                GarticGuessEntry entry = new GarticGuessEntry(
                        UUID.randomUUID().toString(),
                        userId,
                        player.displayName,
                        text,
                        "GUESS",
                        Instant.now()
                );
                session.appendGuess(entry);
                guessToBroadcast = entry;
                response = new SubmitGuessResponse(
                        "WRONG",
                        0,
                        null,
                        session.toViewFor(userId)
                );
            }
        }

        if (publicViewToBroadcast != null) {
            realtimeEventService.publishGarticEvent(groupId, GarticRealtimeEvent.stateUpdated(groupId, publicViewToBroadcast));
        } else if (guessToBroadcast != null) {
            realtimeEventService.publishGarticEvent(groupId, GarticRealtimeEvent.guessAdded(groupId, guessToBroadcast));
        }
        return response;
    }

    public GarticStateView skipTurn(Long groupId, Long userId) {
        GroupMember member = authorizationService.requireMembership(groupId, userId);
        MatchSession session = sessions.get(groupId);
        if (session == null) {
            return emptyIdleState(groupId);
        }
        GarticStateView publicView;
        synchronized (session) {
            boolean allowed = Objects.equals(session.drawerUserId, userId)
                    || Objects.equals(session.hostUserId, userId)
                    || member.getRole() == GroupRole.ADMIN;
            if (!allowed) {
                throw ApiException.forbidden("Apenas o desenhista, anfitrião ou administrador pode pular a vez.");
            }
            if (session.status == GarticStatus.DRAWING) {
                finishRoundInternal(session, "Vez pulada.");
            } else if (session.status == GarticStatus.ROUND_END) {
                advanceAfterRoundEndInternal(session);
            }
            publicView = session.toPublicView();
        }
        realtimeEventService.publishGarticEvent(groupId, GarticRealtimeEvent.stateUpdated(groupId, publicView));
        return publicView;
    }

    public GarticStateView endMatch(Long groupId, Long userId) {
        GroupMember member = authorizationService.requireMembership(groupId, userId);
        MatchSession session = sessions.get(groupId);
        if (session == null) {
            return emptyIdleState(groupId);
        }
        GarticStateView publicView;
        synchronized (session) {
            boolean allowed = Objects.equals(session.hostUserId, userId) || member.getRole() == GroupRole.ADMIN;
            if (!allowed) {
                throw ApiException.forbidden("Apenas o anfitrião ou um administrador pode encerrar a partida.");
            }
            session.status = GarticStatus.IDLE;
            session.drawerUserId = null;
            session.currentWord = null;
            session.currentCategory = null;
            session.roundEndsAtEpochMs = null;
            session.strokes.clear();
            session.players.clear();
            session.turnOrder.clear();
            session.guesses.clear();
            publicView = session.toPublicView();
        }
        sessions.remove(groupId);
        realtimeEventService.publishGarticEvent(groupId, GarticRealtimeEvent.stateUpdated(groupId, publicView));
        publishGarticLobbyAnnouncement(groupId, member.getUser().getDisplayName(), publicView);
        return publicView;
    }

    private void publishGarticLobbyAnnouncement(Long groupId, String actorName, GarticStateView state) {
        boolean showInvite = state.status() == GarticStatus.LOBBY && !state.players().isEmpty();
        String hostName = state.players().stream()
                .filter(GarticPlayerView::isHost)
                .map(GarticPlayerView::displayName)
                .findFirst()
                .orElse(actorName);
        GameLobbyAnnouncement announcement = new GameLobbyAnnouncement(
                "GARTIC",
                showInvite,
                hostName,
                state.players().size(),
                null,
                showInvite
                        ? hostName + " abriu uma sala de Gartic (" + state.players().size() + " jogador" + (state.players().size() == 1 ? "" : "es") + ")"
                        : ""
        );
        realtimeEventService.publishAfterCommit(
                groupId,
                RealtimeEvent.of("GAME_LOBBY_ANNOUNCEMENT", groupId, 0L, actorName, announcement.message(), announcement)
        );
    }

    @Scheduled(fixedRate = 1000)
    public void tickTimers() {
        long now = System.currentTimeMillis();
        for (Map.Entry<Long, MatchSession> entry : sessions.entrySet()) {
            Long groupId = entry.getKey();
            MatchSession session = entry.getValue();
            GarticStateView updatedPublicView = null;

            synchronized (session) {
                if (session.roundEndsAtEpochMs == null) {
                    continue;
                }
                if (session.status == GarticStatus.DRAWING) {
                    if (now >= session.roundEndsAtEpochMs) {
                        finishRoundInternal(session, "Tempo esgotado!");
                        updatedPublicView = session.toPublicView();
                    } else if (maybeRevealHintLetter(session, now)) {
                        updatedPublicView = session.toPublicView();
                    }
                } else if (session.status == GarticStatus.ROUND_END && now >= session.roundEndsAtEpochMs) {
                    advanceAfterRoundEndInternal(session);
                    updatedPublicView = session.toPublicView();
                }
            }

            if (updatedPublicView != null) {
                realtimeEventService.publishGarticEvent(groupId, GarticRealtimeEvent.stateUpdated(groupId, updatedPublicView));
            }
        }
    }

    private boolean maybeRevealHintLetter(MatchSession session, long now) {
        if (session.currentWord == null || session.roundEndsAtEpochMs == null) return false;
        long totalMs = session.roundDurationSeconds * 1000L;
        long remainingMs = Math.max(0L, session.roundEndsAtEpochMs - now);
        double elapsedRatio = totalMs > 0 ? 1.0 - ((double) remainingMs / totalMs) : 0.0;

        List<Integer> letterIndices = new ArrayList<>();
        for (int i = 0; i < session.currentWord.length(); i++) {
            char c = session.currentWord.charAt(i);
            if (c != ' ' && c != '-') letterIndices.add(i);
        }
        if (letterIndices.size() < 4) return false;

        int targetRevealed = 0;
        if (elapsedRatio >= 0.75 && letterIndices.size() >= 6) {
            targetRevealed = 2;
        } else if (elapsedRatio >= 0.50) {
            targetRevealed = 1;
        }

        if (session.revealedIndices.size() < targetRevealed) {
            List<Integer> unrevealed = letterIndices.stream()
                    .filter(idx -> !session.revealedIndices.contains(idx))
                    .toList();
            if (!unrevealed.isEmpty()) {
                int pick = unrevealed.get(ThreadLocalRandom.current().nextInt(unrevealed.size()));
                session.revealedIndices.add(pick);
                return true;
            }
        }
        return false;
    }

    private boolean allGuessersSolved(MatchSession session) {
        long guessersCount = session.players.values().stream()
                .filter(p -> !Objects.equals(p.userId, session.drawerUserId))
                .count();
        if (guessersCount == 0) {
            return false; // Solo practice mode waits for timer or manual skip
        }
        return session.players.values().stream()
                .filter(p -> !Objects.equals(p.userId, session.drawerUserId))
                .allMatch(p -> p.guessedThisRound);
    }

    private void beginTurnInternal(MatchSession session) {
        if (session.turnOrder.isEmpty()) {
            session.turnOrder.addAll(session.players.keySet());
        }
        if (session.turnOrder.isEmpty()) {
            session.status = GarticStatus.IDLE;
            return;
        }

        Long drawerId = session.turnOrder.get(session.currentTurnIndex % session.turnOrder.size());
        PlayerState drawer = session.players.get(drawerId);
        if (drawer == null) {
            session.turnOrder.remove(drawerId);
            beginTurnInternal(session);
            return;
        }

        GarticWordBank.WordEntry wordEntry = wordBank.pickRandom(session.usedWords);
        session.usedWords.add(GarticWordBank.normalize(wordEntry.word()));

        session.status = GarticStatus.DRAWING;
        session.drawerUserId = drawerId;
        session.currentWord = wordEntry.word();
        session.currentCategory = wordEntry.category();
        session.revealedIndices.clear();
        session.strokes.clear();
        session.roundEndsAtEpochMs = System.currentTimeMillis() + (session.roundDurationSeconds * 1000L);

        for (PlayerState p : session.players.values()) {
            p.guessedThisRound = false;
        }

        session.addSystemMessage("Rodada " + session.roundNumber + "/" + session.totalRounds + " — " + drawer.displayName + " está desenhando!");
    }

    private void finishRoundInternal(MatchSession session, String reason) {
        session.status = GarticStatus.ROUND_END;
        session.roundEndsAtEpochMs = System.currentTimeMillis() + ROUND_END_PAUSE_MS;
        session.addSystemMessage(reason + " A palavra era: " + session.currentWord + "!");
    }

    private void advanceAfterRoundEndInternal(MatchSession session) {
        if (session.players.isEmpty()) {
            session.status = GarticStatus.IDLE;
            session.roundEndsAtEpochMs = null;
            return;
        }

        session.currentTurnIndex++;
        if (session.currentTurnIndex >= session.turnOrder.size()) {
            session.roundNumber++;
            if (session.roundNumber > session.totalRounds) {
                session.status = GarticStatus.FINISHED;
                session.roundEndsAtEpochMs = null;
                session.drawerUserId = null;
                session.winnerDisplayName = session.players.values().stream()
                        .max(Comparator.comparingInt(p -> p.score))
                        .map(p -> p.displayName)
                        .orElse(null);
                session.addSystemMessage(
                        session.winnerDisplayName != null
                                ? "Fim de jogo! Vitória de " + session.winnerDisplayName + "!"
                                : "Fim de jogo!"
                );
                return;
            }
            session.currentTurnIndex = 0;
            // Include any late-joining players in the next round
            for (Long pid : session.players.keySet()) {
                if (!session.turnOrder.contains(pid)) {
                    session.turnOrder.add(pid);
                }
            }
        }
        beginTurnInternal(session);
    }

    private GarticStateView emptyIdleState(Long groupId) {
        return new GarticStateView(
                groupId,
                GarticStatus.IDLE,
                0,
                DEFAULT_TOTAL_ROUNDS,
                DEFAULT_ROUND_SECONDS,
                null,
                null,
                null,
                null,
                null,
                null,
                0,
                null,
                null,
                List.of(),
                List.of(),
                List.of(),
                null
        );
    }

    private static final class PlayerState {
        final Long userId;
        final String displayName;
        int score;
        boolean guessedThisRound;

        PlayerState(Long userId, String displayName) {
            this.userId = userId;
            this.displayName = displayName;
        }
    }

    private static final class MatchSession {
        final Long groupId;
        GarticStatus status = GarticStatus.IDLE;
        int roundNumber = 0;
        int totalRounds = DEFAULT_TOTAL_ROUNDS;
        int roundDurationSeconds = DEFAULT_ROUND_SECONDS;
        Long roundEndsAtEpochMs;
        Long hostUserId;
        Long drawerUserId;
        String currentWord;
        String currentCategory;
        final Set<Integer> revealedIndices = new LinkedHashSet<>();
        final Set<String> usedWords = new HashSet<>();
        final LinkedHashMap<Long, PlayerState> players = new LinkedHashMap<>();
        final List<Long> turnOrder = new ArrayList<>();
        int currentTurnIndex = 0;
        final List<GarticGuessEntry> guesses = new ArrayList<>();
        final List<DrawingStroke> strokes = new ArrayList<>();
        String winnerDisplayName;

        MatchSession(Long groupId) {
            this.groupId = groupId;
        }

        void resetToLobby(Long hostId, String hostName) {
            this.status = GarticStatus.LOBBY;
            this.roundNumber = 0;
            this.roundEndsAtEpochMs = null;
            this.hostUserId = hostId;
            this.drawerUserId = null;
            this.currentWord = null;
            this.currentCategory = null;
            this.revealedIndices.clear();
            this.usedWords.clear();
            this.players.clear();
            this.turnOrder.clear();
            this.currentTurnIndex = 0;
            this.guesses.clear();
            this.strokes.clear();
            this.winnerDisplayName = null;
            this.players.put(hostId, new PlayerState(hostId, hostName));
            addSystemMessage(hostName + " criou uma partida de KANTO Gartic!");
        }

        boolean addPlayerIfAbsent(Long userId, String displayName) {
            if (players.containsKey(userId)) {
                return false;
            }
            players.put(userId, new PlayerState(userId, displayName));
            return true;
        }

        void addSystemMessage(String text) {
            appendGuess(new GarticGuessEntry(
                    UUID.randomUUID().toString(),
                    null,
                    "Sistema",
                    text,
                    "SYSTEM",
                    Instant.now()
            ));
        }

        void appendGuess(GarticGuessEntry entry) {
            guesses.add(entry);
            while (guesses.size() > MAX_GUESS_HISTORY) {
                guesses.remove(0);
            }
        }

        GarticStateView toPublicView() {
            return buildView(null);
        }

        GarticStateView toViewFor(Long viewerUserId) {
            return buildView(viewerUserId);
        }

        private GarticStateView buildView(Long viewerUserId) {
            PlayerState drawer = drawerUserId != null ? players.get(drawerUserId) : null;
            String drawerName = drawer != null ? drawer.displayName : null;

            boolean revealToAll = status == GarticStatus.ROUND_END || status == GarticStatus.FINISHED;
            String hint = (status == GarticStatus.DRAWING && currentWord != null)
                    ? GarticWordBank.buildHint(currentWord, revealedIndices)
                    : (revealToAll ? currentWord : null);
            int wordLen = currentWord != null
                    ? (int) currentWord.chars().filter(c -> c != ' ' && c != '-').count()
                    : 0;
            String revealed = revealToAll ? currentWord : null;
            String secret = (viewerUserId != null
                    && status == GarticStatus.DRAWING
                    && Objects.equals(viewerUserId, drawerUserId))
                    ? currentWord
                    : null;

            List<GarticPlayerView> sortedPlayers = players.values().stream()
                    .sorted(Comparator.comparingInt((PlayerState p) -> p.score).reversed())
                    .map(p -> new GarticPlayerView(
                            p.userId,
                            p.displayName,
                            p.score,
                            p.guessedThisRound,
                            Objects.equals(p.userId, drawerUserId),
                            Objects.equals(p.userId, hostUserId)
                    ))
                    .toList();

            return new GarticStateView(
                    groupId,
                    status,
                    roundNumber,
                    totalRounds,
                    roundDurationSeconds,
                    roundEndsAtEpochMs,
                    hostUserId,
                    drawerUserId,
                    drawerName,
                    currentCategory,
                    hint,
                    wordLen,
                    revealed,
                    secret,
                    sortedPlayers,
                    List.copyOf(guesses),
                    List.copyOf(strokes),
                    winnerDisplayName
            );
        }
    }
}
