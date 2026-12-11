package com.kanto.impostor.service;

import com.kanto.domain.GroupMember;
import com.kanto.domain.GroupRole;
import com.kanto.domain.KaraokeGroup;
import com.kanto.domain.User;
import com.kanto.dto.PasswordDtos.GameLobbyAnnouncement;
import com.kanto.dto.RealtimeEvent;
import com.kanto.exception.ApiException;
import com.kanto.impostor.domain.*;
import com.kanto.impostor.domain.ImpostorEnums.*;
import com.kanto.impostor.dto.ImpostorDtos.*;
import com.kanto.impostor.repository.*;
import com.kanto.repository.GroupMemberRepository;
import com.kanto.repository.KaraokeGroupRepository;
import com.kanto.repository.UserRepository;
import com.kanto.security.GroupAuthorizationService;
import com.kanto.service.ActiveGameService;
import com.kanto.service.RealtimeEventService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Instant;
import java.util.*;
import java.util.concurrent.ThreadLocalRandom;
import java.util.stream.Collectors;

/**
 * Motor completo e transacional do jogo Impostor.
 * - Máquina de estados explícita (9 estados)
 * - Sabotagens e timers persistidos em PostgreSQL (resiliente a reinício/sleep)
 * - Isolamento rigoroso entre dados públicos e segredos individuais
 * - Zero acoplamento com o player musical ou outros jogos
 */
@Service
public class ImpostorGameService {

    private static final Logger log = LoggerFactory.getLogger(ImpostorGameService.class);
    private static final long EMERGENCY_MEETING_COOLDOWN_SECONDS = 180L; // 3 minutos

    private static final List<ImpostorGameStatus> ACTIVE_STATUSES = List.of(
            ImpostorGameStatus.LOBBY,
            ImpostorGameStatus.DISTRIBUINDO_PAPEIS,
            ImpostorGameStatus.EM_ANDAMENTO,
            ImpostorGameStatus.ELIMINACAO,
            ImpostorGameStatus.REUNIAO,
            ImpostorGameStatus.VOTACAO,
            ImpostorGameStatus.RESULTADO_VOTACAO
    );

    private static final List<ImpostorGameStatus> TIMED_PHASE_STATUSES = List.of(
            ImpostorGameStatus.ELIMINACAO,
            ImpostorGameStatus.REUNIAO,
            ImpostorGameStatus.VOTACAO,
            ImpostorGameStatus.RESULTADO_VOTACAO
    );

    private final ImpostorGameRepository gameRepository;
    private final ImpostorGamePlayerRepository playerRepository;
    private final ImpostorSecretWordRepository wordRepository;
    private final ImpostorWordUsageRepository wordUsageRepository;
    private final ImpostorEquipmentRepository equipmentRepository;
    private final ImpostorGameEquipmentRepository gameEquipmentRepository;
    private final ImpostorRepairAttemptRepository repairAttemptRepository;
    private final ImpostorEliminationRepository eliminationRepository;
    private final ImpostorMeetingRepository meetingRepository;
    private final ImpostorVoteRepository voteRepository;
    private final ImpostorEventRepository eventRepository;
    private final KaraokeGroupRepository groupRepository;
    private final UserRepository userRepository;
    private final GroupMemberRepository groupMemberRepository;
    private final PasswordEncoder passwordEncoder;
    private final GroupAuthorizationService authorizationService;
    private final ImpostorWordBank wordBank;
    private final ImpostorEquipmentService equipmentService;
    private final RealtimeEventService realtimeEventService;
    private final ActiveGameService activeGameService;
    private final TransactionTemplate transactionTemplate;

    public ImpostorGameService(
            ImpostorGameRepository gameRepository,
            ImpostorGamePlayerRepository playerRepository,
            ImpostorSecretWordRepository wordRepository,
            ImpostorWordUsageRepository wordUsageRepository,
            ImpostorEquipmentRepository equipmentRepository,
            ImpostorGameEquipmentRepository gameEquipmentRepository,
            ImpostorRepairAttemptRepository repairAttemptRepository,
            ImpostorEliminationRepository eliminationRepository,
            ImpostorMeetingRepository meetingRepository,
            ImpostorVoteRepository voteRepository,
            ImpostorEventRepository eventRepository,
            KaraokeGroupRepository groupRepository,
            UserRepository userRepository,
            GroupMemberRepository groupMemberRepository,
            PasswordEncoder passwordEncoder,
            GroupAuthorizationService authorizationService,
            ImpostorWordBank wordBank,
            ImpostorEquipmentService equipmentService,
            RealtimeEventService realtimeEventService,
            ActiveGameService activeGameService,
            PlatformTransactionManager transactionManager
    ) {
        this.gameRepository = gameRepository;
        this.playerRepository = playerRepository;
        this.wordRepository = wordRepository;
        this.wordUsageRepository = wordUsageRepository;
        this.equipmentRepository = equipmentRepository;
        this.gameEquipmentRepository = gameEquipmentRepository;
        this.repairAttemptRepository = repairAttemptRepository;
        this.eliminationRepository = eliminationRepository;
        this.meetingRepository = meetingRepository;
        this.voteRepository = voteRepository;
        this.eventRepository = eventRepository;
        this.groupRepository = groupRepository;
        this.userRepository = userRepository;
        this.groupMemberRepository = groupMemberRepository;
        this.passwordEncoder = passwordEncoder;
        this.authorizationService = authorizationService;
        this.wordBank = wordBank;
        this.equipmentService = equipmentService;
        this.realtimeEventService = realtimeEventService;
        this.activeGameService = activeGameService;
        this.transactionTemplate = new TransactionTemplate(transactionManager);
    }

    // ===== Scheduled & Lazy Recovery for Sabotages and Phase Timers =====

    @Scheduled(fixedRate = 2000)
    public void processAllDueTransitions() {
        Instant now = Instant.now();
        Set<Long> dueGameIds = new LinkedHashSet<>();
        dueGameIds.addAll(gameEquipmentRepository.findGameIdsWithDueSabotages(ImpostorEquipmentStatus.SABOTAGEM_PROGRAMADA, now));
        dueGameIds.addAll(gameRepository.findIdsWithExpiredPhase(TIMED_PHASE_STATUSES, now));

        for (Long gameId : dueGameIds) {
            try {
                // Usa TransactionTemplate explicitamente para evitar self-invocation bypass do @Transactional!
                transactionTemplate.executeWithoutResult(status -> processSingleGameDueTransitions(gameId));
            } catch (Exception ex) {
                log.warn("Falha ao processar transição automática do jogo Impostor {}: {}", gameId, ex.getMessage());
            }
        }
    }

    @Transactional
    public void processSingleGameDueTransitions(Long gameId) {
        ImpostorGame game = gameRepository.findByIdForUpdate(gameId).orElse(null);
        if (game == null || game.getStatus() == ImpostorGameStatus.FINALIZADA || game.getStatus() == ImpostorGameStatus.CANCELADA) {
            return;
        }
        ImpostorGameStatus beforeStatus = game.getStatus();
        boolean changed = applyDueTransitionsInternal(game, Instant.now());
        if (changed) {
            ImpostorPublicGameState state = buildPublicState(game);
            String eventType = switch (game.getStatus()) {
                case REUNIAO -> "IMPOSTOR_MEETING_STARTED";
                case VOTACAO -> "IMPOSTOR_VOTING_STARTED";
                case RESULTADO_VOTACAO -> "IMPOSTOR_VOTING_RESULT";
                case FINALIZADA -> "IMPOSTOR_GAME_FINISHED";
                default -> beforeStatus == ImpostorGameStatus.EM_ANDAMENTO
                        ? "IMPOSTOR_SABOTAGE_ACTIVATED"
                        : "IMPOSTOR_STATE_UPDATED";
            };
            String message = switch (game.getStatus()) {
                case REUNIAO -> "Reunião iniciada! Novas palavras distribuídas.";
                case VOTACAO -> "Discussão encerrada! Votação secreta aberta!";
                case RESULTADO_VOTACAO -> "Votação encerrada! Confira o resultado.";
                case FINALIZADA -> "Partida finalizada!";
                default -> "Estado da partida atualizado.";
            };
            publishImpostor(eventType, game, message, state);
        }
    }

    // ===== Public Queries =====

    @Transactional
    public ImpostorPublicGameState getCurrentGame(Long groupId, Long userId) {
        authorizationService.requireMembership(groupId, userId);
        ImpostorGame game = gameRepository
                .findFirstByGroupIdAndStatusInOrderByCreatedAtDesc(groupId, ACTIVE_STATUSES)
                .or(() -> gameRepository.findFirstByGroupIdOrderByCreatedAtDesc(groupId))
                .orElse(null);
        if (game == null) {
            return null;
        }
        if (ACTIVE_STATUSES.contains(game.getStatus())) {
            applyDueTransitionsInternal(game, Instant.now());
        }
        return buildPublicState(game);
    }

    @Transactional
    public ImpostorPublicGameState getGameById(Long groupId, Long gameId, Long userId) {
        authorizationService.requireMembership(groupId, userId);
        ImpostorGame game = gameRepository.findByIdAndGroupId(gameId, groupId)
                .orElseThrow(() -> ApiException.notFound("Partida de Impostor não encontrada neste grupo."));
        if (ACTIVE_STATUSES.contains(game.getStatus())) {
            applyDueTransitionsInternal(game, Instant.now());
        }
        return buildPublicState(game);
    }

    /**
     * Endpoint estritamente individual: retorna APENAS o papel e palavra secreta do usuário autenticado.
     */
    @Transactional(readOnly = true)
    public ImpostorMySecretView getMySecret(Long groupId, Long gameId, Long userId) {
        authorizationService.requireMembership(groupId, userId);
        ImpostorGame game = gameRepository.findByIdAndGroupId(gameId, groupId)
                .orElseThrow(() -> ApiException.notFound("Partida não encontrada neste grupo."));

        ImpostorGamePlayer me = playerRepository.findByGameIdAndUserId(gameId, userId).orElse(null);
        if (me == null) {
            return new ImpostorMySecretView(gameId, false, false, null, null, game.getWordRound(),
                    false, 0, game.getMaxInfectedWords(), false, false, List.of());
        }

        ImpostorSecretWord myWord = wordRepository.findByGameIdAndOwnerIdAndActiveTrue(gameId, userId).orElse(null);
        List<ImpostorSecretWord> activeWords = wordRepository.findByGameIdAndActiveTrue(gameId);
        int infectedCount = (int) activeWords.stream()
                .filter(w -> w.getWordType() == ImpostorWordType.INFECTADA)
                .count();

        boolean isImpostor = me.getRole() == ImpostorRole.IMPOSTOR;
        boolean canInfectNow = isImpostor
                && me.isAlive()
                && game.getStatus() == ImpostorGameStatus.EM_ANDAMENTO
                && infectedCount < game.getMaxInfectedWords();

        boolean hasPendingSabotage = gameEquipmentRepository.findByGameIdOrderByIdAsc(gameId).stream()
                .anyMatch(ge -> ge.getStatus() == ImpostorEquipmentStatus.SABOTAGEM_PROGRAMADA);

        boolean hasVoted = false;
        ImpostorMeeting currentMeeting = meetingRepository.findFirstByGameIdOrderByMeetingNumberDesc(gameId).orElse(null);
        if (currentMeeting != null && currentMeeting.getStatus() == ImpostorMeetingStatus.VOTACAO) {
            hasVoted = voteRepository.findByMeetingIdAndVoterId(currentMeeting.getId(), userId).isPresent();
        }

        List<ImpostorFellowView> fellows = List.of();
        if (isImpostor) {
            fellows = playerRepository.findByGameIdOrderByJoinedAtAsc(gameId).stream()
                    .filter(p -> p.getRole() == ImpostorRole.IMPOSTOR && !p.getUser().getId().equals(userId))
                    .map(p -> new ImpostorFellowView(p.getUser().getId(), p.getUser().getDisplayName(), p.isAlive()))
                    .toList();
        }

        return new ImpostorMySecretView(
                gameId,
                true,
                me.isAlive(),
                me.getRole(),
                myWord != null ? myWord.getWordText() : null,
                game.getWordRound(),
                canInfectNow,
                infectedCount,
                game.getMaxInfectedWords(),
                hasPendingSabotage,
                hasVoted,
                fellows
        );
    }

    // ===== Lifecycle: Create, Join, Leave, Start, Cancel =====

    @Transactional
    public ImpostorPublicGameState createGame(Long groupId, Long userId, CreateImpostorGameRequest request) {
        GroupMember admin = authorizationService.requireAdmin(groupId, userId);
        activeGameService.assertNoOtherActiveGame(groupId, "IMPOSTOR");
        KaraokeGroup group = groupRepository.findById(groupId)
                .orElseThrow(() -> ApiException.notFound("Grupo não encontrado."));

        if (gameRepository.findFirstByGroupIdAndStatusInOrderByCreatedAtDesc(groupId, ACTIVE_STATUSES).isPresent()) {
            throw ApiException.conflict(
                    "IMPOSTOR_GAME_ACTIVE",
                    "Já existe uma partida de Impostor ativa neste grupo. Finalize ou cancele antes de criar outra.",
                    null
            );
        }

        int minDelay = request.sabotageMinDelaySeconds() != null ? request.sabotageMinDelaySeconds() : 120;
        int maxDelay = request.sabotageMaxDelaySeconds() != null ? request.sabotageMaxDelaySeconds() : 300;
        if (maxDelay < minDelay) {
            throw ApiException.badRequest("INVALID_SABOTAGE_DELAY", "O atraso máximo de sabotagem deve ser maior ou igual ao mínimo.");
        }

        List<ImpostorEquipment> chosenEquipments;
        if (request.equipmentIds() != null && !request.equipmentIds().isEmpty()) {
            chosenEquipments = new ArrayList<>();
            for (Long eqId : new LinkedHashSet<>(request.equipmentIds())) {
                ImpostorEquipment eq = equipmentRepository.findByIdAndGroupId(eqId, groupId)
                        .orElseThrow(() -> ApiException.badRequest("INVALID_EQUIPMENT", "Equipamento inválido para este grupo."));
                if (!eq.isActive()) {
                    throw ApiException.badRequest("INACTIVE_EQUIPMENT", "Equipamento \"" + eq.getName() + "\" está desativado.");
                }
                chosenEquipments.add(eq);
            }
        } else {
            chosenEquipments = equipmentRepository.findByGroupIdAndActiveTrueOrderByNameAsc(groupId);
        }

        ImpostorGame game = new ImpostorGame();
        game.setGroup(group);
        game.setName(request.name().trim());
        game.setStatus(ImpostorGameStatus.LOBBY);
        game.setImpostorCount(request.impostorCount() != null ? request.impostorCount() : 1);
        game.setMaxInfectedWords(request.maxInfectedWords() != null ? request.maxInfectedWords() : 1);
        game.setDiscussionSeconds(request.discussionSeconds() != null ? request.discussionSeconds() : 60);
        game.setVotingSeconds(request.votingSeconds() != null ? request.votingSeconds() : 45);
        game.setEliminationAnnounceSeconds(request.eliminationAnnounceSeconds() != null ? request.eliminationAnnounceSeconds() : 10);
        game.setSabotageMinDelaySeconds(minDelay);
        game.setSabotageMaxDelaySeconds(maxDelay);
        game.setAllowSelfVote(Boolean.TRUE.equals(request.allowSelfVote()));
        game.setTieBreakerRule(request.tieBreakerRule() != null ? request.tieBreakerRule() : ImpostorTieRule.NO_EJECTION);
        game.setWordRound(1);
        game.setCreatedBy(admin.getUser());
        game = gameRepository.save(game);

        for (ImpostorEquipment eq : chosenEquipments) {
            ImpostorGameEquipment ge = new ImpostorGameEquipment();
            ge.setGame(game);
            ge.setEquipment(eq);
            ge.setStatus(ImpostorEquipmentStatus.OPERACIONAL);
            gameEquipmentRepository.save(ge);
        }

        // Creator auto-joins lobby
        ImpostorGamePlayer hostPlayer = new ImpostorGamePlayer();
        hostPlayer.setGame(game);
        hostPlayer.setUser(admin.getUser());
        hostPlayer.setAlive(true);
        playerRepository.save(hostPlayer);

        recordEvent(game, "GAME_CREATED", admin.getUser(), null,
                admin.getUser().getDisplayName() + " criou a partida \"" + game.getName() + "\".", null, true);

        ImpostorPublicGameState state = buildPublicState(game);
        publishImpostor("IMPOSTOR_LOBBY_UPDATED", game, "Nova partida de Impostor aberta!", state);
        publishLobbyAnnouncement(groupId, admin.getUser().getDisplayName(), true, 1,
                admin.getUser().getDisplayName() + " abriu uma partida de Impostor!");
        return state;
    }

    @Transactional
    public ImpostorPublicGameState joinLobby(Long groupId, Long gameId, Long userId) {
        GroupMember member = authorizationService.requireMembership(groupId, userId);
        ImpostorGame game = lockGame(groupId, gameId);
        if (game.getStatus() != ImpostorGameStatus.LOBBY) {
            throw ApiException.badRequest("GAME_ALREADY_STARTED", "Só é possível entrar enquanto a partida está no Lobby.");
        }

        if (playerRepository.findByGameIdAndUserId(gameId, userId).isEmpty()) {
            ImpostorGamePlayer p = new ImpostorGamePlayer();
            p.setGame(game);
            p.setUser(member.getUser());
            p.setAlive(true);
            playerRepository.save(p);
            recordEvent(game, "PLAYER_JOINED", member.getUser(), null,
                    member.getUser().getDisplayName() + " entrou no lobby.", null, true);
        }

        ImpostorPublicGameState state = buildPublicState(game);
        publishImpostor("IMPOSTOR_LOBBY_UPDATED", game, member.getUser().getDisplayName() + " entrou na partida.", state);
        publishLobbyAnnouncement(groupId, member.getUser().getDisplayName(), true, state.players().size(),
                "Partida de Impostor aberta (" + state.players().size() + " jogadores)");
        return state;
    }

    @Transactional
    public ImpostorPublicGameState leaveLobby(Long groupId, Long gameId, Long userId) {
        GroupMember member = authorizationService.requireMembership(groupId, userId);
        ImpostorGame game = lockGame(groupId, gameId);
        if (game.getStatus() != ImpostorGameStatus.LOBBY) {
            throw ApiException.badRequest("CANNOT_LEAVE_ACTIVE", "Não é possível sair do lobby após o início da partida.");
        }

        playerRepository.findByGameIdAndUserId(gameId, userId).ifPresent(playerRepository::delete);
        ImpostorPublicGameState state = buildPublicState(game);
        publishImpostor("IMPOSTOR_LOBBY_UPDATED", game, member.getUser().getDisplayName() + " saiu do lobby.", state);
        return state;
    }

    /**
     * Permite que o administrador adicione participantes de teste diretamente no lobby
     * para conseguir testar o jogo completo (mínimo 5 pessoas) mesmo sozinho.
     */
    @Transactional
    public ImpostorPublicGameState addTestPlayers(Long groupId, Long gameId, Long adminUserId, AddTestPlayersRequest request) {
        GroupMember admin = authorizationService.requireAdmin(groupId, adminUserId);
        ImpostorGame game = lockGame(groupId, gameId);
        if (game.getStatus() != ImpostorGameStatus.LOBBY) {
            throw ApiException.badRequest("LOBBY_CLOSED", "Só é possível adicionar jogadores de teste enquanto a partida está em LOBBY.");
        }

        KaraokeGroup group = game.getGroup();
        List<ImpostorGamePlayer> currentPlayers = playerRepository.findByGameIdOrderByJoinedAtAsc(gameId);
        Set<Long> inLobbyUserIds = currentPlayers.stream()
                .map(p -> p.getUser().getId())
                .collect(Collectors.toSet());

        String customName = request != null && request.displayName() != null ? request.displayName().trim() : "";
        int toAdd;
        if (!customName.isBlank()) {
            toAdd = 1;
        } else if (request != null && request.count() != null) {
            toAdd = Math.max(1, Math.min(10, request.count()));
        } else {
            toAdd = Math.max(1, 5 - currentPlayers.size());
        }

        List<String> addedNames = new ArrayList<>();
        int slotIndex = 1;
        for (int i = 0; i < toAdd; i++) {
            User botUser = null;
            // Se não informou nome customizado, reaproveita slots de teste do grupo que ainda não estão no lobby
            if (customName.isBlank()) {
                while (slotIndex <= 30) {
                    String candidateUsername = "imp_teste_" + groupId + "_" + slotIndex;
                    Optional<User> existing = userRepository.findByUsernameIgnoreCase(candidateUsername);
                    if (existing.isPresent()) {
                        if (!inLobbyUserIds.contains(existing.get().getId())) {
                            botUser = existing.get();
                            slotIndex++;
                            break;
                        }
                        slotIndex++;
                    } else {
                        User created = new User();
                        created.setUsername(candidateUsername);
                        created.setDisplayName("Teste " + slotIndex);
                        created.setPasswordHash(passwordEncoder.encode(UUID.randomUUID().toString()));
                        botUser = userRepository.saveAndFlush(created);
                        slotIndex++;
                        break;
                    }
                }
            }

            if (botUser == null) {
                String suffix = UUID.randomUUID().toString().replace("-", "").substring(0, 8);
                User created = new User();
                created.setUsername("imp_teste_" + groupId + "_" + suffix);
                created.setDisplayName(customName.isBlank() ? "Teste " + (currentPlayers.size() + i + 1) : customName);
                created.setPasswordHash(passwordEncoder.encode(UUID.randomUUID().toString()));
                botUser = userRepository.saveAndFlush(created);
            }

            // Garante vínculo ativo como PARTICIPANT no grupo (sem alterar privilégios)
            final User finalBot = botUser;
            GroupMember gm = groupMemberRepository.findByGroupIdAndUserId(groupId, finalBot.getId()).orElse(null);
            if (gm == null) {
                gm = new GroupMember();
                gm.setGroup(group);
                gm.setUser(finalBot);
                gm.setRole(GroupRole.PARTICIPANT);
                gm.setActive(true);
                groupMemberRepository.save(gm);
            } else if (!gm.isActive()) {
                gm.setActive(true);
                gm.setRemovedAt(null);
                groupMemberRepository.save(gm);
            }

            ImpostorGamePlayer gp = new ImpostorGamePlayer();
            gp.setGame(game);
            gp.setUser(finalBot);
            gp.setAlive(true);
            playerRepository.save(gp);

            inLobbyUserIds.add(finalBot.getId());
            addedNames.add(finalBot.getDisplayName());
        }

        playerRepository.flush();
        ImpostorPublicGameState state = buildPublicState(game);
        String summary = admin.getUser().getDisplayName() + " adicionou para teste: " + String.join(", ", addedNames);
        recordEvent(game, "TEST_PLAYERS_ADDED", admin.getUser(), null, summary, null, true);
        publishImpostor("IMPOSTOR_LOBBY_UPDATED", game, summary, state);
        return state;
    }

    @Transactional
    public ImpostorPublicGameState removeLobbyPlayer(Long groupId, Long gameId, Long adminUserId, Long targetUserId) {
        authorizationService.requireAdmin(groupId, adminUserId);
        ImpostorGame game = lockGame(groupId, gameId);
        if (game.getStatus() != ImpostorGameStatus.LOBBY) {
            throw ApiException.badRequest("LOBBY_CLOSED", "Só é possível remover jogadores enquanto a partida está em LOBBY.");
        }
        ImpostorGamePlayer target = playerRepository.findByGameIdAndUserId(gameId, targetUserId)
                .orElseThrow(() -> ApiException.notFound("Jogador não encontrado no lobby."));
        String removedName = target.getUser().getDisplayName();
        playerRepository.delete(target);
        playerRepository.flush();

        ImpostorPublicGameState state = buildPublicState(game);
        publishImpostor("IMPOSTOR_LOBBY_UPDATED", game, removedName + " foi removido do lobby.", state);
        return state;
    }

    @Transactional
    public ImpostorPublicGameState startGame(Long groupId, Long gameId, Long userId) {
        return startGame(groupId, gameId, userId, null);
    }

    @Transactional
    public ImpostorPublicGameState startGame(Long groupId, Long gameId, Long userId, Long forceImpostorUserId) {
        GroupMember admin = authorizationService.requireAdmin(groupId, userId);
        ImpostorGame game = lockGame(groupId, gameId);

        if (game.getStatus() != ImpostorGameStatus.LOBBY) {
            throw ApiException.badRequest("INVALID_STATE_TRANSITION", "A partida precisa estar em LOBBY para iniciar.");
        }

        List<ImpostorGamePlayer> players = playerRepository.findByGameIdOrderByJoinedAtAsc(gameId);
        int minPlayers = Math.max(5, game.getImpostorCount() * 2 + 1);
        if (players.size() < minPlayers) {
            throw ApiException.badRequest(
                    "INSUFFICIENT_PLAYERS",
                    "São necessários pelo menos " + minPlayers + " jogadores para " + game.getImpostorCount() + " impostor(es)."
            );
        }

        // Transition: LOBBY -> DISTRIBUINDO_PAPEIS -> EM_ANDAMENTO
        game.setStatus(ImpostorGameStatus.DISTRIBUINDO_PAPEIS);
        gameRepository.save(game);

        List<ImpostorGamePlayer> shuffled = new ArrayList<>(players);
        Collections.shuffle(shuffled);
        if (forceImpostorUserId != null) {
            shuffled.stream()
                    .filter(p -> p.getUser().getId().equals(forceImpostorUserId))
                    .findFirst()
                    .ifPresent(forced -> {
                        shuffled.remove(forced);
                        shuffled.add(0, forced);
                    });
        }
        for (int i = 0; i < shuffled.size(); i++) {
            ImpostorGamePlayer p = shuffled.get(i);
            p.setRole(i < game.getImpostorCount() ? ImpostorRole.IMPOSTOR : ImpostorRole.TRIPULANTE);
            p.setAlive(true);
            playerRepository.save(p);
        }

        game.setWordRound(1);
        distributeWordsForAlivePlayers(game, players);

        // Inicia metade dos equipamentos já prejudicados (SABOTADO) para ação imediata dos tripulantes!
        Instant now = Instant.now();
        List<ImpostorGameEquipment> gameEquipments = gameEquipmentRepository.findByGameIdOrderByIdAsc(gameId);
        List<String> initiallyDamagedNames = new ArrayList<>();
        if (!gameEquipments.isEmpty()) {
            List<ImpostorGameEquipment> shuffledEquip = new ArrayList<>(gameEquipments);
            Collections.shuffle(shuffledEquip);
            int damagedCount = Math.max(1, shuffledEquip.size() / 2);
            for (int i = 0; i < damagedCount; i++) {
                ImpostorGameEquipment ge = shuffledEquip.get(i);
                ge.setStatus(ImpostorEquipmentStatus.SABOTADO);
                ge.setSabotagedAt(now);
                gameEquipmentRepository.save(ge);
                initiallyDamagedNames.add(ge.getEquipment().getName());
            }
        }

        game.setStatus(ImpostorGameStatus.EM_ANDAMENTO);
        game.setStartedAt(now);
        gameRepository.save(game);

        String damagedText = initiallyDamagedNames.isEmpty()
                ? ""
                : " ALERTA: " + initiallyDamagedNames.size() + " equipamento(s) iniciaram com defeito ("
                        + String.join(", ", initiallyDamagedNames) + ")! Escaneie os QR Codes para reparar!";

        recordEvent(game, "GAME_STARTED", admin.getUser(), null,
                "Partida iniciada com " + players.size() + " jogadores e " + game.getImpostorCount() + " impostor(es)!" + damagedText,
                "Papéis e palavras distribuídos na rodada 1.", true);

        ImpostorPublicGameState state = buildPublicState(game);
        publishImpostor("IMPOSTOR_GAME_STARTED", game,
                "Partida iniciada!" + damagedText, state);
        publishLobbyAnnouncement(groupId, admin.getUser().getDisplayName(), false, 0, "");
        return state;
    }

    @Transactional
    public ImpostorPublicGameState cancelGame(Long groupId, Long gameId, Long userId) {
        GroupMember admin = authorizationService.requireAdmin(groupId, userId);
        ImpostorGame game = lockGame(groupId, gameId);
        if (game.getStatus() == ImpostorGameStatus.FINALIZADA || game.getStatus() == ImpostorGameStatus.CANCELADA) {
            return buildPublicState(game);
        }
        game.setStatus(ImpostorGameStatus.CANCELADA);
        game.setFinishedAt(Instant.now());
        game.setPhaseEndsAt(null);
        gameRepository.save(game);

        recordEvent(game, "GAME_CANCELLED", admin.getUser(), null,
                admin.getUser().getDisplayName() + " cancelou a partida.", null, true);

        ImpostorPublicGameState state = buildPublicState(game);
        publishImpostor("IMPOSTOR_GAME_CANCELLED", game, "Partida cancelada.", state);
        publishLobbyAnnouncement(groupId, admin.getUser().getDisplayName(), false, 0, "");
        return state;
    }

    // ===== Impostor Secret Mechanics: Infect Word & Schedule Sabotage =====

    @Transactional
    public ImpostorMySecretView infectWord(Long groupId, Long gameId, Long userId, Long targetUserId) {
        authorizationService.requireMembership(groupId, userId);
        ImpostorGame game = lockGame(groupId, gameId);
        applyDueTransitionsInternal(game, Instant.now());

        if (game.getStatus() != ImpostorGameStatus.EM_ANDAMENTO) {
            throw ApiException.badRequest("INVALID_PHASE", "Só é possível infectar palavras com a partida em andamento.");
        }

        ImpostorGamePlayer actor = requireAlivePlayer(gameId, userId);
        if (actor.getRole() != ImpostorRole.IMPOSTOR) {
            throw ApiException.forbidden("Apenas impostores podem infectar palavras.");
        }

        List<ImpostorSecretWord> activeWords = wordRepository.findByGameIdAndActiveTrue(gameId);
        long infectedCount = activeWords.stream().filter(w -> w.getWordType() == ImpostorWordType.INFECTADA).count();
        if (infectedCount >= game.getMaxInfectedWords()) {
            throw ApiException.conflict("MAX_INFECTED_REACHED", "Limite de palavras infectadas nesta rodada já foi atingido.", null);
        }

        ImpostorGamePlayer target = playerRepository.findByGameIdAndUserId(gameId, targetUserId)
                .orElseThrow(() -> ApiException.notFound("Jogador alvo não encontrado na partida."));
        if (!target.isAlive() || target.getRole() != ImpostorRole.TRIPULANTE) {
            throw ApiException.badRequest("INVALID_INFECT_TARGET", "Escolha um tripulante vivo para infectar a palavra.");
        }

        ImpostorSecretWord targetWord = wordRepository.findByGameIdAndOwnerIdAndActiveTrue(gameId, targetUserId)
                .orElseThrow(() -> ApiException.notFound("Palavra ativa do jogador alvo não encontrada."));
        if (targetWord.getWordType() != ImpostorWordType.NORMAL) {
            throw ApiException.conflict("WORD_ALREADY_INFECTED", "Esta palavra já está infectada.", null);
        }

        targetWord.setWordType(ImpostorWordType.INFECTADA);
        targetWord.setInfectedBy(actor.getUser());
        targetWord.setInfectedAt(Instant.now());
        wordRepository.save(targetWord);

        // Private admin-only audit event (public_visible = false so nobody sees infection!)
        recordEvent(game, "WORD_INFECTED", actor.getUser(), null,
                "Infecção registrada (privado).",
                actor.getUser().getDisplayName() + " infectou a palavra \"" + targetWord.getWordText() + "\" de " + target.getUser().getDisplayName() + ".",
                false);

        return getMySecret(groupId, gameId, userId);
    }

    @Transactional
    public ImpostorPublicGameState scheduleSabotage(Long groupId, Long gameId, String equipmentCode, Long userId, String providedSecretWord) {
        authorizationService.requireMembership(groupId, userId);
        ImpostorGame game = lockGame(groupId, gameId);
        applyDueTransitionsInternal(game, Instant.now());

        if (game.getStatus() != ImpostorGameStatus.EM_ANDAMENTO) {
            throw ApiException.badRequest("INVALID_PHASE", "Sabotagens só podem ser programadas com a partida em andamento.");
        }

        ImpostorGamePlayer actor = requireAlivePlayer(gameId, userId);
        if (actor.getRole() != ImpostorRole.IMPOSTOR) {
            throw ApiException.forbidden("Apenas impostores vivos podem programar sabotagens.");
        }

        ImpostorSecretWord myWord = wordRepository.findByGameIdAndOwnerIdAndActiveTrue(gameId, userId)
                .orElseThrow(() -> ApiException.badRequest("NO_ACTIVE_WORD", "Você não possui palavra ativa nesta rodada."));

        if (!ImpostorWordBank.normalize(providedSecretWord).equals(ImpostorWordBank.normalize(myWord.getWordText()))) {
            throw ApiException.badRequest("INVALID_SECRET_WORD", "Palavra secreta incorreta. Use apenas a SUA própria palavra secreta.");
        }

        List<ImpostorGameEquipment> allEq = gameEquipmentRepository.findByGameIdOrderByIdAsc(gameId);
        boolean hasPending = allEq.stream().anyMatch(e -> e.getStatus() == ImpostorEquipmentStatus.SABOTAGEM_PROGRAMADA);
        if (hasPending) {
            throw ApiException.conflict("SABOTAGE_ALREADY_PENDING", "Já existe uma sabotagem programada aguardando ativação nesta partida.", null);
        }

        ImpostorGameEquipment targetEq = gameEquipmentRepository.findByGameIdAndEquipmentCodeIgnoreCase(gameId, equipmentCode)
                .orElseThrow(() -> ApiException.notFound("Equipamento não faz parte desta partida."));

        if (targetEq.getStatus() != ImpostorEquipmentStatus.OPERACIONAL) {
            throw ApiException.conflict("EQUIPMENT_NOT_OPERATIONAL", "Este equipamento não está operacional para sabotagem.", null);
        }

        int minSec = game.getSabotageMinDelaySeconds();
        int maxSec = Math.max(minSec, game.getSabotageMaxDelaySeconds());
        int delaySeconds = minSec == maxSec ? minSec : ThreadLocalRandom.current().nextInt(minSec, maxSec + 1);
        Instant now = Instant.now();

        targetEq.setStatus(ImpostorEquipmentStatus.SABOTAGEM_PROGRAMADA);
        targetEq.setSabotagedBy(actor.getUser());
        targetEq.setSabotageScheduledAt(now);
        targetEq.setSabotageActivatesAt(now.plusSeconds(delaySeconds));
        targetEq.setRepairingBy(null);
        targetEq.setRepairStartedAt(null);
        gameEquipmentRepository.save(targetEq);

        // Private admin-only audit (equipment remains visually OPERACIONAL until timer fires!)
        recordEvent(game, "SABOTAGE_SCHEDULED", actor.getUser(), targetEq.getEquipment(),
                "Sabotagem programada (oculta até ativação).",
                actor.getUser().getDisplayName() + " programou sabotagem em " + targetEq.getEquipment().getName() + " para +" + delaySeconds + "s.",
                false);

        ImpostorPublicGameState state = buildPublicState(game);
        publishImpostor("IMPOSTOR_MAP_UPDATED", game, actor.getUser().getDisplayName() + " saiu de " + targetEq.getEquipment().getName(), state);
        return state;
    }

    // ===== QR Code Equipment Scan & Repair =====

    @Transactional
    public EquipmentScanResponse scanEquipmentByCode(String equipmentCode, Long userId) {
        ImpostorEquipment equipment = equipmentRepository.findByCodeIgnoreCase(equipmentCode)
                .orElseThrow(() -> ApiException.notFound("Equipamento não encontrado para este QR Code."));

        Long groupId = equipment.getGroup().getId();
        authorizationService.requireMembership(groupId, userId);

        ImpostorGame game = gameRepository
                .findFirstByGroupIdAndStatusInOrderByCreatedAtDesc(groupId, ACTIVE_STATUSES)
                .orElse(null);

        if (game == null) {
            return new EquipmentScanResponse(
                    groupId, equipment.getGroup().getName(), equipmentService.toResponse(equipment),
                    null, null, null, false, false, ImpostorEquipmentStatus.OPERACIONAL,
                    false, false, "Nenhuma partida de Impostor ativa neste grupo no momento.", List.of()
            );
        }

        applyDueTransitionsInternal(game, Instant.now());

        ImpostorGamePlayer me = playerRepository.findByGameIdAndUserId(game.getId(), userId).orElse(null);
        boolean participating = me != null;
        boolean alive = me != null && me.isAlive();

        ImpostorGameEquipment ge = gameEquipmentRepository.findByGameIdAndEquipmentId(game.getId(), equipment.getId()).orElse(null);
        if (ge == null) {
            return new EquipmentScanResponse(
                    groupId, equipment.getGroup().getName(), equipmentService.toResponse(equipment),
                    game.getId(), game.getName(), game.getStatus(), participating, alive,
                    ImpostorEquipmentStatus.OPERACIONAL, false, false,
                    "Este equipamento não está vinculado à partida atual.", List.of()
            );
        }

        // Mask SABOTAGEM_PROGRAMADA as OPERACIONAL
        ImpostorEquipmentStatus visibleStatus = ge.getStatus() == ImpostorEquipmentStatus.SABOTAGEM_PROGRAMADA
                ? ImpostorEquipmentStatus.OPERACIONAL
                : ge.getStatus();

        boolean inPlay = game.getStatus() == ImpostorGameStatus.EM_ANDAMENTO;
        boolean canRepair = participating && alive && inPlay && ge.getStatus() == ImpostorEquipmentStatus.SABOTADO;
        List<ImpostorGameEquipment> allGameEquips = gameEquipmentRepository.findByGameIdOrderByIdAsc(game.getId());
        boolean hasPendingSabotage = allGameEquips.stream()
                .anyMatch(item -> item.getStatus() == ImpostorEquipmentStatus.SABOTAGEM_PROGRAMADA);
        boolean canSabotage = participating && alive && inPlay
                && me.getRole() == ImpostorRole.IMPOSTOR
                && ge.getStatus() == ImpostorEquipmentStatus.OPERACIONAL
                && !hasPendingSabotage;

        // Mostra o jogador ao vivo neste equipamento no mapa da TV assim que ele lê o QR Code!
        if (participating && alive && inPlay) {
            Instant scanNow = Instant.now();
            for (ImpostorGameEquipment other : allGameEquips) {
                if (!other.getId().equals(ge.getId())
                        && other.getRepairingBy() != null
                        && other.getRepairingBy().getId().equals(userId)) {
                    other.setRepairingBy(null);
                    other.setRepairStartedAt(null);
                    gameEquipmentRepository.save(other);
                }
            }
            ge.setRepairingBy(me.getUser());
            ge.setRepairStartedAt(scanNow);
            gameEquipmentRepository.saveAndFlush(ge);
            ImpostorPublicGameState liveState = buildPublicState(game);
            publishImpostor("IMPOSTOR_PLAYER_AT_EQUIPMENT", game,
                    me.getUser().getDisplayName() + " acessou " + equipment.getName(), liveState);
        }

        List<ImpostorRepairOptionView> options = List.of();
        String message;
        if (!participating) {
            message = "Você não está participando desta partida.";
        } else if (!alive) {
            message = "Você foi eliminado e não pode interagir com equipamentos.";
        } else if (!inPlay) {
            message = "A partida está em fase de " + game.getStatus().name() + ". Interações pausadas.";
        } else if (canRepair) {
            // Regras de repetição por participante:
            // - Filtra donos já utilizados por ESTE jogador no ciclo atual (word_round)
            // - Filtra jogadores eliminados
            // - Nunca repete participantes artificialmente para preencher a lista
            Set<Long> usedOwnerIds = wordUsageRepository.findUsedWordOwnerIds(game.getId(), userId, game.getWordRound());
            Set<Long> aliveOwnerIds = playerRepository.findByGameIdOrderByJoinedAtAsc(game.getId()).stream()
                    .filter(ImpostorGamePlayer::isAlive)
                    .map(p -> p.getUser().getId())
                    .collect(Collectors.toSet());

            List<ImpostorSecretWord> eligibleWords = wordRepository.findByGameIdAndActiveTrue(game.getId()).stream()
                    .filter(w -> aliveOwnerIds.contains(w.getOwner().getId()))
                    .filter(w -> !usedOwnerIds.contains(w.getOwner().getId()))
                    .collect(Collectors.toCollection(ArrayList::new));
            Collections.shuffle(eligibleWords);

            options = eligibleWords.stream()
                    .map(w -> new ImpostorRepairOptionView(w.getId(), w.getOwner().getDisplayName(), w.getWordText()))
                    .toList();

            if (options.isEmpty()) {
                canRepair = false;
                message = "Você já utilizou a palavra de todos os participantes elegíveis neste ciclo. Aguarde a renovação de palavras ou peça ajuda a outro tripulante.";
            } else {
                message = "Equipamento SABOTADO! Escolha uma palavra segura para tentar restaurá-lo.";
            }
        } else if (canSabotage) {
            message = "Equipamento operacional. Como Impostor, você pode programar uma sabotagem secreta.";
        } else {
            message = "Equipamento operando normalmente.";
        }

        return new EquipmentScanResponse(
                groupId, equipment.getGroup().getName(), equipmentService.toResponse(equipment),
                game.getId(), game.getName(), game.getStatus(), participating, alive,
                visibleStatus, canRepair, canSabotage, message, options
        );
    }

    @Transactional
    public RepairResultResponse submitRepair(Long groupId, Long gameId, String equipmentCode, Long userId, SubmitRepairRequest request) {
        authorizationService.requireMembership(groupId, userId);
        ImpostorGame game = lockGame(groupId, gameId);
        applyDueTransitionsInternal(game, Instant.now());

        // Idempotency protection against duplicated requests
        Optional<ImpostorRepairAttempt> duplicate = repairAttemptRepository.findByOperationId(request.operationId().trim());
        if (duplicate.isPresent()) {
            ImpostorRepairAttempt prev = duplicate.get();
            return new RepairResultResponse(
                    prev.getOutcome(),
                    "Operação já processada anteriormente.",
                    prev.getChosenWord().getWordText(),
                    buildPublicState(game)
            );
        }

        if (game.getStatus() != ImpostorGameStatus.EM_ANDAMENTO) {
            throw ApiException.badRequest("INVALID_PHASE", "Não é possível reparar equipamentos fora da fase EM_ANDAMENTO.");
        }

        ImpostorGamePlayer actor = requireAlivePlayer(gameId, userId);

        ImpostorGameEquipment ge = gameEquipmentRepository.findByGameIdAndEquipmentCodeIgnoreCase(gameId, equipmentCode)
                .orElseThrow(() -> ApiException.notFound("Equipamento não pertence a esta partida."));

        if (ge.getStatus() != ImpostorEquipmentStatus.SABOTADO) {
            throw ApiException.conflict("EQUIPMENT_NOT_SABOTAGED", "Este equipamento já foi reparado ou não está sabotado.", null);
        }

        ImpostorSecretWord chosenWord = wordRepository.findByIdAndGameIdAndActiveTrue(request.wordId(), gameId)
                .orElseThrow(() -> ApiException.badRequest("INVALID_WORD_OPTION", "A palavra escolhida não pertence à rodada atual."));

        // Validação rigorosa no backend: proprietário precisa estar vivo e ainda não utilizado por este jogador neste ciclo
        ImpostorGamePlayer wordOwnerPlayer = playerRepository.findByGameIdAndUserId(gameId, chosenWord.getOwner().getId())
                .orElseThrow(() -> ApiException.badRequest("INVALID_WORD_OWNER", "Proprietário da palavra não encontrado na partida."));
        if (!wordOwnerPlayer.isAlive()) {
            throw ApiException.badRequest("WORD_OWNER_ELIMINATED", "Não é permitido utilizar a palavra de um participante já eliminado.");
        }
        if (wordUsageRepository.existsByGameIdAndUserIdAndWordOwnerIdAndWordRound(
                gameId, userId, chosenWord.getOwner().getId(), game.getWordRound())) {
            throw ApiException.conflict(
                    "WORD_OWNER_ALREADY_USED_IN_CYCLE",
                    "Você já utilizou a palavra de " + chosenWord.getOwner().getDisplayName() + " neste ciclo. Escolha outro participante.",
                    null
            );
        }

        // Registra a utilização persistente no banco (histórico preservado mesmo após renovação do ciclo)
        ImpostorWordUsage usage = new ImpostorWordUsage();
        usage.setGame(game);
        usage.setUser(actor.getUser());
        usage.setWordOwner(chosenWord.getOwner());
        usage.setWord(chosenWord);
        usage.setWordText(chosenWord.getWordText());
        usage.setEquipment(ge.getEquipment());
        usage.setWordRound(game.getWordRound());
        wordUsageRepository.save(usage);

        ImpostorRepairAttempt attempt = new ImpostorRepairAttempt();
        attempt.setGame(game);
        attempt.setGameEquipment(ge);
        attempt.setUser(actor.getUser());
        attempt.setChosenWord(chosenWord);
        attempt.setOperationId(request.operationId().trim());

        if (chosenWord.getWordType() == ImpostorWordType.NORMAL) {
            // Safe word -> Equipment repaired!
            ge.setStatus(ImpostorEquipmentStatus.OPERACIONAL);
            ge.setSabotagedBy(null);
            ge.setSabotageScheduledAt(null);
            ge.setSabotageActivatesAt(null);
            ge.setSabotagedAt(null);
            ge.setRepairingBy(null);
            ge.setRepairStartedAt(null);
            gameEquipmentRepository.save(ge);

            attempt.setOutcome("REPAIRED");
            repairAttemptRepository.save(attempt);

            recordEvent(game, "EQUIPMENT_REPAIRED", actor.getUser(), ge.getEquipment(),
                    actor.getUser().getDisplayName() + " reparou " + ge.getEquipment().getName() + " com sucesso!",
                    "Palavra segura utilizada: " + chosenWord.getWordText(), true);

            ImpostorPublicGameState state = buildPublicState(game);
            publishImpostor("IMPOSTOR_EQUIPMENT_REPAIRED", game,
                    ge.getEquipment().getName() + " foi reparado!", state);
            return new RepairResultResponse(
                    "REPAIRED",
                    ge.getEquipment().getName() + " foi restaurado ao estado operacional!",
                    chosenWord.getWordText(),
                    state
            );
        }

        // Dangerous word (IMPOSTOR or INFECTADA) -> Player ELIMINATED! Equipment remains SABOTADO!
        ImpostorEliminationCause cause = chosenWord.getWordType() == ImpostorWordType.IMPOSTOR
                ? ImpostorEliminationCause.PALAVRA_IMPOSTOR
                : ImpostorEliminationCause.PALAVRA_INFECTADA;

        actor.setAlive(false);
        actor.setEliminatedAt(Instant.now());
        actor.setEliminationCause(cause);
        playerRepository.save(actor);

        String outcome = chosenWord.getWordType() == ImpostorWordType.IMPOSTOR
                ? "ELIMINATED_IMPOSTOR_WORD"
                : "ELIMINATED_INFECTED_WORD";
        attempt.setOutcome(outcome);
        repairAttemptRepository.save(attempt);

        ImpostorElimination elim = new ImpostorElimination();
        elim.setGame(game);
        elim.setEliminatedUser(actor.getUser());
        elim.setEquipment(ge.getEquipment());
        elim.setUsedWordText(chosenWord.getWordText());
        elim.setWordOwner(chosenWord.getOwner()); // NEVER exposed publicly!
        elim.setWordType(chosenWord.getWordType().name());
        elim.setWordRound(game.getWordRound());
        eliminationRepository.save(elim);

        // Public announcement NEVER reveals the word owner!
        recordEvent(game, "PLAYER_ELIMINATED", actor.getUser(), ge.getEquipment(),
                actor.getUser().getDisplayName().toUpperCase(Locale.ROOT) + " FOI ELIMINADO! Palavra utilizada: " + chosenWord.getWordText(),
                "Causa: " + cause.name() + " | Dono da palavra: " + chosenWord.getOwner().getDisplayName(),
                true);

        // Check victory immediately; if game continues, enter ELIMINACAO (countdown -> REUNIAO -> renew words!)
        if (!checkAndFinalizeVictoryInternal(game)) {
            game.setStatus(ImpostorGameStatus.ELIMINACAO);
            game.setPhaseEndsAt(Instant.now().plusSeconds(game.getEliminationAnnounceSeconds()));
            gameRepository.save(game);
        }

        ImpostorPublicGameState state = buildPublicState(game);
        publishImpostor("IMPOSTOR_ELIMINATION", game,
                actor.getUser().getDisplayName() + " foi eliminado! Palavra utilizada: " + chosenWord.getWordText(),
                state);

        return new RepairResultResponse(
                outcome,
                "Você foi eliminado ao usar a palavra \"" + chosenWord.getWordText() + "\"!",
                chosenWord.getWordText(),
                state
        );
    }

    // ===== Meetings, Secret Voting & Admin Phase Advance =====

    @Transactional
    public ImpostorPublicGameState callEmergencyMeeting(Long groupId, Long gameId, Long userId) {
        authorizationService.requireMembership(groupId, userId);
        ImpostorGame game = lockGame(groupId, gameId);
        Instant now = Instant.now();
        applyDueTransitionsInternal(game, now);

        if (game.getStatus() != ImpostorGameStatus.EM_ANDAMENTO) {
            throw ApiException.badRequest(
                    "INVALID_PHASE",
                    "A reunião de emergência só pode ser solicitada durante a partida em andamento."
            );
        }

        ImpostorGamePlayer caller = requireAlivePlayer(gameId, userId);

        // Cooldown alto (3 minutos) desde o início da partida ou última reunião concluída
        ImpostorMeeting previousMeeting = meetingRepository.findFirstByGameIdOrderByMeetingNumberDesc(gameId).orElse(null);
        Instant availableAt = computeEmergencyMeetingAvailableAt(game, previousMeeting);
        if (availableAt != null && availableAt.isAfter(now)) {
            long remaining = Math.max(1L, java.time.Duration.between(now, availableAt).getSeconds());
            long mins = remaining / 60;
            long secs = remaining % 60;
            String formatted = mins > 0 ? String.format("%dm %02ds", mins, secs) : secs + "s";
            throw ApiException.badRequest(
                    "MEETING_COOLDOWN",
                    "Botão de emergência em recarga! Aguarde " + formatted + " para chamar outra reunião."
            );
        }

        // Limpa presença nos equipamentos para todos irem à reunião
        for (ImpostorGameEquipment ge : gameEquipmentRepository.findByGameIdOrderByIdAsc(gameId)) {
            if (ge.getRepairingBy() != null) {
                ge.setRepairingBy(null);
                ge.setRepairStartedAt(null);
                gameEquipmentRepository.save(ge);
            }
        }

        int nextNumber = (previousMeeting != null ? previousMeeting.getMeetingNumber() : 0) + 1;
        Instant discussionEnds = now.plusSeconds(game.getDiscussionSeconds());

        ImpostorMeeting meeting = new ImpostorMeeting();
        meeting.setGame(game);
        meeting.setMeetingNumber(nextNumber);
        meeting.setTriggeredByElimination(null);
        meeting.setStatus(ImpostorMeetingStatus.DISCUSSAO);
        meeting.setDiscussionEndsAt(discussionEnds);
        meetingRepository.saveAndFlush(meeting);

        game.setStatus(ImpostorGameStatus.REUNIAO);
        game.setPhaseEndsAt(discussionEnds);
        gameRepository.save(game);

        String summary = "🚨 REUNIÃO DE EMERGÊNCIA solicitada por " + caller.getUser().getDisplayName() + "!";
        recordEvent(game, "EMERGENCY_MEETING", caller.getUser(), null, summary, null, true);

        ImpostorPublicGameState state = buildPublicState(game);
        publishImpostor("IMPOSTOR_EMERGENCY_MEETING", game, summary, state);
        return state;
    }

    @Transactional
    public ImpostorPublicGameState castVote(Long groupId, Long gameId, Long userId, CastVoteRequest request) {
        authorizationService.requireMembership(groupId, userId);
        ImpostorGame game = lockGame(groupId, gameId);
        applyDueTransitionsInternal(game, Instant.now());

        if (game.getStatus() != ImpostorGameStatus.VOTACAO) {
            throw ApiException.badRequest("VOTING_NOT_OPEN", "A votação não está aberta neste momento.");
        }

        ImpostorGamePlayer voter = requireAlivePlayer(gameId, userId);
        ImpostorMeeting meeting = meetingRepository.findFirstByGameIdOrderByMeetingNumberDesc(gameId)
                .orElseThrow(() -> ApiException.notFound("Reunião ativa não encontrada."));

        if (voteRepository.findByMeetingIdAndVoterId(meeting.getId(), userId).isPresent()) {
            throw ApiException.conflict("ALREADY_VOTED", "Você já confirmou seu voto nesta reunião.", null);
        }

        User targetUser = null;
        if (request != null && request.targetUserId() != null) {
            if (request.targetUserId().equals(userId) && !game.isAllowSelfVote()) {
                throw ApiException.badRequest("SELF_VOTE_DISABLED", "Votar em si mesmo está desativado nesta partida.");
            }
            ImpostorGamePlayer targetPlayer = playerRepository.findByGameIdAndUserId(gameId, request.targetUserId())
                    .orElseThrow(() -> ApiException.badRequest("INVALID_VOTE_TARGET", "Jogador alvo não encontrado na partida."));
            if (!targetPlayer.isAlive()) {
                throw ApiException.badRequest("TARGET_NOT_ALIVE", "Não é possível votar em um jogador já eliminado.");
            }
            targetUser = targetPlayer.getUser();
        }

        ImpostorVote vote = new ImpostorVote();
        vote.setMeeting(meeting);
        vote.setVoter(voter.getUser());
        vote.setTarget(targetUser);
        voteRepository.saveAndFlush(vote);

        // If all alive players have voted, conclude voting immediately!
        long aliveCount = playerRepository.findByGameIdOrderByJoinedAtAsc(gameId).stream()
                .filter(ImpostorGamePlayer::isAlive).count();
        long votesCast = voteRepository.countByMeetingId(meeting.getId());
        if (votesCast >= aliveCount) {
            concludeVotingInternal(game, meeting);
        }

        ImpostorPublicGameState state = buildPublicState(game);
        publishImpostor("IMPOSTOR_VOTE_UPDATED", game, "Voto registrado (" + votesCast + "/" + aliveCount + ").", state);
        return state;
    }

    @Transactional
    public ImpostorPublicGameState advancePhase(Long groupId, Long gameId, Long userId) {
        authorizationService.requireAdmin(groupId, userId);
        ImpostorGame game = lockGame(groupId, gameId);

        if (game.getStatus() == ImpostorGameStatus.ELIMINACAO) {
            startMeetingAndRenewWordsInternal(game, Instant.now());
        } else if (game.getStatus() == ImpostorGameStatus.REUNIAO) {
            startVotingPhaseInternal(game, Instant.now());
        } else if (game.getStatus() == ImpostorGameStatus.VOTACAO) {
            ImpostorMeeting meeting = meetingRepository.findFirstByGameIdOrderByMeetingNumberDesc(gameId).orElse(null);
            if (meeting != null) {
                concludeVotingInternal(game, meeting);
            }
        } else if (game.getStatus() == ImpostorGameStatus.RESULTADO_VOTACAO) {
            resumePlayAfterVotingInternal(game);
        } else {
            throw ApiException.badRequest("CANNOT_ADVANCE", "Não há fase temporizada para avançar agora.");
        }

        ImpostorPublicGameState state = buildPublicState(game);
        publishImpostor("IMPOSTOR_STATE_UPDATED", game, "Fase avançada para " + game.getStatus().name(), state);
        return state;
    }

    // ===== Internal State Machine Transitions =====

    private boolean applyDueTransitionsInternal(ImpostorGame game, Instant now) {
        boolean changed = false;

        // 1. Activate due scheduled sabotages (even after Render restart!)
        if (game.getStatus() == ImpostorGameStatus.EM_ANDAMENTO) {
            List<ImpostorGameEquipment> equipments = gameEquipmentRepository.findByGameIdOrderByIdAsc(game.getId());
            for (ImpostorGameEquipment ge : equipments) {
                if (ge.getStatus() == ImpostorEquipmentStatus.SABOTAGEM_PROGRAMADA
                        && ge.getSabotageActivatesAt() != null
                        && !ge.getSabotageActivatesAt().isAfter(now)) {
                    ge.setStatus(ImpostorEquipmentStatus.SABOTADO);
                    ge.setSabotagedAt(now);
                    gameEquipmentRepository.save(ge);
                    recordEvent(game, "EQUIPMENT_SABOTAGED", null, ge.getEquipment(),
                            "ALERTA: " + ge.getEquipment().getName() + " foi SABOTADO!",
                            "Sabotagem programada ativada.", true);
                    changed = true;
                }
            }
        }

        // 2. Process expired phase timers
        if (game.getPhaseEndsAt() != null && !game.getPhaseEndsAt().isAfter(now)) {
            if (game.getStatus() == ImpostorGameStatus.ELIMINACAO) {
                startMeetingAndRenewWordsInternal(game, now);
                changed = true;
            } else if (game.getStatus() == ImpostorGameStatus.REUNIAO) {
                startVotingPhaseInternal(game, now);
                changed = true;
            } else if (game.getStatus() == ImpostorGameStatus.VOTACAO) {
                ImpostorMeeting meeting = meetingRepository.findFirstByGameIdOrderByMeetingNumberDesc(game.getId()).orElse(null);
                if (meeting != null) {
                    concludeVotingInternal(game, meeting);
                    changed = true;
                }
            } else if (game.getStatus() == ImpostorGameStatus.RESULTADO_VOTACAO) {
                resumePlayAfterVotingInternal(game);
                changed = true;
            }
        }

        return changed;
    }

    private void startMeetingAndRenewWordsInternal(ImpostorGame game, Instant now) {
        List<ImpostorMeeting> existing = meetingRepository.findByGameIdOrderByMeetingNumberDesc(game.getId());
        int nextNum = existing.size() + 1;
        List<ImpostorElimination> elims = eliminationRepository.findByGameIdOrderByCreatedAtDesc(game.getId());

        ImpostorMeeting meeting = new ImpostorMeeting();
        meeting.setGame(game);
        meeting.setMeetingNumber(nextNum);
        meeting.setTriggeredByElimination(elims.isEmpty() ? null : elims.get(0));
        meeting.setStatus(ImpostorMeetingStatus.DISCUSSAO);
        meeting.setDiscussionEndsAt(now.plusSeconds(game.getDiscussionSeconds()));
        meetingRepository.save(meeting);

        // Renew secret words for all ALIVE players AFTER the elimination announcement!
        game.setWordRound(game.getWordRound() + 1);
        List<ImpostorGamePlayer> players = playerRepository.findByGameIdOrderByJoinedAtAsc(game.getId());
        distributeWordsForAlivePlayers(game, players);

        game.setStatus(ImpostorGameStatus.REUNIAO);
        game.setPhaseEndsAt(meeting.getDiscussionEndsAt());
        gameRepository.save(game);

        recordEvent(game, "MEETING_STARTED", null, null,
                "Reunião #" + nextNum + " iniciada! Palavras secretas dos jogadores vivos foram renovadas.",
                "Nova rodada de palavras: #" + game.getWordRound(), true);
    }

    private void startVotingPhaseInternal(ImpostorGame game, Instant now) {
        ImpostorMeeting meeting = meetingRepository.findFirstByGameIdOrderByMeetingNumberDesc(game.getId()).orElse(null);
        if (meeting == null) return;
        meeting.setStatus(ImpostorMeetingStatus.VOTACAO);
        meeting.setVotingEndsAt(now.plusSeconds(game.getVotingSeconds()));
        meetingRepository.save(meeting);

        game.setStatus(ImpostorGameStatus.VOTACAO);
        game.setPhaseEndsAt(meeting.getVotingEndsAt());
        gameRepository.save(game);

        recordEvent(game, "VOTING_STARTED", null, null,
                "Votação secreta aberta na Reunião #" + meeting.getMeetingNumber() + "!", null, true);
    }

    private void concludeVotingInternal(ImpostorGame game, ImpostorMeeting meeting) {
        List<ImpostorVote> votes = voteRepository.findByMeetingId(meeting.getId());
        Map<Long, Integer> tally = new HashMap<>();
        int skipVotes = 0;
        for (ImpostorVote v : votes) {
            if (v.getTarget() == null) {
                skipVotes++;
            } else {
                tally.merge(v.getTarget().getId(), 1, Integer::sum);
            }
        }

        int maxTargetVotes = tally.values().stream().mapToInt(Integer::intValue).max().orElse(0);
        List<Long> topCandidates = tally.entrySet().stream()
                .filter(e -> e.getValue() == maxTargetVotes && maxTargetVotes > 0)
                .map(Map.Entry::getKey)
                .toList();

        Long ejectedUserId = null;
        boolean wasTie = false;

        if (maxTargetVotes > 0 && maxTargetVotes >= skipVotes) {
            if (topCandidates.size() == 1 && maxTargetVotes > skipVotes) {
                ejectedUserId = topCandidates.get(0);
            } else {
                wasTie = true;
                if (game.getTieBreakerRule() == ImpostorTieRule.RANDOM_FROM_TIED && !topCandidates.isEmpty()) {
                    ejectedUserId = topCandidates.get(ThreadLocalRandom.current().nextInt(topCandidates.size()));
                }
            }
        }

        meeting.setStatus(ImpostorMeetingStatus.CONCLUIDA);
        meeting.setWasTie(wasTie);
        meeting.setCompletedAt(Instant.now());

        if (ejectedUserId != null) {
            ImpostorGamePlayer ejected = playerRepository.findByGameIdAndUserId(game.getId(), ejectedUserId).orElse(null);
            if (ejected != null && ejected.isAlive()) {
                ejected.setAlive(false);
                ejected.setEliminatedAt(Instant.now());
                ejected.setEliminationCause(ImpostorEliminationCause.VOTACAO);
                playerRepository.save(ejected);

                // Deactivate ejected player's active word
                wordRepository.findByGameIdAndOwnerIdAndActiveTrue(game.getId(), ejectedUserId)
                        .ifPresent(w -> {
                            w.setActive(false);
                            wordRepository.save(w);
                        });

                meeting.setEjectedUser(ejected.getUser());
                meeting.setEjectedRole(ejected.getRole());

                recordEvent(game, "PLAYER_EJECTED", ejected.getUser(), null,
                        ejected.getUser().getDisplayName().toUpperCase(Locale.ROOT)
                                + " FOI EXPULSO! Papel revelado: " + ejected.getRole().name() + ".",
                        "Votos recebidos: " + maxTargetVotes, true);
            }
        } else {
            recordEvent(game, "VOTING_NO_EJECTION", null, null,
                    wasTie ? "Empate na votação! Ninguém foi expulso." : "Ninguém foi expulso na votação.",
                    "Votos pular: " + skipVotes, true);
        }

        meetingRepository.save(meeting);

        if (!checkAndFinalizeVictoryInternal(game)) {
            game.setStatus(ImpostorGameStatus.RESULTADO_VOTACAO);
            game.setPhaseEndsAt(Instant.now().plusSeconds(8));
            gameRepository.save(game);
        }
    }

    private void resumePlayAfterVotingInternal(ImpostorGame game) {
        game.setStatus(ImpostorGameStatus.EM_ANDAMENTO);
        game.setPhaseEndsAt(null);
        gameRepository.save(game);
    }

    private boolean checkAndFinalizeVictoryInternal(ImpostorGame game) {
        List<ImpostorGamePlayer> players = playerRepository.findByGameIdOrderByJoinedAtAsc(game.getId());
        long aliveImpostors = players.stream().filter(p -> p.isAlive() && p.getRole() == ImpostorRole.IMPOSTOR).count();
        long aliveCrewmates = players.stream().filter(p -> p.isAlive() && p.getRole() == ImpostorRole.TRIPULANTE).count();

        if (aliveImpostors == 0) {
            game.setStatus(ImpostorGameStatus.FINALIZADA);
            game.setWinnerTeam(ImpostorWinnerTeam.TRIPULANTES);
            game.setWinnerReason("Todos os impostores foram eliminados!");
            game.setFinishedAt(Instant.now());
            game.setPhaseEndsAt(null);
            gameRepository.save(game);
            recordEvent(game, "GAME_FINISHED", null, null, "VITÓRIA DOS TRIPULANTES! Todos os impostores foram descobertos!", null, true);
            return true;
        }
        if (aliveImpostors >= aliveCrewmates) {
            game.setStatus(ImpostorGameStatus.FINALIZADA);
            game.setWinnerTeam(ImpostorWinnerTeam.IMPOSTORES);
            game.setWinnerReason("Os impostores alcançaram paridade ou maioria (" + aliveImpostors + " vs " + aliveCrewmates + ").");
            game.setFinishedAt(Instant.now());
            game.setPhaseEndsAt(null);
            gameRepository.save(game);
            recordEvent(game, "GAME_FINISHED", null, null, "VITÓRIA DOS IMPOSTORES! Os impostores dominaram a base!", null, true);
            return true;
        }
        return false;
    }

    private void distributeWordsForAlivePlayers(ImpostorGame game, List<ImpostorGamePlayer> players) {
        List<ImpostorSecretWord> previousWords = wordRepository.findByGameIdOrderByWordRoundDescIdAsc(game.getId());
        Set<String> usedNormalized = new HashSet<>();
        for (ImpostorSecretWord prev : previousWords) {
            usedNormalized.add(ImpostorWordBank.normalize(prev.getWordText()));
            if (prev.isActive()) {
                prev.setActive(false);
                wordRepository.save(prev);
            }
        }

        List<ImpostorGamePlayer> alivePlayers = players.stream().filter(ImpostorGamePlayer::isAlive).toList();
        List<String> freshWords = wordBank.drawUniqueWords(alivePlayers.size(), usedNormalized);
        for (int i = 0; i < alivePlayers.size(); i++) {
            ImpostorGamePlayer p = alivePlayers.get(i);
            ImpostorSecretWord sw = new ImpostorSecretWord();
            sw.setGame(game);
            sw.setOwner(p.getUser());
            sw.setWordRound(game.getWordRound());
            sw.setWordText(freshWords.get(i));
            sw.setWordType(p.getRole() == ImpostorRole.IMPOSTOR ? ImpostorWordType.IMPOSTOR : ImpostorWordType.NORMAL);
            sw.setActive(true);
            wordRepository.save(sw);
        }
    }

    // ===== Helpers & Public State Builder (ZERO SECRET LEAKS) =====

    private ImpostorGame lockGame(Long groupId, Long gameId) {
        return gameRepository.findByIdAndGroupIdForUpdate(gameId, groupId)
                .orElseThrow(() -> ApiException.notFound("Partida de Impostor não encontrada neste grupo."));
    }

    private ImpostorGamePlayer requireAlivePlayer(Long gameId, Long userId) {
        ImpostorGamePlayer p = playerRepository.findByGameIdAndUserId(gameId, userId)
                .orElseThrow(() -> ApiException.forbidden("Você não está participando desta partida."));
        if (!p.isAlive()) {
            throw ApiException.forbidden("Jogadores eliminados não podem executar esta ação.");
        }
        return p;
    }

    private void recordEvent(
            ImpostorGame game,
            String eventType,
            User actor,
            ImpostorEquipment equipment,
            String publicSummary,
            String adminDetails,
            boolean publicVisible
    ) {
        ImpostorEvent ev = new ImpostorEvent();
        ev.setGame(game);
        ev.setEventType(eventType);
        ev.setActor(actor);
        ev.setEquipment(equipment);
        ev.setPublicSummary(publicSummary);
        ev.setAdminDetails(adminDetails);
        ev.setPublicVisible(publicVisible);
        eventRepository.save(ev);
    }

    private ImpostorPublicGameState buildPublicState(ImpostorGame game) {
        boolean revealAllRoles = game.getStatus() == ImpostorGameStatus.FINALIZADA;
        List<ImpostorGamePlayer> players = playerRepository.findByGameIdOrderByJoinedAtAsc(game.getId());

        List<ImpostorPublicPlayerView> playerViews = players.stream()
                .map(p -> {
                    // Reveal role ONLY if game is FINALIZADA OR player was ejected by voting!
                    ImpostorRole visibleRole = (revealAllRoles || p.getEliminationCause() == ImpostorEliminationCause.VOTACAO)
                            ? p.getRole()
                            : null;
                    return new ImpostorPublicPlayerView(
                            p.getUser().getId(),
                            p.getUser().getDisplayName(),
                            p.isAlive(),
                            p.getEliminationCause(),
                            visibleRole
                    );
                })
                .toList();

        Instant presenceCutoff = Instant.now().minusSeconds(60);
        List<ImpostorPublicEquipmentView> equipmentViews = gameEquipmentRepository.findByGameIdOrderByIdAsc(game.getId()).stream()
                .map(ge -> {
                    // Mask SABOTAGEM_PROGRAMADA as OPERACIONAL publicly!
                    ImpostorEquipmentStatus publicStatus = ge.getStatus() == ImpostorEquipmentStatus.SABOTAGEM_PROGRAMADA
                            ? ImpostorEquipmentStatus.OPERACIONAL
                            : ge.getStatus();
                    boolean presenceActive = ge.getRepairingBy() != null
                            && ge.getRepairStartedAt() != null
                            && ge.getRepairStartedAt().isAfter(presenceCutoff);
                    return new ImpostorPublicEquipmentView(
                            ge.getId(),
                            ge.getEquipment().getId(),
                            ge.getEquipment().getCode(),
                            ge.getEquipment().getName(),
                            ge.getEquipment().getDescription(),
                            publicStatus,
                            ge.getSabotagedAt(),
                            presenceActive ? ge.getRepairingBy().getId() : null,
                            presenceActive ? ge.getRepairingBy().getDisplayName() : null,
                            presenceActive ? ge.getRepairStartedAt() : null
                    );
                })
                .toList();

        List<ImpostorPublicEliminationView> elimViews = eliminationRepository.findByGameIdOrderByCreatedAtDesc(game.getId()).stream()
                .map(e -> new ImpostorPublicEliminationView(
                        e.getId(),
                        e.getEliminatedUser().getId(),
                        e.getEliminatedUser().getDisplayName(),
                        e.getEquipment() != null ? e.getEquipment().getName() : null,
                        e.getUsedWordText(),
                        e.getWordRound(),
                        e.getCreatedAt()
                ))
                .toList();

        ImpostorPublicMeetingView meetingView = null;
        ImpostorMeeting currentMeeting = meetingRepository.findFirstByGameIdOrderByMeetingNumberDesc(game.getId()).orElse(null);
        if (currentMeeting != null) {
            int aliveCount = (int) players.stream().filter(ImpostorGamePlayer::isAlive).count();
            int votesCast = (int) voteRepository.countByMeetingId(currentMeeting.getId());
            meetingView = new ImpostorPublicMeetingView(
                    currentMeeting.getId(),
                    currentMeeting.getMeetingNumber(),
                    currentMeeting.getStatus(),
                    currentMeeting.getDiscussionEndsAt(),
                    currentMeeting.getVotingEndsAt(),
                    votesCast,
                    aliveCount,
                    currentMeeting.getEjectedUser() != null ? currentMeeting.getEjectedUser().getId() : null,
                    currentMeeting.getEjectedUser() != null ? currentMeeting.getEjectedUser().getDisplayName() : null,
                    currentMeeting.getEjectedRole(),
                    currentMeeting.isWasTie()
            );
        }

        List<ImpostorPublicEventView> eventViews = eventRepository
                .findTop40ByGameIdAndPublicVisibleTrueOrderByCreatedAtDesc(game.getId())
                .stream()
                .map(ev -> new ImpostorPublicEventView(ev.getId(), ev.getEventType(), ev.getPublicSummary(), ev.getCreatedAt()))
                .toList();

        Instant emergencyAvailableAt = game.getStatus() == ImpostorGameStatus.EM_ANDAMENTO
                ? computeEmergencyMeetingAvailableAt(game, currentMeeting)
                : null;

        return new ImpostorPublicGameState(
                game.getId(),
                game.getGroup().getId(),
                game.getName(),
                game.getStatus(),
                game.getImpostorCount(),
                game.getMaxInfectedWords(),
                game.getDiscussionSeconds(),
                game.getVotingSeconds(),
                game.getEliminationAnnounceSeconds(),
                game.getSabotageMinDelaySeconds(),
                game.getSabotageMaxDelaySeconds(),
                game.isAllowSelfVote(),
                game.getTieBreakerRule(),
                game.getWordRound(),
                game.getPhaseEndsAt(),
                emergencyAvailableAt,
                game.getWinnerTeam(),
                game.getWinnerReason(),
                game.getCreatedBy().getId(),
                game.getStartedAt(),
                game.getFinishedAt(),
                playerViews,
                equipmentViews,
                elimViews.isEmpty() ? null : elimViews.get(0),
                elimViews,
                meetingView,
                eventViews
        );
    }

    private Instant computeEmergencyMeetingAvailableAt(ImpostorGame game, ImpostorMeeting latestMeeting) {
        Instant base = null;
        if (latestMeeting != null && latestMeeting.getCompletedAt() != null) {
            base = latestMeeting.getCompletedAt();
        } else if (game.getStartedAt() != null) {
            base = game.getStartedAt();
        }
        return base != null ? base.plusSeconds(EMERGENCY_MEETING_COOLDOWN_SECONDS) : null;
    }

    private void publishImpostor(String type, ImpostorGame game, String message, ImpostorPublicGameState state) {
        realtimeEventService.publishImpostorEventAfterCommit(
                game.getGroup().getId(),
                ImpostorRealtimeEvent.of(type, game.getGroup().getId(), game.getId(), message, state)
        );
    }

    private void publishLobbyAnnouncement(Long groupId, String actorName, boolean active, int playerCount, String message) {
        GameLobbyAnnouncement announcement = new GameLobbyAnnouncement(
                "IMPOSTOR",
                active,
                actorName,
                playerCount,
                null,
                message
        );
        realtimeEventService.publishAfterCommit(
                groupId,
                RealtimeEvent.of("GAME_LOBBY_ANNOUNCEMENT", groupId, 0L, actorName, message, announcement)
        );
    }
}
