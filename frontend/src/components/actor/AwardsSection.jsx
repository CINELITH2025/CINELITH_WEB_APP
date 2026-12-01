import { Trophy } from 'lucide-react';

const AwardsSection = ({ awards }) => {
  return (
    <section className="my-16 px-4 md:px-6">
      <h2 className="text-2xl font-black text-white tracking-tight mb-2">Awards & Nominations</h2>
      <p className="text-xs text-gray-500 mb-8">Award records provided by TheTVDB. Category, result, and year are shown only when available.</p>

      <div className="flex flex-col gap-4">
        {awards.length === 0 && (
          <p className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-sm text-gray-400">
            TheTVDB currently has no award records for this person.
          </p>
        )}
        {awards.map((award, index) => (
          <div 
            key={index} 
            className="flex items-center justify-between bg-white/5 border border-white/10 p-5 rounded-2xl hover:border-[#F5BF26]/30 hover:bg-white/10 transition-all duration-300 shadow-lg group"
          >
            {/* Left Side: Icon & Details */}
            <div className="flex items-center gap-5">
              <div className="p-3.5 bg-white/5 rounded-xl border border-white/5 shadow-inner text-[#F5BF26] group-hover:scale-105 transition-transform duration-300">
                <Trophy className="w-5 h-5" />
              </div>
              <div className="flex flex-col">
                <h3 className="font-bold text-white text-sm md:text-base mb-1">
                  {award.title}
                </h3>
                {(award.category || award.details) && (
                  <p className="text-xs text-gray-400 font-medium">
                    {[award.category, award.details].filter(Boolean).join(" · ")}
                  </p>
                )}
              </div>
            </div>

            {/* Right Side: Year */}
            <div className="flex items-center gap-3 shrink-0 ml-4">
              {typeof award.isWinner === "boolean" && (
                <span className={`rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-wider ${award.isWinner ? "bg-[#F5BF26]/15 text-[#F5BF26]" : "bg-white/10 text-gray-300"}`}>
                  {award.isWinner ? "Winner" : "Nominee"}
                </span>
              )}
              {award.year && <span className="text-sm font-black text-[#F5BF26]">{award.year}</span>}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};

export default AwardsSection;
