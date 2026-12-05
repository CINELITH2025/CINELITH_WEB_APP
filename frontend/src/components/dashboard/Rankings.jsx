import { Link } from 'react-router-dom';
import useUserStore from '../../store/useUserStore';
import MoviePoster from '../ui/MoviePoster';

const Rankings = () => {
  const user = useUserStore((state) => state.user);
  const topMovies = (user?.topMovies?.length ? user.topMovies : user?.favoriteMovies || []).slice(0, 5);

  return (
    <section className="mb-12">
      <div className="flex items-end justify-between gap-4 mb-6">
        <div>
          <p className="text-xs text-[#F5BF26] font-bold uppercase tracking-wider">Your taste, ranked</p>
          <h2 className="text-xl font-bold text-foreground mt-1">Top 5 Movies</h2>
        </div>
        <Link to="/profile?tab=Top5" className="text-xs font-bold text-gray-400 hover:text-white">Edit your list</Link>
      </div>
      {topMovies.length ? (
        <div className="grid grid-cols-5 gap-2 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
          {topMovies.map((movie, index) => (
            <Link
              key={`${movie.type}-${movie.id}`}
              to={`/${movie.type === "tv" || movie.type === "series" ? "series" : "movie"}/${movie.id}`}
              aria-label={movie.title || `Top movie ${index + 1}`}
              className="group relative min-w-0 rounded-xl sm:rounded-2xl p-1 sm:p-2 bg-white/[0.03] border border-[#F5BF26]/35 shadow-[0_10px_28px_rgba(0,0,0,0.72),0_0_0_1px_rgba(245,191,38,0.28),0_0_32px_rgba(245,191,38,0.28)] hover:shadow-[0_16px_36px_rgba(0,0,0,0.78),0_0_0_1px_rgba(245,191,38,0.5),0_0_44px_rgba(245,191,38,0.42)] hover:-translate-y-1 transition-all"
            >
              <div className="aspect-[2/3] rounded-lg sm:rounded-xl overflow-hidden">
                <MoviePoster src={movie.image || movie.poster} alt="" id={movie.id} className="w-full h-full object-cover" />
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 text-sm text-gray-400">Choose up to five favorites during onboarding to show them here.</div>
      )}
    </section>
  );
};

export default Rankings;
