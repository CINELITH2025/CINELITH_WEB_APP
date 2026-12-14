import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";
import MoviePoster from "../components/ui/MoviePoster";
import useUserStore from "../store/useUserStore";
import { mapPerson } from "../lib/mapUser";

const SearchResults = () => {
  const [params] = useSearchParams();
  const query = params.get("q") || "";
  const searchUniversal = useUserStore((state) => state.searchUniversal);
  const searchUsers = useUserStore((state) => state.searchPeople);
  const isAuthenticated = useUserStore((state) => state.isAuthenticated);
  const [searchState, setSearchState] = useState({ query: "", results: { titles: [], people: [], users: [] }, error: "" });
  const results = searchState.query === query ? searchState.results : { titles: [], people: [], users: [] };
  const loading = Boolean(query.trim()) && searchState.query !== query;
  const error = searchState.query === query ? searchState.error : "";

  useEffect(() => {
    let cancelled = false;
    if (!query.trim()) return undefined;
    const requestedQuery = query.trim();
    Promise.all([
      searchUniversal(requestedQuery),
      isAuthenticated ? searchUsers(requestedQuery).catch(() => []) : Promise.resolve([])
    ]).then(([data, users]) => {
      if (!cancelled) setSearchState({
        query,
        results: { titles: data.titles || [], people: data.people || [], users: users.map(mapPerson) },
        error: ""
      });
    }).catch(() => { if (!cancelled) setSearchState({ query, results: { titles: [], people: [], users: [] }, error: "Search is temporarily unavailable." }); });
    return () => { cancelled = true; };
  }, [query, searchUniversal, searchUsers, isAuthenticated]);

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Navbar />
      <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 md:px-8 py-10">
        <h1 className="text-3xl font-black text-white">Search results</h1>
        <p className="text-sm text-gray-400 mt-2">Movies, TV shows, actors, directors and people for “{query}”</p>
        {loading && <p className="text-gray-400 py-10">Searching the catalog…</p>}
        {error && <p role="alert" className="text-red-400 py-10">{error}</p>}
        {!loading && !error && (
          <>
            <section className="mt-10">
              <h2 className="text-xl font-bold text-white mb-5">Movies & TV Shows <span className="text-gray-500 text-sm">({results.titles.length})</span></h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-5">
                {results.titles.map((item) => <Link key={`${item.type}-${item.id}`} to={`/${item.type === "series" ? "series" : "movie"}/${item.id}`} className="group min-w-0">
                  <div className="aspect-[2/3] overflow-hidden rounded-xl border border-white/10 bg-white/5"><MoviePoster src={item.image || item.poster} alt={item.title} id={item.id} className="w-full h-full object-cover group-hover:scale-105 transition-transform" /></div>
                  <p className="text-sm font-bold text-white truncate mt-2">{item.title}</p><p className="text-xs text-gray-500">{item.year || "Year unavailable"} · {item.type === "series" ? "TV Show" : "Movie"}</p>
                </Link>)}
              </div>
              {!results.titles.length && <p className="text-sm text-gray-500">No matching titles.</p>}
            </section>
            <section className="mt-12">
              <h2 className="text-xl font-bold text-white mb-5">Actors & People <span className="text-gray-500 text-sm">({results.people.length})</span></h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
                {results.people.filter((person) => person.id).map((person) => <Link key={person.id || person.name} to={`/actor/${person.id}?name=${encodeURIComponent(person.name)}`} state={{ actor: person }} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3 hover:border-[#F5BF26]/40">
                  {person.image ? <img src={person.image} alt="" className="w-12 h-12 rounded-full object-cover" /> : <span className="w-12 h-12 rounded-full bg-white/10 grid place-items-center text-[#F5BF26] font-black">{person.name?.slice(0,1)}</span>}
                  <span className="text-sm font-semibold text-white truncate">{person.name}</span>
                </Link>)}
              </div>
              {!results.people.length && <p className="text-sm text-gray-500">No matching people.</p>}
            </section>
            {isAuthenticated && <section className="mt-12">
              <h2 className="text-xl font-bold text-white mb-5">Cinephiles <span className="text-gray-500 text-sm">({results.users.length})</span></h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
                {results.users.map((person) => <Link key={person._id} to={`/people?q=${encodeURIComponent(person.name)}`} className="flex items-center gap-3 border border-white/10 bg-white/[0.03] p-3 hover:border-[#F5BF26]/40">
                  <img src={person.avatar} alt="" className="w-12 h-12 rounded-full object-cover" />
                  <span className="min-w-0"><span className="block truncate text-sm font-semibold text-white">{person.name}</span><span className="block truncate text-xs text-gray-500">{person.handle}</span></span>
                </Link>)}
              </div>
              {!results.users.length && <p className="text-sm text-gray-500">No matching cinephiles.</p>}
            </section>}
          </>
        )}
      </main>
      <Footer />
    </div>
  );
};

export default SearchResults;
