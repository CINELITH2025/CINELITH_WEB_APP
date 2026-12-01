import ActivityChallenge from "../models/ActivityChallenge.js";

// Editorially written starter content. Challenges are copied into MongoDB when
// first requested, so their wording, choices and source remain stable over time.
const quizBank = [
  {
    prompt: "Who directed the 1968 science-fiction film 2001: A Space Odyssey?",
    choices: ["Stanley Kubrick", "Ridley Scott", "Christopher Nolan", "Denis Villeneuve"],
    correct: 0,
    sourceUrl: "https://www.bfi.org.uk/film/cefccdb2-b558-5623-9c17-72b4be7bd4c1/2001-a-space-odyssey"
  },
  {
    prompt: "Which film won Best Picture at the 2025 Academy Awards?",
    choices: ["Anora", "The Brutalist", "Dune: Part Two", "Conclave"],
    correct: 0,
    sourceUrl: "https://www.oscars.org/oscars/ceremonies/2025"
  },
  {
    prompt: "Who directed Parasite?",
    choices: ["Bong Joon Ho", "Park Chan-wook", "Kim Jee-woon", "Lee Chang-dong"],
    correct: 0,
    sourceUrl: "https://www.oscars.org/oscars/ceremonies/2020"
  },
  {
    prompt: "Which actor played the title character in Charlie Chaplin's The Kid?",
    choices: ["Jackie Coogan", "Buster Keaton", "Harold Lloyd", "Mack Swain"],
    correct: 0,
    sourceUrl: "https://www.bfi.org.uk/film/590bb053-a208-58a0-8a4d-3f822d1a1780/the-kid"
  }
];

const battleBank = [
  {
    prompt: "Which sci-fi epic gets your vote?",
    choices: [
      { id: "dune", label: "Dune: Part Two", image: "/images/poster_4.jpg" },
      { id: "oppenheimer", label: "Oppenheimer", image: "/images/poster_5.jpg" }
    ]
  },
  {
    prompt: "Which modern classic would you rewatch?",
    choices: [
      { id: "parasite", label: "Parasite", image: "/images/parasite.jpg" },
      { id: "pulp-fiction", label: "Pulp Fiction", image: "/images/pulpfiction.jpg" }
    ]
  },
  {
    prompt: "Pick tonight's movie: a romance or a space odyssey?",
    choices: [
      { id: "la-la-land", label: "La La Land", image: "/images/lalaland.jpg" },
      { id: "interstellar", label: "Interstellar", image: "/images/blackhole.jpg" }
    ]
  }
];

const weekWindow = (now) => {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const weekday = (start.getUTCDay() + 6) % 7;
  start.setUTCDate(start.getUTCDate() - weekday);
  const end = new Date(start.getTime() + 7 * 86400000);
  const yearStart = Date.UTC(start.getUTCFullYear(), 0, 1);
  const period = Math.floor((start.getTime() - yearStart) / (7 * 86400000));
  return { start, end, key: start.toISOString().slice(0, 10) };
};

const dayWindow = (now) => {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  return { start, end: new Date(start.getTime() + 86400000), key: start.toISOString().slice(0, 10) };
};

const selectForPeriod = (key, bank) => {
  let hash = 0;
  for (const char of key) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return bank[hash % bank.length];
};

const createIfMissing = async ({ type, period, content }) => {
  let challenge = await ActivityChallenge.findOne({ type, periodKey: period.key }).select("+correctChoiceId");
  if (challenge) return challenge;
  const choices = content.choices.map((choice, index) => ({
    id: typeof choice === "string" ? `choice-${index}` : choice.id,
    label: typeof choice === "string" ? choice : choice.label,
    image: typeof choice === "string" ? "" : choice.image,
    tvdbId: typeof choice === "string" ? null : choice.tvdbId,
    voteCount: 0
  }));
  try {
    challenge = await ActivityChallenge.create({
      type,
      periodKey: period.key,
      prompt: content.prompt,
      choices,
      correctChoiceId: type === "quiz" ? choices[content.correct].id : null,
      startsAt: period.start,
      endsAt: period.end,
      contentSource: "Cinelith editorial",
      sourceUrl: content.sourceUrl || ""
    });
    return challenge;
  } catch (error) {
    if (error.code !== 11000) throw error;
    return ActivityChallenge.findOne({ type, periodKey: period.key });
  }
};

export const getCurrentChallenges = async (now = new Date()) => {
  const week = weekWindow(now);
  const day = dayWindow(now);
  const [quiz, battle] = await Promise.all([
    createIfMissing({ type: "quiz", period: week, content: selectForPeriod(week.key, quizBank) }),
    createIfMissing({ type: "battle", period: day, content: selectForPeriod(day.key, battleBank) })
  ]);
  return { quiz, battle };
};
