export type WorkArrangement = "remote" | "hybrid" | "onsite";
export type SalaryPeriod = "annual" | "monthly" | "hourly";
export type Confidence = "High" | "Medium" | "Low";
export type OutlookLabel = "Favourable" | "Competitive" | "Hard to fill";
export type RunStatus =
  | "awaiting_clarification"
  | "search_completed"
  | "limited_evidence"
  | "needs_information"
  | "search_failed";

export interface HiringRequest {
  role: string;
  location: string;
  seniority?: string;
  workArrangement?: WorkArrangement;
  currency?: string;
}

export interface SearchPlan {
  country: string;
  titleVariants: string[];
  location: string;
  postedWithinDays: number;
  targetPostings: number;
}

export interface EvidenceCounts {
  retrieved: number;
  relevant: number;
  excluded: number;
}

export interface SearchError {
  code: "HTTP_ERROR" | "NETWORK_ERROR" | "TIMEOUT" | "INVALID_RESPONSE";
  status: number | null;
}

export interface SalaryGroup {
  currency: string;
  period: SalaryPeriod;
  postingCount: number;
  singleBoundCount: number;
  median: number;
  q1: number;
  q3: number;
  postingIds: string[];
}

export interface SalaryBand {
  currency: string;
  period: SalaryPeriod;
  min: number;
  max: number;
  postingCount: number;
  postingIds: string[];
}

export interface MarketStatistics {
  asOf: string;
  sampleSize: number;
  employers: {
    knownPostingCount: number;
    unknownPostingCount: number;
    distinctEmployerCount: number;
    top: { name: string; postingCount: number; postingIds: string[] }[];
  };
  recency: {
    last7Days: number;
    last30Days: number;
    olderThan30Days: number;
    invalidDateCount: number;
    futureDateCount: number;
  };
  salaries: {
    disclosedPostingCount: number;
    disclosurePercentage: number;
    comparablePostingCount: number;
    excluded: {
      missingBounds: number;
      predicted: number;
      unknownPrediction: number;
      invalidBounds: number;
      unknownContext: number;
    };
    groups: SalaryGroup[];
  };
}

export interface SkillFrequency {
  name: string;
  postingCount: number;
  postingPercentage: number;
  postingIds: string[];
}

export interface Insight {
  dimension: "demand" | "compensation" | "skills";
  finding: string;
  confidence: Confidence;
  postingCount: number;
  postingIds: string[];
}

export interface MarketBrief {
  scope: { role: string; location: string; country: string };
  summary: string[];
  statistics: MarketStatistics;
  skills: SkillFrequency[];
  insights: Insight[];
  recommendations: {
    suggestedTitle: string;
    salaryBand: SalaryBand | null;
    topSkills: string[];
  };
  hiringOutlook: { label: OutlookLabel; reason: string };
  runNotes: {
    request: HiringRequest;
    clarificationHistory: { questions: string[]; answer: string }[];
    postingsRetrieved: number;
    postingsAnalysed: number;
    postingsExcluded: number;
    targetPostings: number;
    targetMet: boolean;
    searchAttempts: number;
    broadeningAttempts: number;
    maxSearchCalls: number;
    stopReason: "target_reached" | "call_budget_reached" | "searches_exhausted";
    assumptions: string[];
    limitations: string[];
    attribution: string;
  };
  sources: { id: string; title: string; url: string | null }[];
}

export interface ApiIssue {
  field: string;
  message: string;
}

export interface ScoutResponse {
  threadId: string;
  status: RunStatus;
  request: HiringRequest;
  questions: string[];
  searchPlan: SearchPlan | null;
  evidenceCounts: EvidenceCounts;
  brief: MarketBrief | null;
  markdown: string | null;
  searchError?: SearchError | null;
}
