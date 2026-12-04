import ActivityChallenge from "../models/ActivityChallenge.js";

const weekWindow = (now) => {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const weekday = (start.getUTCDay() + 6) % 7;
  start.setUTCDate(start.getUTCDate() - weekday);
  const end = new Date(start.getTime() + 7 * 86400000);
  return { start, end, key: start.toISOString().slice(0, 10) };
};

const dayWindow = (now) => {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  return { start, end: new Date(start.getTime() + 86400000), key: start.toISOString().slice(0, 10) };
};

export const getCurrentChallenges = async (now = new Date()) => {
  const week = weekWindow(now);
  const day = dayWindow(now);
  const [quiz, battle] = await Promise.all([
    ActivityChallenge.findOne({
      type: "quiz",
      periodKey: week.key,
      status: "active",
      startsAt: { $lte: now },
      endsAt: { $gt: now }
    }).select("+correctChoiceId"),
    ActivityChallenge.findOne({
      type: "battle",
      periodKey: day.key,
      status: "active",
      startsAt: { $lte: now },
      endsAt: { $gt: now }
    })
  ]);
  return { quiz, battle };
};
