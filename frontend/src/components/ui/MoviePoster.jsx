import { useState } from 'react';
import { Clapperboard } from 'lucide-react';
import { getOptimizedImageUrl } from '../../lib/image';

const MoviePoster = ({
  src,
  alt = "Movie Poster",
  className = "w-full h-full object-cover",
  size = "w185",
  priority = false
}) => {
  const candidateUrl = src ? getOptimizedImageUrl(src, size) : null;
  const [failedUrls, setFailedUrls] = useState([]);
  const [loadedSrc, setLoadedSrc] = useState(null);
  const currentSrc = candidateUrl && failedUrls.includes(candidateUrl) ? null : candidateUrl;
  const hasError = !currentSrc;
  const loaded = loadedSrc === currentSrc;

  const handleError = () => {
    setFailedUrls((failed) => failed.includes(currentSrc) ? failed : [...failed, currentSrc]);
  };

  return (
    <div className="relative w-full h-full bg-[#121018] overflow-hidden select-none">
      {/* Lightweight pulse skeleton while image streams */}
      {!loaded && !hasError && (
        <div className="absolute inset-0 bg-white/5 animate-pulse flex items-center justify-center">
          <Clapperboard className="w-6 h-6 text-white/10" />
        </div>
      )}

      {hasError ? (
        <div className="w-full h-full flex flex-col items-center justify-center p-3 text-center bg-white/5 text-gray-500">
          <Clapperboard className="w-7 h-7 mb-1 text-white/20" strokeWidth={1.5} />
          <span className="text-[10px] text-gray-500 font-medium line-clamp-1">{alt}</span>
        </div>
      ) : (
        <img
          src={currentSrc}
          alt={alt}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={() => setLoadedSrc(currentSrc)}
          onError={handleError}
          className={`${className} transition-opacity duration-300 ${loaded ? "opacity-100" : "opacity-0"}`}
        />
      )}
    </div>
  );
};

export default MoviePoster;
