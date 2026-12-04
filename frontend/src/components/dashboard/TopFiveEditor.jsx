import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Search, Save } from "lucide-react";
import MoviePoster from "../ui/MoviePoster";
import useUserStore from "../../store/useUserStore";
import { apiErrorMessage } from "../../lib/api";

const movieKey = (movie) => `${movie.type === "tv" || movie.type === "series" ? "series" : "movie"}:${movie.id || movie.tvdbId}`;

const TopFiveEditor = () => {
  const user = useUserStore((state) => state.user);
  const searchCatalogTitles = useUserStore((state) => state.searchCatalogTitles);
  const saveTopMovies = useUserStore((state) => state.saveTopMovies);
  const [selected, setSelected] = useState(() => (user?.topMovies?.length ? user.topMovies : user?.favoriteMovies || []).slice(0, 5));
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [resultsForQuery, setResultsForQuery] = useState("");
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) {
      return undefined;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      searchCatalogTitles(term)
        .then((items) => {
          if (!cancelled) {
            setResults(items.filter((item) => !["tv", "series"].includes(item.type)));
            setResultsForQuery(term);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setResults([]);
            setResultsForQuery(term);
          }
        });
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, searchCatalogTitles]);

  const visibleResults = resultsForQuery === query.trim() ? results : [];

  const addMovie = (movie) => {
    setError("");
    if (selected.some((item) => movieKey(item) === movieKey(movie))) return;
    if (selected.length >= 5) {
      setError("Remove a title before adding another. Your list holds five movies.");
      return;
    }
    setSelected((items) => [...items, movie]);
  };

  const moveMovie = (index, offset) => {
    const target = index + offset;
    if (target < 0 || target >= selected.length) return;
    setSelected((items) => {
      const next = [...items];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const handleSave = async () => {
    setError("");
    if (selected.length !== 5) {
      setError("Choose exactly five movies before saving.");
      return;
    }
    setIsSaving(true);
    try {
      await saveTopMovies(selected);
    } catch (saveError) {
      setError(apiErrorMessage(saveError, "Could not save your Top 5 list."));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="mb-10 rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:p-6">
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h3 className="text-lg font-black text-white">Edit your Top 5 Movies</h3>
          <p className="mt-1 text-xs text-gray-400">Add, remove, and reorder the five movies shown on your dashboard.</p>
        </div>
        <button type="button" onClick={handleSave} disabled={isSaving || selected.length !== 5} className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#F5BF26] px-4 py-2.5 text-xs font-black text-black disabled:cursor-not-allowed disabled:opacity-40">
          <Save className="h-4 w-4" /> {isSaving ? "Saving…" : "Save Top 5"}
        </button>
      </div>

      <div className="grid grid-cols-5 gap-2 sm:gap-3">
        {Array.from({ length: 5 }, (_, index) => {
          const movie = selected[index];
          return (
            <div key={movie ? movieKey(movie) : `empty-${index}`} className="min-w-0 rounded-xl border border-[#F5BF26]/20 bg-black/30 p-1.5 sm:p-2">
              <div className="relative aspect-[2/3] overflow-hidden rounded-lg bg-white/5">
                {movie ? <MoviePoster src={movie.image || movie.poster} alt={movie.title} id={movie.id} className="h-full w-full object-cover" /> : <span className="grid h-full place-items-center text-[10px] text-gray-500">Add a movie</span>}
                <span className="absolute left-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-[#F5BF26] text-[10px] font-black text-black">{index + 1}</span>
              </div>
              <p className="mt-2 line-clamp-2 min-h-8 text-[9px] font-bold leading-tight text-white sm:text-xs">{movie?.title || "Empty slot"}</p>
              {movie && <div className="mt-2 flex flex-col gap-1 md:flex-row md:items-center md:justify-between">
                <div className="flex justify-between gap-1">
                  <button type="button" aria-label={`Move ${movie.title} up`} onClick={() => moveMovie(index, -1)} disabled={index === 0} className="rounded bg-white/10 p-1 text-gray-200 disabled:opacity-30"><ArrowUp className="h-3 w-3" /></button>
                  <button type="button" aria-label={`Move ${movie.title} down`} onClick={() => moveMovie(index, 1)} disabled={index === selected.length - 1} className="rounded bg-white/10 p-1 text-gray-200 disabled:opacity-30"><ArrowDown className="h-3 w-3" /></button>
                </div>
                <button type="button" aria-label={`Remove ${movie.title}`} onClick={() => setSelected((items) => items.filter((_, itemIndex) => itemIndex !== index))} className="w-full rounded bg-red-500/15 px-1 py-1 text-center text-[9px] font-bold text-red-300 md:w-auto md:px-1.5 md:py-0 md:text-[10px]">Remove</button>
              </div>}
            </div>
          );
        })}
      </div>

      <label className="mt-6 block text-xs font-bold text-gray-300" htmlFor="top-five-search">Find a movie</label>
      <div className="relative mt-2">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
        <input id="top-five-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by title" className="w-full rounded-xl border border-white/10 bg-black/30 py-3 pl-10 pr-4 text-sm text-white placeholder:text-gray-600 focus:border-[#F5BF26]/50 focus:outline-none" />
      </div>
      {visibleResults.length > 0 && <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {visibleResults.slice(0, 9).map((movie) => {
          const selectedAlready = selected.some((item) => movieKey(item) === movieKey(movie));
          return <button key={movieKey(movie)} type="button" onClick={() => addMovie(movie)} disabled={selectedAlready || selected.length === 5} className="flex min-w-0 items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] p-2 text-left hover:border-[#F5BF26]/40 disabled:cursor-not-allowed disabled:opacity-40">
            <MoviePoster src={movie.image || movie.poster} alt={movie.title} id={movie.id} className="h-14 w-10 shrink-0 rounded object-cover" />
            <span className="line-clamp-2 text-xs font-bold text-white">{movie.title}</span>
          </button>;
        })}
      </div>}
      {query.trim().length >= 2 && resultsForQuery === query.trim() && visibleResults.length === 0 && <p className="mt-3 text-xs text-gray-500">No movie matches found.</p>}
      <p className="mt-3 text-xs text-gray-500">Selected: {selected.length} / 5</p>
      {error && <p role="alert" className="mt-3 text-sm text-red-300">{error}</p>}
    </section>
  );
};

export default TopFiveEditor;
