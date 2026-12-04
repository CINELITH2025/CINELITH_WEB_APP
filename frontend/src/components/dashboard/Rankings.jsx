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
            <Link key={`${movie.type}-${movie.id}`} to={`/${movie.type === "tv" || movie.type === "series" ? "series" : "movie"}/${movie.id}`} className="group relative min-w-0 rounded-xl sm:rounded-2xl p-1 sm:p-2 bg-white/[0.03] border border-[#F5BF26]/30 shadow-[0_0_18px_rgba(245,191,38,0.12)] sm:shadow-[0_0_24px_rgba(245,191,38,0.14)] hover:shadow-[0_0_30px_rgba(245,191,38,0.28)] hover:-translate-y-1 transition-all">
              <div className="aspect-[2/3] rounded-lg sm:rounded-xl overflow-hidden">
                <MoviePoster src={movie.image || movie.poster} alt={movie.title} id={movie.id} className="w-full h-full object-cover" />
              </div>
              <span className="absolute top-2 left-2 sm:top-4 sm:left-4 rounded-full bg-[#F5BF26] text-black text-[9px] sm:text-xs font-black w-5 h-5 sm:w-7 sm:h-7 grid place-items-center shadow-lg">{index + 1}</span>
              <p className="line-clamp-2 text-[9px] leading-tight sm:text-sm sm:leading-normal font-bold text-white mt-2 sm:mt-3 px-0.5 sm:px-1">{movie.title}</p>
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
