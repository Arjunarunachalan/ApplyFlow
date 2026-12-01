import axios from "axios";

/**
 * Resolves the backend API base URL across environments:
 * - In Vercel server-side runtime / SSR: uses process.env.SERVER_URL (injected via Vercel service binding)
 * - In the browser: uses process.env.NEXT_PUBLIC_API_URL or defaults to "/api" (routed to the server service via top-level rewrites)
 * - In local standalone dev: falls back to http://localhost:5000/api
 */
export const getApiBaseUrl = () => {
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL.replace(/\/+$/, "");
  }
  if (typeof window === "undefined" && process.env.SERVER_URL) {
    return `${process.env.SERVER_URL.replace(/\/+$/, "")}/api`;
  }
  if (typeof window !== "undefined") {
    return "/api";
  }
  return "http://localhost:5000/api";
};

export const API_BASE_URL = getApiBaseUrl();

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: { "Content-Type": "application/json" },
});

let unauthorizedHandler = null;
export const setUnauthorizedHandler = (fn) => {
  unauthorizedHandler = fn;
};

api.interceptors.request.use((config) => {
  if (!config.baseURL) {
    config.baseURL = getApiBaseUrl();
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const url = error?.config?.url || "";
    if (
      status === 401 &&
      typeof unauthorizedHandler === "function" &&
      !url.includes("/auth/login") &&
      !url.includes("/auth/setup") &&
      !url.includes("/auth/status")
    ) {
      unauthorizedHandler();
    }
    return Promise.reject(error);
  },
);

const unwrap = (request) => request.then((response) => response.data);

export const authApi = {
  status: () => unwrap(api.get("/auth/status")),
  setup: (payload) => unwrap(api.post("/auth/setup", payload)),
  login: (payload) => unwrap(api.post("/auth/login", payload)),
  logout: () => unwrap(api.post("/auth/logout")),
  me: () => unwrap(api.get("/auth/me")),
};

export const jobApi = {
  list: (params = {}) => unwrap(api.get("/jobs", { params })),
  summary: () => unwrap(api.get("/jobs/summary")),
  create: (job) => unwrap(api.post("/jobs", job)),
  update: (id, patch) => unwrap(api.patch(`/jobs/${id}`, patch)),
  archive: (id, archived = true) => unwrap(api.patch(`/jobs/${id}/archive`, { archived })),
  remove: (id) => unwrap(api.delete(`/jobs/${id}`)),
  bulkDelete: (jobIds) => unwrap(api.post("/jobs/bulk-delete", { jobIds })),
  setStatus: (id, status) => unwrap(api.patch(`/jobs/${id}/status`, { status })),
  setInterview: (id, interview) => unwrap(api.patch(`/jobs/${id}/interview`, interview)),
  upcomingInterviews: () => unwrap(api.get("/jobs/upcoming-interviews")),
  recalculateScores: () => unwrap(api.post("/jobs/recalculate-scores")),
  importCsv: (file) => {
    const formData = new FormData();
    formData.append("file", file);
    return unwrap(
      api.post("/jobs/import-csv", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      }),
    );
  },
};

export const resumeApi = {
  list: () => unwrap(api.get("/resumes")),
  upload: (file, { title, isDefault } = {}) => {
    const formData = new FormData();
    formData.append("file", file);
    if (title) formData.append("title", title);
    if (isDefault) formData.append("isDefault", "true");
    return unwrap(
      api.post("/resumes", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      }),
    );
  },
  reparse: (id) => unwrap(api.post(`/resumes/${id}/reparse`)),
  setDefault: (id) => unwrap(api.patch(`/resumes/${id}/default`)),
  remove: (id) => unwrap(api.delete(`/resumes/${id}`)),
};

export const applicationApi = {
  list: (status) =>
    unwrap(
      api.get("/applications", {
        params: status && status !== "all" ? { status } : {},
      }),
    ),
  generate: (jobId, options = {}) => unwrap(api.post(`/applications/generate/${jobId}`, options)),
  generateBatch: (payload) => unwrap(api.post("/applications/generate-batch", payload)),
  generateFollowUp: (id) => unwrap(api.post(`/applications/${id}/generate-followup`)),
  approveOnly: (id) => unwrap(api.post(`/applications/${id}/approve`)),
  approveOnlyBatch: (payload) =>
    unwrap(
      api.post(
        "/applications/approve-only-batch",
        Array.isArray(payload) ? { applicationIds: payload } : payload,
      ),
    ),
  approveBatch: (applicationIds) =>
    unwrap(api.post("/applications/approve-batch", { applicationIds })),
  bulkSendPreview: (payload) => unwrap(api.post("/applications/bulk-send-preview", payload)),
  bulkSend: (payload) => unwrap(api.post("/applications/bulk-send", payload)),
  pauseQueue: () => unwrap(api.post("/applications/queue/pause")),
  resumeQueue: () => unwrap(api.post("/applications/queue/resume")),
  cancelQueue: () => unwrap(api.post("/applications/queue/cancel")),
  setStatus: (id, status) =>
    unwrap(api.patch(`/applications/${id}/status`, { status })),
  update: (id, patch) => unwrap(api.patch(`/applications/${id}`, patch)),
  approve: (id) => unwrap(api.post(`/applications/${id}/approve-and-queue`)),
  sendNow: (id) => unwrap(api.post(`/applications/${id}/send-now`)),
  processQueue: () => unwrap(api.post("/applications/process-queue")),
  autoApply: (jobId, options = {}) => unwrap(api.post(`/applications/auto-apply/${jobId}`, options)),
  autoApplyBatch: (payload) => unwrap(api.post("/applications/auto-apply-batch", payload)),
  get exportCsvUrl() {
    return `${getApiBaseUrl()}/applications/export-csv`;
  },
  get exportPdfUrl() {
    return `${getApiBaseUrl()}/applications/export-pdf`;
  },
};

export const importsApi = {
  list: (params = {}) => unwrap(api.get("/imports", { params })),
};

export const screenshotImportApi = {
  upload: (files, { sessionId, source = "upload", sources } = {}) => {
    const formData = new FormData();
    if (sessionId) formData.append("sessionId", sessionId);
    formData.append("source", source);
    if (Array.isArray(sources) && sources.length > 0) {
      formData.append("sources", JSON.stringify(sources));
    }
    files.forEach((file, idx) => {
      const fileName = file.name || `screenshot-${Date.now()}-${idx + 1}.png`;
      formData.append("screenshots", file, fileName);
    });
    return unwrap(
      api.post("/imports/screenshots/upload", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      })
    );
  },
  reorder: (sessionId, orderedIds) =>
    unwrap(api.patch("/imports/screenshots/reorder", { sessionId, orderedIds })),
  remove: (id) => unwrap(api.delete(`/imports/screenshots/${id}`)),
  cancelSession: (sessionId) => unwrap(api.delete(`/imports/screenshots/session/${sessionId}`)),
  extract: (sessionId) => unwrap(api.post("/imports/screenshots/extract", { sessionId })),
  confirm: (payload) => unwrap(api.post("/imports/screenshots/confirm", payload)),
  imageUrl: (id) => `/api/imports/screenshots/${id}/image`,
};

export const settingsApi = {
  get: () => unwrap(api.get("/settings")),
  updateEmail: (payload) => unwrap(api.put("/settings/email", payload)),
  updateAi: (payload) => unwrap(api.put("/settings/ai", payload)),
};

export const profileApi = {
  get: () => unwrap(api.get("/profile")),
  save: (payload) => unwrap(api.put("/profile", payload)),
};

export const analyticsApi = {
  get: () => unwrap(api.get("/analytics")),
  sendDigest: () => unwrap(api.post("/analytics/send-digest")),
};

export const syncApi = {
  run: () => unwrap(api.post("/sync/replies")),
};

export const errorMessage = (error) =>
  error?.response?.data?.error || error?.message || "Something went wrong";
