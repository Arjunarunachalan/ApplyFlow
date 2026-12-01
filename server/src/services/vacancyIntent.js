export const VACANCY_AVAILABILITY = [
  "ADVERTISED_VACANCY",
  "NO_OPENING",
  "UNSPECIFIED",
];

export const APPLICATION_INTENTS = [
  "TARGETED_VACANCY_APPLICATION",
  "PROACTIVE_JOB_APPLICATION",
];

export const PREFERRED_ROLE_PRIORITY = [
  "Full Stack Developer",
  "MERN Stack Developer",
  "Full Stack JavaScript Developer",
  "React.js + Node.js Developer",
  "Frontend Developer",
  "Frontend Engineer",
  "React.js Developer",
  "Next.js Developer",
];

const NO_OPENING_PATTERNS = [
  /\bno\s+(?:current\s+|active\s+|relevant\s+|developer\s+|software\s+|job\s+)?(?:opening|openings|vacancy|vacancies|position|positions|role|roles)\b/i,
  /\bcurrently\s+no\s+(?:vacancies|openings|jobs|roles|positions)\b/i,
  /\bno\s+developer\s+opening\s+currently\s+listed\b/i,
  /\bno\s+relevant\s+job\s+available\b/i,
  /\bnot\s+(?:currently\s+)?hiring\b/i,
  /\babsence\s+of\s+(?:developer\s+)?roles\b/i,
  /^(?:none|n\/a|na|nil|null|-+|no\s+role|not\s+specified|no\s+vacancy)$/i,
];

const NEGATIVE_EMAIL_PATTERNS = [
  /\bno\s+(?:current\s+|active\s+|relevant\s+)?developer\s+(?:vacancy|vacancies|opening|openings|position|positions|role|roles)\b/i,
  /\bno\s+opening\s+available\b/i,
  /\bregarding\s+no\s+opening\b/i,
  /\bapplication\s+for\s+no\s+(?:opening|developer|vacancy|position)\b/i,
  /\babsence\s+of\s+developer\s+roles\b/i,
  /\bcurrently\s+no\s+(?:jobs|vacancies|openings)\b/i,
  /\bdoes\s+not\s+currently\s+have\s+(?:any\s+)?(?:openings|vacancies)\b/i,
  /\bno\s+developer\s+opening\s+currently\s+listed\b/i,
];

const clean = (value) => (typeof value === "string" ? value.trim() : "");

export function isNoOpeningText(value) {
  const text = clean(value);
  if (!text) return true;
  return NO_OPENING_PATTERNS.some((pattern) => pattern.test(text));
}

export function findNegativeVacancyWording(value) {
  const text = String(value || "");
  for (const pattern of NEGATIVE_EMAIL_PATTERNS) {
    const match = text.match(pattern);
    if (match) return match[0];
  }
  return null;
}

/**
 * Select one strong, relevant developer role from PREFERRED_ROLE_PRIORITY
 * grounded in the candidate's profile/resume and optional company context.
 */
export function selectProactiveRole({ profile = {}, resumeText = "", job = {} } = {}) {
  const candidateCorpus = [
    profile.headline,
    ...(Array.isArray(profile.skills) ? profile.skills : []),
    profile.summary,
    resumeText,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  const companyCorpus = [
    job.jobDescription,
    ...(Array.isArray(job.requiredSkills) ? job.requiredSkills : []),
    job.companyName,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  const hasReact = /\breact(?:\.js|js)?\b/.test(candidateCorpus);
  const hasNext = /\bnext(?:\.js|js)?\b/.test(candidateCorpus);
  const hasNode = /\bnode(?:\.js|js)?\b/.test(candidateCorpus);
  const hasExpress = /\bexpress(?:\.js|js)?\b/.test(candidateCorpus);
  const hasMongo = /\bmongo(?:db)?\b/.test(candidateCorpus);

  // If the company specifically mentions React or Next.js frontend focus and candidate has it
  if (companyCorpus.includes("next.js") && hasNext && !companyCorpus.includes("node")) {
    return "Next.js Developer";
  }
  if (companyCorpus.includes("react") && hasReact && !companyCorpus.includes("node") && !companyCorpus.includes("backend")) {
    return "React.js Developer";
  }

  // If candidate has full MERN stack, prefer Full Stack Developer or MERN Stack Developer
  if (hasMongo && hasExpress && hasReact && hasNode) {
    if (/\bmern\b/.test(companyCorpus) || /\bmern\b/.test(clean(profile.headline).toLowerCase())) {
      return "MERN Stack Developer";
    }
    return "Full Stack Developer";
  }

  if (hasReact && hasNode) {
    return "Full Stack JavaScript Developer";
  }

  if (hasNext) return "Next.js Developer";
  if (hasReact) return "React.js Developer";
  if (/\bfrontend\b/i.test(candidateCorpus)) return "Frontend Developer";

  // Default top priority role
  return PREFERRED_ROLE_PRIORITY[0];
}

/**
 * Separate vacancy availability from application intent.
 * A "No Opening" CSV status NEVER becomes the application role or email subject.
 */
export function classifyVacancyIntent({ job = {}, profile = {}, resumeText = "" } = {}) {
  const rawRole = clean(job.jobRole);
  const rawCsvStatus = clean(job.csvJobStatus || job.jobStatus);

  const roleIsNoOpening = isNoOpeningText(rawRole);
  const statusIsNoOpening = rawCsvStatus ? isNoOpeningText(rawCsvStatus) : false;

  if (roleIsNoOpening || statusIsNoOpening) {
    const selectedApplicationRole = selectProactiveRole({ profile, resumeText, job });
    return {
      vacancyAvailability: "NO_OPENING",
      applicationIntent: "PROACTIVE_JOB_APPLICATION",
      selectedApplicationRole,
    };
  }

  return {
    vacancyAvailability: "ADVERTISED_VACANCY",
    applicationIntent: "TARGETED_VACANCY_APPLICATION",
    selectedApplicationRole: rawRole,
  };
}
