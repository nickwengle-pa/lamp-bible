/**
 * Resilience Reset: 31 days, each pairing a Psalm with that day's Proverb,
 * plus a prayer, a thanks, and a daily challenge.
 *
 * Content is copied as-is from Nick's original Resilience Reset app
 * (github.com/nickwengle-pa/resilience-reset).
 */

export interface ResilienceDay {
  day: number;
  psalm: number;
  proverb: number;
  /** Short name shown in the challenge picker */
  title: string;
  challenge: string;
  /** Safety note shown under the challenge (the fasting days) */
  note?: string;
  /** The challenge is to invite a friend, so show a share button */
  sharePage?: boolean;
}

export const RESILIENCE_DAYS: readonly ResilienceDay[] = [
  { day: 1, psalm: 1, proverb: 1, title: "A day of fasting", challenge: "Fast from food for the entire day.", note: "If you have a health condition, take medication with food, or are unsure, check with your doctor first. You can fast from one meal, or from coffee, TV, or your phone, instead." },
  { day: 2, psalm: 8, proverb: 2, title: "Unplug for the day", challenge: "Do not consume any news or social media today." },
  { day: 3, psalm: 16, proverb: 3, title: "Make room for prayer", challenge: "Set aside ten minutes to pray without your phone nearby." },
  { day: 4, psalm: 18, proverb: 4, title: "Encourage someone", challenge: "Call or text a brother in Christ to encourage him." },
  { day: 5, psalm: 19, proverb: 5, title: "Share a devotional", challenge: "Lead your family in a devotional today." },
  { day: 6, psalm: 23, proverb: 6, title: "Carry a verse", challenge: "Write a verse on a card and carry it with you all day." },
  { day: 7, psalm: 24, proverb: 7, title: "Pray through a decision", challenge: "Journal one decision you need wisdom for and pray over it." },
  { day: 8, psalm: 27, proverb: 8, title: "Learn a verse by heart", challenge: "Memorize one verse and recite it at least 3x today." },
  { day: 9, psalm: 32, proverb: 9, title: "Mail a note", challenge: "Mail a note of encouragement to a friend/family member." },
  { day: 10, psalm: 34, proverb: 10, title: "Share the gospel", challenge: "Share the Gospel with at least one person today." },
  { day: 11, psalm: 37, proverb: 11, title: "Trade a meal for prayer", challenge: "Fast from food for at least one meal and dedicate that time to prayer.", note: "If you have a health condition, take medication with food, or are unsure, check with your doctor first. You can fast from one meal, or from coffee, TV, or your phone, instead." },
  { day: 12, psalm: 42, proverb: 12, title: "Ask for wisdom", challenge: "Ask God for wisdom in one area of struggle and write down what comes to mind." },
  { day: 13, psalm: 46, proverb: 13, title: "Offer to help", challenge: "Ask someone what would make their day easier, then help if you can." },
  { day: 14, psalm: 51, proverb: 14, title: "Practice forgiveness", challenge: "Forgive one person you've been holding bitterness toward." },
  { day: 15, psalm: 55, proverb: 15, title: "Do something kind", challenge: "Do a visible, random act of kindness that points to Christ." },
  { day: 16, psalm: 62, proverb: 16, title: "Pray through a worry", challenge: "Replace worry with prayer for one specific burden." },
  { day: 17, psalm: 63, proverb: 17, title: "Remember God's promises", challenge: "Write down 3 promises of God that give you hope." },
  { day: 18, psalm: 73, proverb: 18, title: "Listen to God", challenge: "Read a short passage twice and sit quietly with a phrase that stays with you." },
  { day: 19, psalm: 84, proverb: 19, title: "Honor someone", challenge: "Honor someone publicly (at work, family, church)." },
  { day: 20, psalm: 91, proverb: 20, title: "Pray for a missionary", challenge: "Pray for one missionary or mission field today." },
  { day: 21, psalm: 95, proverb: 21, title: "Go a day without complaining", challenge: "Go an entire day without complaining or grumbling." },
  { day: 22, psalm: 96, proverb: 22, title: "Give something away", challenge: "Choose something useful you can give to someone who needs it." },
  { day: 23, psalm: 100, proverb: 23, title: "Listen to a friend", challenge: "Ask someone how they're really doing, and listen." },
  { day: 24, psalm: 103, proverb: 24, title: "Take one step of faith", challenge: "Identify one area where you're not surrendered fully to God and take action." },
  { day: 25, psalm: 112, proverb: 25, title: "Make time to reflect", challenge: "Take a break from busyness and spend 30 minutes in quiet reflection." },
  { day: 26, psalm: 120, proverb: 26, title: "Notice God's creation", challenge: "Sit outside for a few minutes and thank God for something you notice." },
  { day: 27, psalm: 121, proverb: 27, title: "Invite someone to church", challenge: "Invite a family to church this week." },
  { day: 28, psalm: 127, proverb: 28, title: "Reflect on your faith", challenge: "Write down what \"finishing the race\" looks like for you and your faith." },
  { day: 29, psalm: 133, proverb: 29, title: "Encourage your pastor", challenge: "Get your pastor's email, and send him a message of encouragement." },
  { day: 30, psalm: 139, proverb: 30, title: "Set aside a distraction", challenge: "Set aside a familiar distraction for the day and use the time to pray." },
  { day: 31, psalm: 150, proverb: 31, title: "Invite a friend", challenge: "Send this page to a friend and invite them to complete a challenge with you.", sharePage: true }
];

export const RESILIENCE_LENGTH = RESILIENCE_DAYS.length;

/** The four things to check off each day, in the order they appear. */
export const RESILIENCE_TASKS = ["read", "pray", "thanks", "challenge"] as const;
export type ResilienceTask = (typeof RESILIENCE_TASKS)[number];

export const resilienceDayId = (day: number) => `d${day}`;
export const resilienceTaskMarker = (day: number, task: ResilienceTask) => `d${day}-${task}`;

/** Text fields saved per day. */
export const resiliencePrayField = (day: number) => `d${day}-pray`;
export const resilienceThanksField = (day: number) => `d${day}-thanks`;
/** Which of the 31 challenges the reader picked for this day ("1".."31"). */
export const resilienceChallengeField = (day: number) => `d${day}-challenge`;
/** The local date the reader pressed Start Day 1, as YYYY-MM-DD. */
export const RESILIENCE_START_FIELD = "start";

export const RESILIENCE_DAY_IDS = RESILIENCE_DAYS.map((d) => resilienceDayId(d.day));
export const RESILIENCE_MARKER_IDS = RESILIENCE_DAYS.flatMap((d) =>
  RESILIENCE_TASKS.map((t) => resilienceTaskMarker(d.day, t))
);

const DAY_FIELD = /^d([1-9]|[12]\d|3[01])-(pray|thanks|challenge)$/;

/** Server and client check for a saved field. See PlanDefinition.cleanField. */
export function cleanResilienceField(key: string, value: string): string | null {
  if (key === RESILIENCE_START_FIELD) {
    if (value === "") return "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) return null;
    return value;
  }
  const m = DAY_FIELD.exec(key);
  if (!m || Number(m[1]) > RESILIENCE_LENGTH) return null;
  if (m[2] === "challenge") {
    if (value === "") return "";
    const n = Number(value);
    return Number.isInteger(n) && n >= 1 && n <= RESILIENCE_LENGTH ? String(n) : null;
  }
  return value.slice(0, 120);
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function utcMidnight(date: Date): number {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
}

/**
 * Which day of the plan "now" is, counting the start date as Day 1.
 * Can be past 31 once the plan is over. Null when the plan has not started.
 */
export function resiliencePlanDayRaw(start: string | undefined, now: Date): number | null {
  if (!start) return null;
  const startMs = Date.parse(start); // YYYY-MM-DD parses as UTC midnight
  if (Number.isNaN(startMs)) return null;
  return Math.max(1, 1 + Math.round((utcMidnight(now) - startMs) / MS_PER_DAY));
}
