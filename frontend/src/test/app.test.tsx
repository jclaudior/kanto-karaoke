import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { ToastProvider } from '../context/ToastContext';
import { AuthPage } from '../pages/AuthPage';
import { GroupLayout } from '../components/GroupLayout';
import { SearchPage } from '../pages/SearchPage';
import { QueuePage } from '../pages/QueuePage';
import { GamesPage } from '../pages/GamesPage';
import { PasswordPage } from '../pages/PasswordPage';

// Mock STOMP client for unit tests
vi.mock('@stomp/stompjs', () => {
  return {
    Client: class {
      activate() {}
      deactivate() {}
      subscribe() {
        return { unsubscribe() {} };
      }
    },
  };
});

function mockJsonResponse(body: unknown, status = 200) {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
  );
}

describe('KANTO Frontend Flows', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('allows user to login on AuthPage', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url.endsWith('/api/auth/me')) {
        return mockJsonResponse({ code: 'UNAUTHORIZED', message: 'Não autenticado' }, 401);
      }
      if (url.endsWith('/api/auth/login')) {
        return mockJsonResponse({
          id: 1,
          username: 'joao',
          displayName: 'João',
          createdAt: '2026-12-07T20:00:00Z',
        });
      }
      return mockJsonResponse([]);
    });

    render(
      <MemoryRouter initialEntries={['/login']}>
        <ToastProvider>
          <AuthProvider>
            <Routes>
              <Route path="/login" element={<AuthPage />} />
              <Route path="/" element={<div>HOME_OK</div>} />
            </Routes>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/identificador de usuário/i), 'joao');
    await user.type(screen.getByLabelText(/senha/i), 'senha123');
    await user.click(screen.getByRole('button', { name: /entrar no kanto/i }));

    await waitFor(() => {
      expect(screen.getByText('HOME_OK')).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/login',
      expect.objectContaining({ method: 'POST' })
    );
  });

  it('searches YouTube on submit and adds song to queue', async () => {
    const groupDetail = {
      id: 10,
      name: 'Festa de Sábado',
      slug: 'festa-de-sabado',
      inviteCode: 'ABC123',
      adminUserId: 1,
      adminDisplayName: 'João',
      myRole: 'ADMIN',
      queueVersion: 1,
      memberCount: 2,
      pendingSongsCount: 0,
      settings: {
        maxPendingSongsPerUser: 2,
        allowDuplicateSongs: false,
        allowParticipantReorder: true,
        songTransitionSeconds: 10,
        activeMode: 'KARAOKE',
        autoPlayPlaylistWhenKaraokeEmpty: true,
      },
      shareUrl: 'http://localhost:8080/?invite=ABC123',
      createdAt: '2026-12-07T20:00:00Z',
    };

    vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = String(input);
      if (url.endsWith('/api/auth/me')) {
        return mockJsonResponse({ id: 1, username: 'joao', displayName: 'João', createdAt: '2026-12-07T20:00:00Z' });
      }
      if (url.endsWith('/api/groups/10')) return mockJsonResponse(groupDetail);
      if (url.endsWith('/api/groups/10/members')) return mockJsonResponse([]);
      if (url.startsWith('/api/groups/10/queue?')) {
        return mockJsonResponse({ groupId: 10, queueType: 'KARAOKE', queueVersion: 1, currentSong: null, upcomingSongs: [], totalPending: 0 });
      }
      if (url.includes('/api/groups/10/youtube/search')) {
        return mockJsonResponse({
          query: 'Evidências karaokê',
          cached: false,
          items: [
            {
              videoId: 'vid_evidencias',
              title: 'Evidências - Chitãozinho e Xororó (Karaokê)',
              channelTitle: 'Karaokê Brasil',
              thumbnailUrl: 'https://i.ytimg.com/vi/vid_evidencias/mqdefault.jpg',
              durationSeconds: 279,
              embeddable: true,
            },
          ],
        });
      }
      if (url.startsWith('/api/groups/10/queue/items') && init?.method === 'POST') {
        return mockJsonResponse(
          {
            groupId: 10,
            queueVersion: 2,
            currentSong: null,
            upcomingSongs: [
              {
                id: 50,
                groupId: 10,
                videoId: 'vid_evidencias',
                title: 'Evidências - Chitãozinho e Xororó (Karaokê)',
                thumbnailUrl: 'https://i.ytimg.com/vi/vid_evidencias/mqdefault.jpg',
                channelTitle: 'Karaokê Brasil',
                durationSeconds: 279,
                requestedByUserId: 1,
                requestedByDisplayName: 'João',
                position: 1,
                status: 'WAITING',
                errorReason: null,
                createdAt: '2026-12-07T20:01:00Z',
                startedAt: null,
                finishedAt: null,
              },
            ],
            totalPending: 1,
          },
          201
        );
      }
      return mockJsonResponse({});
    });

    render(
      <MemoryRouter initialEntries={['/groups/10/search']}>
        <ToastProvider>
          <AuthProvider>
            <Routes>
              <Route path="/groups/:groupId" element={<GroupLayout />}>
                <Route path="search" element={<SearchPage />} />
              </Route>
            </Routes>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    const user = userEvent.setup();
    const input = await screen.findByPlaceholderText(/evidências/i);
    await user.type(input, 'Evidências karaokê');
    await user.click(screen.getByRole('button', { name: /pesquisar/i }));

    expect(await screen.findByText(/Evidências - Chitãozinho e Xororó/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^adicionar$/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /na fila/i })).toBeInTheDocument();
    });
  });

  it('displays queue, enters reorder mode with drag handles and confirms save', async () => {
    const groupDetail = {
      id: 10,
      name: 'Festa de Sábado',
      slug: 'festa-de-sabado',
      inviteCode: 'ABC123',
      adminUserId: 1,
      adminDisplayName: 'João',
      myRole: 'PARTICIPANT',
      queueVersion: 3,
      memberCount: 2,
      pendingSongsCount: 2,
      settings: {
        maxPendingSongsPerUser: 2,
        allowDuplicateSongs: false,
        allowParticipantReorder: true,
        songTransitionSeconds: 10,
        activeMode: 'KARAOKE',
        autoPlayPlaylistWhenKaraokeEmpty: true,
      },
      shareUrl: 'http://localhost:8080/?invite=ABC123',
      createdAt: '2026-12-07T20:00:00Z',
    };

    const queueState = {
      groupId: 10,
      queueVersion: 3,
      currentSong: null,
      upcomingSongs: [
        {
          id: 101,
          groupId: 10,
          videoId: 'vid_1',
          title: 'Evidências',
          thumbnailUrl: 'https://i.ytimg.com/vi/vid_1/mqdefault.jpg',
          channelTitle: 'Canal 1',
          durationSeconds: 240,
          requestedByUserId: 1,
          requestedByDisplayName: 'João',
          position: 1,
          status: 'WAITING',
          errorReason: null,
          createdAt: '2026-12-07T20:00:00Z',
          startedAt: null,
          finishedAt: null,
        },
        {
          id: 102,
          groupId: 10,
          videoId: 'vid_2',
          title: 'Anna Júlia',
          thumbnailUrl: 'https://i.ytimg.com/vi/vid_2/mqdefault.jpg',
          channelTitle: 'Canal 2',
          durationSeconds: 210,
          requestedByUserId: 2,
          requestedByDisplayName: 'Daniela',
          position: 2,
          status: 'WAITING',
          errorReason: null,
          createdAt: '2026-12-07T20:01:00Z',
          startedAt: null,
          finishedAt: null,
        },
      ],
      totalPending: 2,
    };

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = String(input);
      if (url.endsWith('/api/auth/me')) {
        return mockJsonResponse({ id: 2, username: 'daniela', displayName: 'Daniela', createdAt: '2026-12-07T20:00:00Z' });
      }
      if (url.endsWith('/api/groups/10')) return mockJsonResponse(groupDetail);
      if (url.endsWith('/api/groups/10/members')) return mockJsonResponse([]);
      if (url.startsWith('/api/groups/10/queue?')) return mockJsonResponse(queueState);
      if (url.startsWith('/api/groups/10/queue/reorder') && init?.method === 'PUT') {
        return mockJsonResponse({ ...queueState, queueVersion: 4 });
      }
      return mockJsonResponse({});
    });

    render(
      <MemoryRouter initialEntries={['/groups/10/queue']}>
        <ToastProvider>
          <AuthProvider>
            <Routes>
              <Route path="/groups/:groupId" element={<GroupLayout />}>
                <Route path="queue" element={<QueuePage />} />
              </Route>
            </Routes>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText('Evidências')).toBeInTheDocument();
    expect(screen.getByText('Anna Júlia')).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /organizar fila/i }));

    expect(screen.getByRole('button', { name: /arrastar evidências/i })).toBeInTheDocument();
    const saveBtn = screen.getByRole('button', { name: /salvar nova ordem/i });
    await user.click(saveBtn);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/groups/10/queue/reorder?mode=KARAOKE',
        expect.objectContaining({ method: 'PUT' })
      );
    });
  });

  it('keeps persistent now-playing bar mounted while navigating between Playlist and Sala de Games (Gartic)', async () => {
    const groupDetail = {
      id: 10,
      name: 'Churrasco',
      slug: 'churrasco',
      inviteCode: 'CHUR01',
      adminUserId: 1,
      adminDisplayName: 'João',
      myRole: 'PARTICIPANT',
      queueVersion: 5,
      memberCount: 4,
      pendingSongsCount: 1,
      settings: {
        maxPendingSongsPerUser: 0,
        allowDuplicateSongs: false,
        allowParticipantReorder: true,
        songTransitionSeconds: 10,
        activeMode: 'PLAYLIST',
        autoPlayPlaylistWhenKaraokeEmpty: true,
      },
      shareUrl: 'http://localhost:8080/?invite=CHUR01',
      createdAt: '2026-12-07T20:00:00Z',
    };

    const playlistQueue = {
      groupId: 10,
      queueType: 'PLAYLIST',
      queueVersion: 5,
      currentSong: {
        id: 201,
        groupId: 10,
        queueType: 'PLAYLIST',
        videoId: 'vid_pagode_1',
        title: 'Deixa Acontecer - Grupo Revelação',
        thumbnailUrl: 'https://i.ytimg.com/vi/vid_pagode_1/mqdefault.jpg',
        channelTitle: 'Deck',
        durationSeconds: 240,
        requestedByUserId: 1,
        requestedByDisplayName: 'João',
        position: 0,
        status: 'PLAYING',
        errorReason: null,
        createdAt: '2026-12-07T20:00:00Z',
        startedAt: '2026-12-07T20:01:00Z',
        finishedAt: null,
      },
      upcomingSongs: [],
      totalPending: 0,
    };

    const garticState = {
      groupId: 10,
      status: 'DRAWING',
      roundNumber: 1,
      totalRounds: 3,
      roundDurationSeconds: 80,
      roundEndsAtEpochMs: Date.now() + 60000,
      hostUserId: 1,
      drawerUserId: 1,
      drawerDisplayName: 'João',
      category: 'Comida',
      wordHint: '_ _ _ _ _ _ _ _ _',
      wordLength: 9,
      revealedWord: null,
      secretWord: null,
      players: [
        { userId: 1, displayName: 'João', score: 0, guessedThisRound: false, isDrawer: true, isHost: true },
        { userId: 2, displayName: 'Daniela', score: 0, guessedThisRound: false, isDrawer: false, isHost: false },
      ],
      guesses: [],
      strokes: [],
      winnerDisplayName: null,
    };

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url.endsWith('/api/auth/me')) {
        return mockJsonResponse({ id: 2, username: 'daniela', displayName: 'Daniela', createdAt: '2026-12-07T20:00:00Z' });
      }
      if (url.endsWith('/api/groups/10')) return mockJsonResponse(groupDetail);
      if (url.endsWith('/api/groups/10/members')) return mockJsonResponse([]);
      if (url.includes('/api/groups/10/queue?mode=PLAYLIST')) return mockJsonResponse(playlistQueue);
      if (url.includes('/api/groups/10/queue?mode=KARAOKE')) {
        return mockJsonResponse({ groupId: 10, queueType: 'KARAOKE', queueVersion: 5, currentSong: null, upcomingSongs: [], totalPending: 0 });
      }
      if (url.endsWith('/api/groups/10/gartic')) return mockJsonResponse(garticState);
      return mockJsonResponse({});
    });

    render(
      <MemoryRouter initialEntries={['/groups/10/queue']}>
        <ToastProvider>
          <AuthProvider>
            <Routes>
              <Route path="/groups/:groupId" element={<GroupLayout />}>
                <Route path="queue" element={<QueuePage />} />
                <Route path="games" element={<GamesPage />} />
              </Route>
            </Routes>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    const playerBarBefore = await screen.findByTestId('persistent-now-playing-bar');
    expect(playerBarBefore).toHaveTextContent('Deixa Acontecer - Grupo Revelação');

    const user = userEvent.setup();
    // Navigate to Sala de Games
    await user.click(screen.getAllByRole('link', { name: /sala de games|games/i })[0]);

    expect(await screen.findByRole('heading', { name: /sala de games/i })).toBeInTheDocument();
    expect(await screen.findByPlaceholderText(/o que é o desenho/i)).toBeInTheDocument();

    // Same persistent DOM node remained mounted!
    expect(screen.getByTestId('persistent-now-playing-bar')).toBe(playerBarBefore);

    // Navigate back to Playlist and then back to Sala de Games
    await user.click(screen.getAllByRole('link', { name: /^playlist$/i })[0]);
    expect(await screen.findByRole('heading', { name: /playlist da festa/i })).toBeInTheDocument();
    expect(screen.getByTestId('persistent-now-playing-bar')).toBe(playerBarBefore);

    // Confirm ZERO playback/queue mutation endpoints were ever called
    const calledUrls = fetchMock.mock.calls.map(([u, init]) => `${init?.method ?? 'GET'} ${String(u)}`);
    expect(calledUrls.some((c) => /\/queue\/(start|restart|skip|clear|items)/.test(c))).toBe(false);
  });

  it('allows any participant to reverse a Password score while keeping music player mounted', async () => {
    const groupDetail = {
      id: 10,
      name: 'Churrasco',
      slug: 'churrasco',
      inviteCode: 'CHUR01',
      adminUserId: 1,
      adminDisplayName: 'João',
      myRole: 'PARTICIPANT',
      queueVersion: 5,
      memberCount: 4,
      pendingSongsCount: 0,
      settings: {
        maxPendingSongsPerUser: 0,
        allowDuplicateSongs: false,
        allowParticipantReorder: true,
        songTransitionSeconds: 10,
        activeMode: 'PLAYLIST',
        autoPlayPlaylistWhenKaraokeEmpty: true,
      },
      shareUrl: 'http://localhost:8080/?invite=CHUR01',
      createdAt: '2026-12-07T20:00:00Z',
    };

    const playlistQueue = {
      groupId: 10,
      queueType: 'PLAYLIST',
      queueVersion: 5,
      currentSong: {
        id: 201,
        groupId: 10,
        queueType: 'PLAYLIST',
        videoId: 'vid_pagode_1',
        title: 'Deixa Acontecer - Grupo Revelação',
        thumbnailUrl: 'https://i.ytimg.com/vi/vid_pagode_1/mqdefault.jpg',
        channelTitle: 'Deck',
        durationSeconds: 240,
        requestedByUserId: 1,
        requestedByDisplayName: 'João',
        position: 0,
        status: 'PLAYING',
        errorReason: null,
        createdAt: '2026-12-07T20:00:00Z',
        startedAt: '2026-12-07T20:01:00Z',
        finishedAt: null,
      },
      upcomingSongs: [],
      totalPending: 0,
    };

    const passwordState = {
      matchId: 77,
      groupId: 10,
      status: 'IN_PROGRESS',
      cardsPerTeam: 3,
      startingTeamNumber: 1,
      activeTeamNumber: 1,
      currentTurnNumber: 1,
      winnerTeamId: null,
      winnerTeamName: null,
      tie: false,
      createdAt: '2026-12-10T20:00:00Z',
      finishedAt: null,
      teams: [
        {
          teamId: 1,
          teamNumber: 1,
          name: 'João e Daniela',
          score: 1,
          cardsCompleted: 0,
          players: [
            { userId: 1, displayName: 'João', playerOrder: 0 },
            { userId: 2, displayName: 'Daniela', playerOrder: 1 },
          ],
        },
        {
          teamId: 2,
          teamNumber: 2,
          name: 'Pedro e Mariana',
          score: 0,
          cardsCompleted: 0,
          players: [
            { userId: 3, displayName: 'Pedro', playerOrder: 0 },
            { userId: 4, displayName: 'Mariana', playerOrder: 1 },
          ],
        },
      ],
      currentTurn: {
        turnId: 501,
        turnNumber: 1,
        teamId: 1,
        teamNumber: 1,
        teamName: 'João e Daniela',
        clueGiverUserId: 1,
        clueGiverDisplayName: 'João',
        guesserUserId: 2,
        guesserDisplayName: 'Daniela',
        clueGiverReady: true,
        status: 'ACTIVE',
        correctCount: 1,
        skippedCount: 0,
        pendingCount: 3,
        startedAt: '2026-12-10T20:01:00Z',
        completedAt: null,
        words: [
          { wordId: 1001, wordOrder: 1, wordText: 'Elefante', status: 'CORRECT', activeScoreEventId: 9001 },
          { wordId: 1002, wordOrder: 2, wordText: null, status: 'PENDING', activeScoreEventId: null },
          { wordId: 1003, wordOrder: 3, wordText: null, status: 'PENDING', activeScoreEventId: null },
          { wordId: 1004, wordOrder: 4, wordText: null, status: 'PENDING', activeScoreEventId: null },
        ],
      },
      scoreEvents: [
        {
          eventId: 9001,
          turnId: 501,
          turnNumber: 1,
          wordId: 1001,
          wordText: 'Elefante',
          teamId: 1,
          teamNumber: 1,
          teamName: 'João e Daniela',
          eventType: 'POINT_AWARDED',
          pointsDelta: 1,
          actorUserId: 1,
          actorDisplayName: 'João',
          reversesEventId: null,
          reversed: false,
          reversedByUserId: null,
          reversedByDisplayName: null,
          reversedAt: null,
          canReverse: true,
          createdAt: '2026-12-10T20:02:00Z',
        },
      ],
      stats: { totalTurnsCompleted: 0, totalWordsCorrect: 1, totalWordsSkipped: 0, totalReversals: 0 },
    };

    const reversedState = {
      ...passwordState,
      teams: [
        { ...passwordState.teams[0], score: 0 },
        passwordState.teams[1],
      ],
      scoreEvents: [
        { ...passwordState.scoreEvents[0], reversed: true, canReverse: false, reversedByDisplayName: 'Pedro' },
      ],
    };

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = String(input);
      if (url.endsWith('/api/auth/me')) {
        return mockJsonResponse({ id: 3, username: 'pedro', displayName: 'Pedro', createdAt: '2026-12-07T20:00:00Z' });
      }
      if (url.endsWith('/api/groups/10')) return mockJsonResponse(groupDetail);
      if (url.endsWith('/api/groups/10/members')) return mockJsonResponse([]);
      if (url.includes('/api/groups/10/queue?mode=PLAYLIST')) return mockJsonResponse(playlistQueue);
      if (url.includes('/api/groups/10/queue?mode=KARAOKE')) {
        return mockJsonResponse({ groupId: 10, queueType: 'KARAOKE', queueVersion: 5, currentSong: null, upcomingSongs: [], totalPending: 0 });
      }
      if (url.endsWith('/api/groups/10/password/current')) return mockJsonResponse(passwordState);
      if (url.endsWith('/api/groups/10/password/matches/77/score-events/9001/reverse') && init?.method === 'POST') {
        return mockJsonResponse(reversedState);
      }
      return mockJsonResponse({});
    });

    render(
      <MemoryRouter initialEntries={['/groups/10/games/password']}>
        <ToastProvider>
          <AuthProvider>
            <Routes>
              <Route path="/groups/:groupId" element={<GroupLayout />}>
                <Route path="games/password" element={<PasswordPage />} />
              </Route>
            </Routes>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    const playerBar = await screen.findByTestId('persistent-now-playing-bar');
    expect(playerBar).toHaveTextContent('Deixa Acontecer - Grupo Revelação');

    // Pedro (opposing team, PARTICIPANT) clicks "Reverter ponto"
    const user = userEvent.setup();
    const reverseButtons = await screen.findAllByRole('button', { name: /reverter ponto/i });
    await user.click(reverseButtons[0]);

    // Confirmation modal opens identifying word and team
    expect(await screen.findByText(/reverter pontuação\?/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /confirmar reversão/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/groups/10/password/matches/77/score-events/9001/reverse',
        expect.objectContaining({ method: 'POST' })
      );
    });
    expect(screen.getByTestId('persistent-now-playing-bar')).toBe(playerBar);
  });
});
