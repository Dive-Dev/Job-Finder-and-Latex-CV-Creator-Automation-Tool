import axios from 'axios'

const API_BASE = '/api'

// Resilient Axios instance with timeouts and retry configuration
const apiClient = axios.create({
  baseURL: API_BASE,
  timeout: 35000,
  headers: {
    'Content-Type': 'application/json',
  },
})

// In-flight GET request deduplication cache to prevent duplicate bursts
const inFlightRequests = new Map()

apiClient.interceptors.request.use((config) => {
  if (config.method === 'get' && !config._skipDedup) {
    const paramStr = new URLSearchParams(config.params || {}).toString()
    const key = `${config.url}?${paramStr}`
    if (inFlightRequests.has(key)) {
      config.adapter = () => inFlightRequests.get(key)
    } else {
      const defaultAdapter = axios.getAdapter(config.adapter || axios.defaults.adapter)
      config.adapter = (cfg) => {
        const promise = defaultAdapter(cfg)
        inFlightRequests.set(key, promise)
        return promise
      }
    }
  }
  return config
})

// Response interceptor with exponential backoff retry on transient 503/504/network errors
apiClient.interceptors.response.use(
  (response) => {
    if (response.config?.method === 'get') {
      const paramStr = new URLSearchParams(response.config.params || {}).toString()
      const key = `${response.config.url}?${paramStr}`
      inFlightRequests.delete(key)
    }
    return response
  },
  async (error) => {
    const config = error.config
    if (config?.method === 'get') {
      const paramStr = new URLSearchParams(config.params || {}).toString()
      const key = `${config.url}?${paramStr}`
      inFlightRequests.delete(key)
    }

    // Check if request is retryable (transient network error or 503/504)
    if (config) {
      config.retryCount = config.retryCount || 0
      const isTransient = !error.response || error.response.status === 503 || error.response.status === 504
      if (isTransient && config.retryCount < 2) {
        config.retryCount += 1
        const backoff = Math.pow(2, config.retryCount) * 500
        await new Promise((resolve) => setTimeout(resolve, backoff))
        return apiClient(config)
      }
    }

    return Promise.reject(error)
  }
)

export const api = {
  // Health & Stats
  getHealth: () => apiClient.get('/health').then(res => res.data),
  getStats: () => apiClient.get('/stats').then(res => res.data),
  getJobs: (params = {}) => apiClient.get('/jobs', { params }).then(res => res.data),
  deduplicateJobs: () => apiClient.post('/jobs/deduplicate').then(res => res.data),
  addJob: (job) => apiClient.post('/jobs', job).then(res => res.data),
  updateJobStatus: (id, status) => apiClient.patch(`/jobs/${id}/status`, { status }).then(res => res.data),
  updateJobDetails: (id, details) => apiClient.patch(`/jobs/${id}`, details).then(res => res.data),
  deleteJob: (id) => apiClient.delete(`/jobs/${encodeURIComponent(id)}`).then(res => res.data),
  deleteJobsBatch: (job_ids) => apiClient.post('/jobs/batch-delete', { job_ids }).then(res => res.data),
  updateJobsBatchStatus: (job_ids, status) => apiClient.patch('/jobs/batch-status', { job_ids, status }).then(res => res.data),

  // Scrapers & Free MCP Engine
  scrapeMcp: (payload) => apiClient.post('/scrape/mcp', payload, { timeout: 60000 }).then(res => res.data),
  scrapeMcpUrl: (payload) => apiClient.post('/scrape/mcp-url', payload, { timeout: 30000 }).then(res => res.data),
  scrapeUrlMcp: (payload) => apiClient.post('/scrape/mcp-url', payload, { timeout: 30000 }).then(res => res.data),
  getMcpTools: () => apiClient.get('/mcp/tools').then(res => res.data),
  scrapeLinkedIn: (payload) => apiClient.post('/scrape/linkedin', payload, { timeout: 60000 }).then(res => res.data),
  scrapeGoogle: (payload) => apiClient.post('/scrape/google', payload, { timeout: 45000 }).then(res => res.data),
  scrapeCompany: (payload) => apiClient.post('/scrape/company', payload, { timeout: 60000 }).then(res => res.data),

  // Coder Skill & Job Skill AI Suite
  runCoderSkill: (payload) => apiClient.post('/ai/coder-skill', payload, { timeout: 45000 }).then(res => res.data),
  runJobSkill: (payload) => apiClient.post('/ai/job-skill', payload, { timeout: 45000 }).then(res => res.data),

  // Contacts & Outreach
  getContacts: (company) => apiClient.get('/contacts', { params: { company } }).then(res => res.data),
  searchContacts: (payload) => apiClient.post('/contacts/search', payload, { timeout: 45000 }).then(res => res.data),
  saveContact: (contact) => apiClient.post('/contacts', contact).then(res => res.data),
  updateContactStatus: (id, status) => apiClient.patch(`/contacts/${id}/status`, { status }).then(res => res.data),
  deleteContact: (id) => apiClient.delete(`/contacts/${id}`).then(res => res.data),
  generateContactOutreach: (payload) => apiClient.post('/contacts/outreach', payload, { timeout: 30000 }).then(res => res.data),

  // Candidate Profile & Simple Login
  getProfile: (user_id) => apiClient.get('/profile', { params: { user_id } }).then(res => res.data),
  saveProfile: (profile) => apiClient.post('/profile', profile).then(res => res.data),
  parseResume: (resume_text) => apiClient.post('/profile/parse-resume', { resume_text }, { timeout: 30000 }).then(res => res.data),
  loginUser: (credentials) => apiClient.post('/profile/login', credentials).then(res => res.data),

  // LaTeX CV & Studio
  generateLatexCV: (payload) => apiClient.post('/latex/generate', payload, { timeout: 35000 }).then(res => res.data),
  compileLatex: (payload) => apiClient.post('/latex/compile', payload, { timeout: 35000 }).then(res => res.data),
  viewLatexFile: (filename) => apiClient.get(`/latex/view/${encodeURIComponent(filename)}`).then(res => res.data),

  // Cover Letter Studio
  generateCoverLetter: (payload) => apiClient.post('/cover-letter/generate', payload, { timeout: 35000 }).then(res => res.data),
  viewCoverLetter: (filename) => apiClient.get(`/cover-letter/view/${encodeURIComponent(filename)}`).then(res => res.data),

  // Job Validation & Structured Preparation
  validateJobUrl: (url) => apiClient.post('/jobs/validate-url', { url }, { timeout: 25000 }).then(res => res.data),
  prepareJd: (payload) => apiClient.post('/jobs/prepare-jd', payload, { timeout: 25000 }).then(res => res.data),
  fetchJobJd: (jobId) => apiClient.post(`/jobs/${encodeURIComponent(jobId)}/fetch-jd`, {}, { timeout: 25000 }).then(res => res.data),

  // AI & ATS Analyzer
  analyzeJd: (payload) => apiClient.post('/ai/analyze-jd', payload, { timeout: 30000 }).then(res => res.data),
  tailorCv: (payload) => apiClient.post('/ai/tailor-cv', payload, { timeout: 45000 }).then(res => res.data),

  // Autonomous Agent & Local Model
  getAgentConfig: () => apiClient.get('/agent/config').then(res => res.data),
  saveAgentConfig: (cfg) => apiClient.post('/agent/config', cfg).then(res => res.data),
  testLocalModel: (payload) => apiClient.post('/agent/test-local-model', payload, { timeout: 20000 }).then(res => res.data),
  testAgentLlm: (payload) => apiClient.post('/agent/test-local-model', payload, { timeout: 20000 }).then(res => res.data),
  runAgent: (payload) => apiClient.post('/agent/run', payload, { timeout: 25000 }).then(res => res.data),
  startAgent: (payload) => apiClient.post('/agent/run', payload, { timeout: 25000 }).then(res => res.data),
  getAgentStatus: () => apiClient.get('/agent/status').then(res => res.data),
  stopAgent: () => apiClient.post('/agent/stop').then(res => res.data),

  // Integrations & Settings
  syncSheets: () => apiClient.post('/sheets/sync').then(res => res.data),
  saveSettings: (payload) => apiClient.post('/settings', payload).then(res => res.data),

  // Company Deep Intelligence (Human Crawler)
  researchCompany: (payload) => apiClient.post('/company/research', payload, { timeout: 45000 }).then(res => res.data),
  listCompanyResearch: () => apiClient.get('/company/research').then(res => res.data),
  getCompanyResearch: (company) => apiClient.get(`/company/research/${encodeURIComponent(company)}`).then(res => res.data),
  deleteCompanyResearch: (company) => apiClient.delete(`/company/research/${encodeURIComponent(company)}`).then(res => res.data),

  // People Intelligence (Apollo / Hunter / RocketReach style)
  searchPeople: (payload) => apiClient.post('/people/search', payload, { timeout: 30000 }).then(res => res.data),
  getDomainPattern: (company, domain) => apiClient.get('/people/domain-pattern', { params: { company, domain } }).then(res => res.data),

  // Referral Email Sender Engine
  sendReferralEmail: (payload) => apiClient.post('/email/send', payload, { timeout: 20000 }).then(res => res.data),
  testSmtp: (payload) => apiClient.post('/email/test-smtp', payload, { timeout: 15000 }).then(res => res.data),
  getSmtpConfig: () => apiClient.get('/email/config').then(res => res.data),

  // Interview & Preparation Studio
  generateInterviewPrep: (payload) => apiClient.post('/interview/prep', payload, { timeout: 40000 }).then(res => res.data),

  // Agent Auto-Training & Continuous Learning
  trainAgent: () => apiClient.post('/agent/train', {}, { timeout: 60000 }).then(res => res.data),
  getAgentTrainStatus: () => apiClient.get('/agent/train-status').then(res => res.data),

  // Browser Agent & Human Approval Snapshots
  getBrowserAgentStatus: () => apiClient.get('/browser-agent/status').then(res => res.data),
  launchBrowserAgent: (url) => apiClient.post('/browser-agent/launch', { url }, { timeout: 60000 }).then(res => res.data),
  fillBrowserForm: (jobId) => apiClient.post(`/browser-agent/fill/${encodeURIComponent(jobId)}`, {}, { timeout: 300000 }).then(res => res.data),
  batchFillBrowserForms: (jobIds) => apiClient.post('/browser-agent/batch-fill', { job_ids: jobIds }, { timeout: 300000 }).then(res => res.data),
  getJobDocuments: (jobId) => apiClient.get(`/jobs/${encodeURIComponent(jobId)}/documents`).then(res => res.data),
  viewLatexFile: (filename) => apiClient.get(`/latex/view/${encodeURIComponent(filename)}`).then(res => res.data),
  viewCoverLetterFile: (filename) => apiClient.get(`/cover-letter/view/${encodeURIComponent(filename)}`).then(res => res.data),
  pauseBrowserAgent: () => apiClient.post('/browser-agent/pause').then(res => res.data),
  resumeBrowserAgent: () => apiClient.post('/browser-agent/resume').then(res => res.data),
  stopBrowserAgent: () => apiClient.post('/browser-agent/stop').then(res => res.data),
  prepareApproval: (jobId, payload = {}) => apiClient.post(`/approval/prepare/${encodeURIComponent(jobId)}`, payload).then(res => res.data),
  batchPrepareApprove: (jobIds, autoApprove = true) => apiClient.post('/approval/batch-prepare-approve', { job_ids: jobIds, auto_approve: autoApprove }).then(res => res.data),
  getApproval: (jobId) => apiClient.get(`/approval/${encodeURIComponent(jobId)}`).then(res => res.data),
  approveSnapshot: (jobId, snapshotHash) => apiClient.post(`/approval/approve/${encodeURIComponent(jobId)}`, { snapshot_hash: snapshotHash }).then(res => res.data),
  confirmUserSubmit: (jobId, payload = {}) => apiClient.post(`/approval/confirm-submit/${encodeURIComponent(jobId)}`, payload).then(res => res.data),
  getAnalyticsOverview: () => apiClient.get('/analytics/overview').then(res => res.data),
}
