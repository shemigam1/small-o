// Browser-side client for the smallo Go API. Participants' browsers call the
// API directly (LAN deploy), so the base URL must be the host's LAN IP at event
// time — set NEXT_PUBLIC_API_URL. Auth is a JWT carried in the Authorization
// header (no cookies), which keeps CORS simple.

// If NEXT_PUBLIC_API_URL is set, call the API directly at that absolute origin
// (host-dev with a separate API port). If unset, use a RELATIVE base ("") so
// calls go to /api on the same origin — Next then proxies them to the API via
// the rewrite in next.config (the docker/single-origin path: IP-independent, no
// CORS). See next.config.ts and docker-compose.yml.
const configuredBase = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "");
export const API_BASE =
  configuredBase && configuredBase.length > 0 ? configuredBase : "";

const TOKEN_KEY = "smallo_token";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}
export function setToken(t: string) {
  window.localStorage.setItem(TOKEN_KEY, t);
}
export function clearToken() {
  window.localStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, opts: RequestInit = {}): Promise<T> {
  const headers = new Headers(opts.headers);
  headers.set("Content-Type", "application/json");
  const token = getToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const res = await fetch(`${API_BASE}/api${path}`, { ...opts, headers });
  const text = await res.text();
  const body = text ? JSON.parse(text) : null;
  if (!res.ok) {
    throw new ApiError(res.status, body?.error || `request failed (${res.status})`);
  }
  return body as T;
}

// ── types (mirror the Go DTOs) ──────────────────────────────────────────────
export interface User {
  id: string;
  name: string;
  email: string;
  is_admin: boolean;
}
export interface AuthResponse {
  token: string;
  user: User;
}
export interface Problem {
  id: string;
  title: string;
  statement: string;
  constraints: string;
  allowed_languages: string[];
  correctness_points: number;
  complexity_points: number;
  time_limit_ms: number;
  memory_limit_kb: number;
  is_open: boolean;
  created_at: string;
}
export interface Testcase {
  id: string;
  problem_id: string;
  stdin: string;
  expected_stdout: string;
  weight: number;
  hidden: boolean;
  ord: number;
}
export type SubmissionStatus = "PENDING" | "RUNNING" | "DONE" | "ERROR";
export interface Submission {
  id: string;
  user_id: string;
  problem_id: string;
  language: string;
  code: string;
  status: SubmissionStatus;
  correctness_score: number;
  time_points: number;
  space_points: number;
  total_score: number;
  inferred_time_complexity: string;
  inferred_space_complexity: string;
  error_message: string;
  created_at: string;
  graded_at: string | null;
}
export interface TestResult {
  id: string;
  submission_id: string;
  testcase_id: string;
  passed: boolean;
  cpu_time_ms: number;
  memory_kb: number;
  stdout: string;
  stderr: string;
}
// Free "Run" against sample tests (or custom stdin) — no attempt consumed, no
// submission created; results come back synchronously.
export interface RunResult {
  stdout: string;
  stderr: string;
  time_ms: number;
  timed_out: boolean;
}
export interface RunSampleResult extends RunResult {
  ord: number;
  passed: boolean;
  stdin: string;
  expected: string;
}
export type RunResponse =
  | { custom: false; results: RunSampleResult[] }
  | { custom: true; result: RunResult };
export interface EventState {
  id: boolean;
  name: string;
  is_open: boolean;
}
export interface LeaderboardEntry {
  rank: number;
  user_id: string;
  name: string;
  score: number;
  solved: number;
  last_solve_at: string | null;
}
export interface LeaderboardResponse {
  total_problems: number;
  entries: LeaderboardEntry[];
}
export interface MyProblem {
  problem: Problem;
  your_best: number;
  your_correctness: number;
  attempts: number;
}
export interface AdminSubmission {
  id: string;
  language: string;
  status: SubmissionStatus;
  total_score: number;
  correctness_score: number;
  created_at: string;
  user_name: string;
  problem_title: string;
}
export interface Participant {
  id: string;
  name: string;
  email: string;
  is_admin: boolean;
  submission_count: number;
  score: number;
  solved: number;
}
export interface QueueStat {
  queue: string;
  pending: number;
  active: number;
  retry: number;
  processed: number;
  failed: number;
}

// ── auth ────────────────────────────────────────────────────────────────────
export const api = {
  register: (name: string, email: string, password: string) =>
    request<AuthResponse>("/auth/register", {
      method: "POST",
      body: JSON.stringify({ name, email, password }),
    }),
  login: (email: string, password: string) =>
    request<AuthResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  me: () => request<User>("/me"),

  // participant
  getEvent: () => request<EventState>("/event"),
  leaderboard: () => request<LeaderboardResponse>("/leaderboard"),
  myProblems: () => request<MyProblem[]>("/my/problems"),
  listOpenProblems: () => request<Problem[]>("/problems"),
  getProblem: (id: string) =>
    request<{
      problem: Problem;
      samples: Testcase[];
      attempts: number;
      attempt_limit: number;
    }>(`/problems/${id}`),
  runCode: (
    problemId: string,
    language: string,
    code: string,
    customInput?: string
  ) =>
    request<RunResponse>(`/problems/${problemId}/run`, {
      method: "POST",
      body: JSON.stringify({ language, code, custom_input: customInput ?? "" }),
    }),
  createSubmission: (problemId: string, language: string, code: string) =>
    request<Submission>(`/problems/${problemId}/submissions`, {
      method: "POST",
      body: JSON.stringify({ language, code }),
    }),
  getSubmission: (id: string) =>
    request<{ submission: Submission; results: TestResult[] }>(`/submissions/${id}`),

  // admin
  listAllProblems: () => request<Problem[]>("/admin/problems"),
  createProblem: (p: Partial<Problem>) =>
    request<Problem>("/admin/problems", { method: "POST", body: JSON.stringify(p) }),
  updateProblem: (id: string, p: Partial<Problem>) =>
    request<Problem>(`/admin/problems/${id}`, { method: "PUT", body: JSON.stringify(p) }),
  addTestcase: (problemId: string, tc: Partial<Testcase>) =>
    request<Testcase>(`/admin/problems/${problemId}/testcases`, {
      method: "POST",
      body: JSON.stringify(tc),
    }),
  addScalingCase: (
    problemId: string,
    sc: { n: number; stdin: string; expected_stdout: string; ord: number }
  ) =>
    request<unknown>(`/admin/problems/${problemId}/scaling-cases`, {
      method: "POST",
      body: JSON.stringify(sc),
    }),
  listTestcases: (problemId: string) =>
    request<Testcase[]>(`/admin/problems/${problemId}/testcases`),
  adminSubmissions: () => request<AdminSubmission[]>("/admin/submissions"),
  adminParticipants: () => request<Participant[]>("/admin/participants"),
  adminQueues: () => request<QueueStat[]>("/admin/queues"),
  setEvent: (name: string, isOpen: boolean) =>
    request<EventState>("/admin/event", {
      method: "PUT",
      body: JSON.stringify({ name, is_open: isOpen }),
    }),
};
