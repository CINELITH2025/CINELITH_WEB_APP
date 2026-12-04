import { useEffect, useState } from "react";
import { Swords, Check, X, Sparkles, HelpCircle, Clock3 } from "lucide-react";
import { api, apiErrorMessage } from "../../lib/api";
import useUserStore from "../../store/useUserStore";

const timeLeft = (endsAt) => {
  const ms = Math.max(0, new Date(endsAt).getTime() - Date.now());
  const days = Math.floor(ms / 86400000);
  const hours = Math.floor((ms % 86400000) / 3600000);
  return days ? `${days}d ${hours}h left` : `${hours}h left`;
};

const InteractiveActivities = () => {
  const fetchMe = useUserStore((state) => state.fetchMe);
  const [activities, setActivities] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(null);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  const fetchActivities = async () => {
    const [current, past] = await Promise.all([
      api.get("/activities/current"),
      api.get("/activities/history?limit=5")
    ]);
    return { current: current.data, history: past.data.events || [] };
  };

  const loadActivities = async () => {
    setLoading(true);
    setError("");
    try {
      const result = await fetchActivities();
      setActivities(result.current);
      setHistory(result.history);
    } catch (err) {
      setError(apiErrorMessage(err, "Could not load this week's activities."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetchActivities().then((result) => {
      if (!active) return;
      setActivities(result.current);
      setHistory(result.history);
    }).catch((err) => {
      if (active) setError(apiErrorMessage(err, "Could not load this week's activities."));
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const participate = async (challenge, choiceId) => {
    if (!challenge || challenge.participation || submitting) return;
    setSubmitting(challenge.id);
    setError("");
    try {
      const { data } = await api.post(`/activities/${challenge.id}/participate`, { choiceId });
      setActivities((current) => ({ ...current, [challenge.type]: data.challenge }));
      const past = await api.get("/activities/history?limit=5");
      setHistory(past.data.events || []);
      await fetchMe().catch(() => null);
      setToast(challenge.type === "quiz"
        ? (data.challenge.participation?.isCorrect ? "Correct answer. Your quiz record is saved." : "Answer saved. Check the correct answer below.")
        : "Your vote is counted in today's results.");
      window.setTimeout(() => setToast(""), 3000);
    } catch (err) {
      setError(apiErrorMessage(err, "Could not save your response."));
      if (err.response?.status === 409) await loadActivities();
    } finally {
      setSubmitting(null);
    }
  };

  const renderChoices = (challenge) => challenge.choices.map((choice) => {
    const answered = Boolean(challenge.participation);
    const selected = challenge.participation?.choiceId === choice.id;
    const correct = challenge.type === "quiz" && challenge.correctChoiceId === choice.id;
    const percent = challenge.totalVotes ? Math.round((choice.voteCount / challenge.totalVotes) * 100) : 0;
    const visual = answered && challenge.type === "quiz"
      ? correct ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-300" : selected ? "border-rose-500/50 bg-rose-500/10 text-rose-300" : "border-white/5 bg-white/[0.02] text-gray-500"
      : selected ? "border-[#F5BF26] bg-[#F5BF26]/10 text-[#F5BF26]" : "border-white/10 bg-white/5 text-white hover:border-[#F5BF26]/50 hover:bg-white/10";
    return (
      <button
        key={choice.id}
        type="button"
        disabled={answered || Boolean(submitting)}
        onClick={() => participate(challenge, choice.id)}
        className={`w-full flex items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm font-bold transition-colors disabled:cursor-default ${visual}`}
      >
        {choice.image && <img src={choice.image} alt="" className="h-12 w-9 rounded-md object-cover" />}
        <span className="flex-1">{choice.label}</span>
        {answered && challenge.type === "quiz" && correct && <Check className="h-4 w-4" />}
        {answered && challenge.type === "quiz" && selected && !correct && <X className="h-4 w-4" />}
        {answered && challenge.type === "battle" && <span className="text-xs tabular-nums">{percent}% · {choice.voteCount}</span>}
      </button>
    );
  });

  const card = (challenge, title, Icon) => (
    <article key={challenge?.id || title} className="rounded-3xl border border-white/10 bg-white/5 p-6 shadow-xl">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Icon className="h-5 w-5 text-[#F5BF26]" />
          <span className="text-xs font-bold uppercase tracking-wider text-gray-400">{title}</span>
        </div>
        {challenge && <span className="flex items-center gap-1 text-[11px] text-gray-500"><Clock3 className="h-3 w-3" />{timeLeft(challenge.endsAt)}</span>}
      </div>
      {challenge ? <>
        <h3 className="mb-5 text-lg font-black text-white">{challenge.prompt}</h3>
        <div className="flex flex-col gap-2.5">{renderChoices(challenge)}</div>
        <div className="mt-4 flex items-center justify-between text-[11px] text-gray-500">
          <span>{challenge.type === "quiz" ? `${challenge.totalVotes} answers` : `${challenge.totalVotes} votes`}</span>
          <span>{challenge.periodKey}</span>
        </div>
        {challenge.participation && challenge.type === "quiz" && (
          <p className="mt-3 rounded-xl bg-white/[0.03] p-3 text-center text-xs text-gray-300">
            {challenge.participation.isCorrect ? "Correct! Your answer is saved." : `Correct answer: ${challenge.choices.find((choice) => choice.id === challenge.correctChoiceId)?.label}`}
          </p>
        )}
        {challenge.type === "quiz" && challenge.sourceUrl && (
          <a href={challenge.sourceUrl} target="_blank" rel="noreferrer" className="mt-3 inline-block text-[11px] text-gray-500 underline">Question source</a>
        )}
      </> : <p className="text-sm text-gray-500">{activities === null ? "Loading this activity…" : "No activity is scheduled right now."}</p>}
    </article>
  );

  return (
    <section className="relative mb-12">
      {toast && <div className="fixed left-1/2 top-24 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-[#F5BF26] px-6 py-3.5 text-xs font-black text-black shadow-2xl"><Sparkles className="h-4 w-4 fill-current" />{toast}</div>}
      <h2 className="mb-6 text-xl font-bold text-foreground">Interactive Activities</h2>
      {error && <div role="alert" className="mb-4 flex items-center justify-between rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200"><span>{error}</span><button className="underline" onClick={loadActivities}>Retry</button></div>}
      {loading ? <p className="mb-5 text-sm text-gray-500">Loading this week’s quiz and today’s battle…</p> : null}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {card(activities?.battle, "Movie Battle of the Day", Swords)}
        {card(activities?.quiz, "Weekly Trivia Quiz", HelpCircle)}
      </div>
      {history.length > 0 && <div className="mt-6 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <h3 className="mb-3 text-sm font-bold text-white">Your recent activity</h3>
        <ul className="space-y-2">{history.map((event) => {
          const choice = event.challenge?.choices.find((item) => item.id === event.choiceId)?.label || "response";
          return <li key={event.id} className="flex flex-wrap justify-between gap-2 text-xs text-gray-400">
            <span>{event.type === "quiz_answered" ? "Weekly quiz" : "Movie battle"}: {choice}{event.type === "quiz_answered" ? (event.isCorrect ? " · correct" : " · incorrect") : " · vote recorded"}</span>
            <time dateTime={event.occurredAt}>{new Date(event.occurredAt).toLocaleDateString()}</time>
          </li>;
        })}</ul>
      </div>}
    </section>
  );
};

export default InteractiveActivities;
