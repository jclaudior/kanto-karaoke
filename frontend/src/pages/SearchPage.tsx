import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Disc3,
  Link2,
  Loader2,
  Music2,
  Play,
  Plus,
  Search,
  Sparkles,
  Youtube,
} from 'lucide-react';
import { api, ApiError } from '../api/client';
import { useGroupContext } from '../components/GroupLayout';
import { useToast } from '../context/ToastContext';
import { KARAOKE_GENRES } from '../data/karaokeGenres';
import type { YouTubeVideoResult } from '../types/api';
import { formatDuration } from '../utils/format';

export function SearchPage() {
  const { group, queue, selectedMode, setQueue } = useGroupContext();
  const isPlaylist = selectedMode === 'PLAYLIST';
  const { notify } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [query, setQuery] = useState(searchParams.get('q') ?? '');
  const [results, setResults] = useState<YouTubeVideoResult[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [playingNowVideoId, setPlayingNowVideoId] = useState<string | null>(null);
  const [addedIds, setAddedIds] = useState<Set<string>>(new Set());

  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [resolvingUrl, setResolvingUrl] = useState(false);
  const [expandedGenreId, setExpandedGenreId] = useState<string | null>('sertanejo-raiz');
  const [genreFilter, setGenreFilter] = useState('');

  const isLikelyYouTubeUrl = (text: string) =>
    /(?:youtube\.com\/|youtu\.be\/)/i.test(text.trim());

  const isYouTubePlaylistUrl = (text: string) =>
    /youtube\.com\/playlist\?.*list=/i.test(text.trim()) ||
    (/[?&]list=PL[a-zA-Z0-9_-]+/i.test(text.trim()) && !/youtu\.be\//i.test(text.trim()));

  const runSearch = useCallback(
    async (term: string) => {
      const cleaned = term.trim();
      if (cleaned.length < 2) {
        setError('Digite pelo menos 2 caracteres para pesquisar.');
        return;
      }
      setLoading(true);
      setError(null);
      setHasSearched(true);
      try {
        if (isYouTubePlaylistUrl(cleaned)) {
          const res = await api.queue.importPlaylist(group.id, cleaned, selectedMode);
          setQueue(res.queue);
          setResults([]);
          setHasSearched(false);
          setQuery('');
          setSearchParams({}, { replace: true });
          if (res.addedCount > 0) {
            notify(
              `${res.addedCount} música(s) importada(s) da playlist do YouTube${
                res.skippedCount > 0 ? ` (${res.skippedCount} ignorada(s))` : ''
              }!`,
              'success'
            );
          } else {
            notify('Todas as músicas desta playlist já estão na fila ativa.', 'info');
          }
        } else if (isLikelyYouTubeUrl(cleaned)) {
          const resolved = await api.youtube.resolve(group.id, cleaned);
          setResults([resolved]);
        } else {
          const res = await api.youtube.search(group.id, cleaned, selectedMode);
          setResults(res.items);
        }
      } catch (err) {
        setResults([]);
        setError(err instanceof ApiError ? err.message : 'Erro ao pesquisar no YouTube.');
      } finally {
        setLoading(false);
      }
    },
    [group.id, selectedMode, setQueue, setSearchParams, notify]
  );

  const findAddedPosition = (updatedQueue: typeof queue, videoId: string): number | null => {
    for (let i = updatedQueue.upcomingSongs.length - 1; i >= 0; i--) {
      if (updatedQueue.upcomingSongs[i].videoId === videoId) {
        return i + 1;
      }
    }
    return null;
  };

  const handleAddByUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = youtubeUrl.trim();
    if (!cleaned) return;
    setResolvingUrl(true);
    setError(null);
    try {
      if (isYouTubePlaylistUrl(cleaned)) {
        const res = await api.queue.importPlaylist(group.id, cleaned, selectedMode);
        setQueue(res.queue);
        setYoutubeUrl('');
        if (res.addedCount > 0) {
          notify(
            `${res.addedCount} música(s) importada(s) da playlist do YouTube${
              res.skippedCount > 0 ? ` (${res.skippedCount} ignorada(s))` : ''
            }!`,
            'success'
          );
        } else {
          notify('Todas as músicas desta playlist já estão na fila ativa.', 'info');
        }
        return;
      }

      const video = await api.youtube.resolve(group.id, cleaned);
      const updated = await api.queue.add(
        group.id,
        {
          videoId: video.videoId,
          title: video.title,
          thumbnailUrl: video.thumbnailUrl,
          channelTitle: video.channelTitle,
          durationSeconds: video.durationSeconds,
        },
        selectedMode
      );
      setQueue(updated);
      setAddedIds((prev) => new Set(prev).add(video.videoId));
      setYoutubeUrl('');
      const pos = findAddedPosition(updated, video.videoId);
      notify(
        pos !== null
          ? `"${video.title}" adicionada na ${pos}ª posição ${isPlaylist ? 'da Playlist' : 'da fila do Karaokê'}!`
          : `"${video.title}" adicionada ${isPlaylist ? 'à Playlist' : 'à fila do Karaokê'}!`,
        'success'
      );
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Não foi possível adicionar este link.', 'error');
    } finally {
      setResolvingUrl(false);
    }
  };

  useEffect(() => {
    const initialQ = searchParams.get('q');
    if (initialQ && initialQ.trim().length >= 2) {
      setQuery(initialQ);
      runSearch(initialQ);
    }
  }, [searchParams, runSearch]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = query.trim();
    if (!cleaned) return;
    setSearchParams({ q: cleaned }, { replace: true });
    runSearch(cleaned);
  };

  const handleAdd = async (video: YouTubeVideoResult) => {
    setAddingId(video.videoId);
    try {
      const updated = await api.queue.add(
        group.id,
        {
          videoId: video.videoId,
          title: video.title,
          thumbnailUrl: video.thumbnailUrl,
          channelTitle: video.channelTitle,
          durationSeconds: video.durationSeconds,
        },
        selectedMode
      );
      setQueue(updated);
      setAddedIds((prev) => new Set(prev).add(video.videoId));
      const pos = findAddedPosition(updated, video.videoId);
      notify(
        pos !== null
          ? `"${video.title}" adicionada na ${pos}ª posição ${isPlaylist ? 'da Playlist' : 'da fila do Karaokê'}!`
          : `"${video.title}" adicionada ${isPlaylist ? 'à Playlist' : 'à fila do Karaokê'}!`,
        'success'
      );
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Não foi possível adicionar a música.', 'error');
    } finally {
      setAddingId(null);
    }
  };

  const handlePlayNowFromSearch = async (video: YouTubeVideoResult) => {
    setPlayingNowVideoId(video.videoId);
    try {
      const existing = queue.upcomingSongs.find((s) => s.videoId === video.videoId);
      let targetItemId = existing?.id;

      if (!targetItemId) {
        const afterAdd = await api.queue.add(
          group.id,
          {
            videoId: video.videoId,
            title: video.title,
            thumbnailUrl: video.thumbnailUrl,
            channelTitle: video.channelTitle,
            durationSeconds: video.durationSeconds,
          },
          selectedMode
        );
        setQueue(afterAdd);
        targetItemId = afterAdd.upcomingSongs.find((s) => s.videoId === video.videoId)?.id;
      }

      if (targetItemId) {
        const afterPlay = await api.queue.playNow(group.id, targetItemId);
        setQueue(afterPlay);
        setAddedIds((prev) => new Set(prev).add(video.videoId));
        notify(`Tocando agora na Playlist: "${video.title}"!`, 'success');
      }
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Não foi possível tocar esta música agora.', 'error');
    } finally {
      setPlayingNowVideoId(null);
    }
  };

  const activeVideoIds = new Set<string>([
    ...(queue.currentSong ? [queue.currentSong.videoId] : []),
    ...queue.upcomingSongs.map((s) => s.videoId),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-extrabold text-white">
          {isPlaylist ? 'Pesquisar músicas para a Playlist' : 'Pesquisar músicas (Karaokê)'}
        </h2>
        <p className="text-sm text-zinc-400 mt-1">
          {isPlaylist
            ? 'Busque músicas originais, clipes ou versões ao vivo para tocar na Playlist da festa.'
            : 'Pesquise por nome da música, artista, palavras-chave ou um trecho da letra — buscamos automaticamente a versão karaokê no YouTube.'}
        </p>
      </div>

      {/* Search Form (triggers ONLY on submit, saving YouTube API quota) */}
      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="h-5 w-5 text-zinc-500 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              isPlaylist
                ? 'Ex: "Deixa Acontecer Revelação", "Cheia de Manias" ou qualquer música...'
                : 'Ex: "Evidências", "Legião Urbana" ou "nessa loucura de dizer que não te quero"'
            }
            className={`w-full rounded-2xl border border-white/[0.12] bg-[#161622] pl-12 pr-4 py-3.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 ${
              isPlaylist
                ? 'focus:border-cyan-500 focus:ring-cyan-500/20'
                : 'focus:border-violet-500 focus:ring-violet-500/20'
            }`}
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className={`inline-flex items-center justify-center gap-2 rounded-2xl disabled:opacity-60 px-6 py-3.5 text-sm font-semibold text-white shadow-lg transition-all cursor-pointer shrink-0 ${
            isPlaylist
              ? 'bg-[#0891B2] hover:bg-[#0E7490] shadow-cyan-600/20'
              : 'bg-[#7C3AED] hover:bg-[#6D28D9] shadow-violet-600/20'
          }`}
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
          Pesquisar
        </button>
      </form>

      {/* Direct YouTube URL Paste Bar */}
      <form
        onSubmit={handleAddByUrl}
        className="rounded-2xl border border-white/[0.08] bg-[#14141E] p-3.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
      >
        <div className="relative flex-1">
          <Link2 className="h-4 w-4 text-fuchsia-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="url"
            value={youtubeUrl}
            onChange={(e) => setYoutubeUrl(e.target.value)}
            placeholder="Ou cole o link de um vídeo ou playlist do YouTube (ex: youtube.com/playlist?list=...)"
            className="w-full rounded-xl border border-white/[0.1] bg-[#0D0D14] pl-10 pr-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-fuchsia-500 focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={resolvingUrl || !youtubeUrl.trim()}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-fuchsia-500/35 bg-fuchsia-500/15 hover:bg-fuchsia-500/25 disabled:opacity-50 px-4 py-2.5 text-xs font-semibold text-fuchsia-200 transition-colors cursor-pointer shrink-0"
        >
          {resolvingUrl ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          {resolvingUrl
            ? 'Importando...'
            : isYouTubePlaylistUrl(youtubeUrl)
            ? 'Importar playlist'
            : 'Adicionar por link'}
        </button>
      </form>

      {/* Error State */}
      {error && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 flex items-start gap-3 text-sm text-rose-200">
          <AlertCircle className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Não foi possível completar a pesquisa</p>
            <p className="text-rose-200/80 mt-0.5">{error}</p>
          </div>
        </div>
      )}

      {/* Loading Skeletons */}
      {loading && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-24 rounded-2xl border border-white/[0.06] bg-[#161622] animate-pulse"
            />
          ))}
        </div>
      )}

      {/* Empty Search Result */}
      {!loading && hasSearched && !error && results.length === 0 && (
        <div className="rounded-3xl border border-white/[0.08] bg-[#151520] p-10 text-center space-y-2">
          <Youtube className="h-8 w-8 text-zinc-500 mx-auto" />
          <h3 className="font-display text-lg font-bold text-white">Nenhum vídeo encontrado</h3>
          <p className="text-sm text-zinc-400">
            Tente incluir a palavra "karaokê" ou "instrumental" junto com o nome da música.
          </p>
        </div>
      )}

      {/* Quick Search by Genre (expandable accordion cards) */}
      {!hasSearched && !loading && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-violet-400" />
              <h3 className="font-display text-base font-bold text-white">Pesquisas rápidas por gênero</h3>
            </div>
            <span className="text-xs text-zinc-500">
              {KARAOKE_GENRES.length} gêneros •{' '}
              {KARAOKE_GENRES.reduce((acc, g) => acc + g.songs.length, 0)} clássicos
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {KARAOKE_GENRES.map((genre) => {
              const isOpen = expandedGenreId === genre.id;
              return (
                <div
                  key={genre.id}
                  className={`rounded-2xl border transition-all overflow-hidden ${
                    isOpen
                      ? 'border-violet-500/40 bg-[#171625] md:col-span-2'
                      : 'border-white/[0.08] bg-[#151520] hover:border-white/[0.15]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setExpandedGenreId(isOpen ? null : genre.id);
                      setGenreFilter('');
                    }}
                    className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`h-9 w-9 rounded-xl border flex items-center justify-center shrink-0 ${genre.accentClass}`}
                      >
                        <Disc3 className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="font-display text-sm font-bold text-white">{genre.name}</p>
                        <p className="text-xs text-zinc-400 truncate">{genre.subtitle}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 text-zinc-400">
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-white/[0.06] text-zinc-300">
                        {genre.songs.length}
                      </span>
                      {isOpen ? <ChevronUp className="h-4 w-4 text-violet-300" /> : <ChevronDown className="h-4 w-4" />}
                    </div>
                  </button>

                  {isOpen && (() => {
                    const needle = genreFilter.trim().toLowerCase();
                    const filteredSongs = needle
                      ? genre.songs.filter(
                          (song) =>
                            song.title.toLowerCase().includes(needle) ||
                            song.artist.toLowerCase().includes(needle)
                        )
                      : genre.songs;

                    return (
                      <div className="px-4 pb-4 pt-3 border-t border-white/[0.06] space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="relative flex-1 max-w-sm">
                            <Search className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              value={genreFilter}
                              onChange={(e) => setGenreFilter(e.target.value)}
                              placeholder={`Filtrar em ${genre.name}...`}
                              className="w-full rounded-xl border border-white/[0.09] bg-[#0D0D15] pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none"
                            />
                          </div>
                          <span className="text-[11px] text-zinc-500">
                            {filteredSongs.length} de {genre.songs.length} músicas
                          </span>
                        </div>

                        {filteredSongs.length === 0 ? (
                          <p className="text-xs text-zinc-400 py-4 text-center">
                            Nenhuma música encontrada neste gênero para "{genreFilter}".
                          </p>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 max-h-80 overflow-y-auto pr-1">
                            {filteredSongs.map((song, idx) => (
                              <button
                                key={`${genre.id}-${idx}-${song.title}`}
                                type="button"
                                onClick={() => {
                                  setQuery(song.query);
                                  setSearchParams({ q: song.query }, { replace: true });
                                  runSearch(song.query);
                                }}
                                className="group flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-[#10101A] hover:border-violet-500/45 hover:bg-violet-500/10 px-3 py-2.5 text-left transition-all cursor-pointer"
                              >
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-white truncate group-hover:text-violet-200">
                                    {song.title}
                                  </p>
                                  <p className="text-[11px] text-zinc-400 truncate mt-0.5">{song.artist}</p>
                                </div>
                                <Music2 className="h-3.5 w-3.5 text-zinc-500 group-hover:text-violet-400 shrink-0" />
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Results List */}
      {!loading && results.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs text-zinc-400">
              Mostrando <strong className="text-white">{results.length}</strong> resultado(s){' '}
              {isPlaylist ? 'para a Playlist' : 'de karaokê'}
            </p>
            <button
              type="button"
              onClick={() => {
                setHasSearched(false);
                setResults([]);
                setQuery('');
                setSearchParams({}, { replace: true });
              }}
              className="text-xs font-semibold text-violet-400 hover:text-violet-300 cursor-pointer"
            >
              Ver gêneros musicais
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {results.map((video) => {
            const alreadyInQueue = !group.settings.allowDuplicateSongs && activeVideoIds.has(video.videoId);
            const justAdded = addedIds.has(video.videoId);
            const isAdding = addingId === video.videoId;

            return (
              <div
                key={video.videoId}
                className="flex items-center gap-3.5 rounded-2xl border border-white/[0.08] bg-[#161622] hover:border-white/[0.15] p-3 transition-all"
              >
                <div className="relative w-28 sm:w-32 aspect-video rounded-xl overflow-hidden bg-black shrink-0">
                  <img
                    src={video.thumbnailUrl}
                    alt={video.title}
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                  {video.durationSeconds ? (
                    <span className="absolute bottom-1 right-1 inline-flex items-center gap-0.5 rounded bg-black/80 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      <Clock className="h-2.5 w-2.5" />
                      {formatDuration(video.durationSeconds)}
                    </span>
                  ) : null}
                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  <h3 className="text-sm font-semibold text-white leading-snug line-clamp-2">
                    {video.title}
                  </h3>
                  <p className="text-xs text-zinc-400 truncate">{video.channelTitle}</p>
                </div>

                <div className="flex flex-col sm:flex-row items-end sm:items-center gap-1.5 shrink-0">
                  {isPlaylist && (
                    <button
                      type="button"
                      disabled={playingNowVideoId === video.videoId || isAdding}
                      onClick={() => handlePlayNowFromSearch(video)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/35 bg-cyan-500/15 hover:bg-cyan-500 text-cyan-200 hover:text-black disabled:opacity-50 px-3 py-2.5 text-xs font-semibold transition-all cursor-pointer"
                      title="Colocar no topo e tocar agora na TV"
                    >
                      {playingNowVideoId === video.videoId ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Play className="h-3.5 w-3.5 fill-current" />
                      )}
                      <span>Tocar agora</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isAdding || alreadyInQueue}
                    onClick={() => handleAdd(video)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold transition-all cursor-pointer ${
                      alreadyInQueue || justAdded
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        : isPlaylist
                        ? 'bg-[#0891B2] hover:bg-[#0E7490] text-white'
                        : 'bg-[#7C3AED] hover:bg-[#6D28D9] text-white'
                    } disabled:cursor-not-allowed`}
                  >
                    {isAdding ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : alreadyInQueue || justAdded ? (
                      (() => {
                        const isPlayingNow = queue.currentSong?.videoId === video.videoId;
                        const pos = findAddedPosition(queue, video.videoId);
                        const label = isPlayingNow
                          ? 'Tocando'
                          : pos !== null
                            ? `${pos}ª na fila`
                            : 'Na fila';
                        return (
                          <>
                            <Check className="h-4 w-4" />
                            <span>{label}</span>
                          </>
                        );
                      })()
                    ) : (
                      <>
                        <Plus className="h-4 w-4" />
                        <span>Adicionar</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
          </div>
        </div>
      )}
    </div>
  );
}
