import React, { useState, useEffect } from 'react'
import {
  Box,
  Flex,
  SimpleGrid,
  VStack,
  HStack,
  Text,
  Heading,
  Button,
  Badge,
  Select,
  Divider,
  Input,
  Checkbox,
  useToast,
} from '@chakra-ui/react'
import { FiPause, FiPlay, FiSquare, FiCheckCircle, FiShield, FiExternalLink, FiRefreshCw } from 'react-icons/fi'
import { api } from '../api'

export default function BrowserAgentTab({ jobs = [], refreshJobs }) {
  const toast = useToast()
  const [browserStatus, setBrowserStatus] = useState(null)
  const [analytics, setAnalytics] = useState(null)
  const [selectedJobId, setSelectedJobId] = useState('')
  const [targetUrl, setTargetUrl] = useState('https://boards.greenhouse.io/')
  const [snapshot, setSnapshot] = useState(null)
  const [eligibility, setEligibility] = useState(null)
  const [loadingSnap, setLoadingSnap] = useState(false)
  const [selectedBatchIds, setSelectedBatchIds] = useState([])
  const [batchBusy, setBatchBusy] = useState(false)

  const toggleBatchId = (id) => {
    setSelectedBatchIds((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id])
  }

  const handleBatchPrepareAndApproveFill = async (autoApproveAndFill) => {
    if (selectedBatchIds.length === 0) return
    setBatchBusy(true)
    try {
      const approvedIds = []
      for (const jid of selectedBatchIds.slice(0, 10)) {
        const prep = await api.prepareSnapshot(jid, {})
        if (prep?.success && autoApproveAndFill && prep.snapshot?.snapshot_hash) {
          const appRes = await api.approveSnapshot(jid, prep.snapshot.snapshot_hash)
          if (appRes?.success) approvedIds.push(jid)
        }
      }
      if (!autoApproveAndFill) {
        toast({ title: 'Batch Snapshots Prepared', description: `Prepared ${selectedBatchIds.length} jobs for review.`, status: 'info', duration: 3000 })
      } else if (approvedIds.length > 0) {
        toast({ title: 'Approved Batch', description: `Opening ${approvedIds.length} tabs in Chromium and auto-filling...`, status: 'info', duration: 3500 })
        const bRes = await api.batchFillBrowserForms(approvedIds)
        const okCount = (bRes.results || []).filter((r) => r.success && r.filled_count > 0).length
        toast({ title: 'Batch Auto-Fill Complete', description: `Opened ${approvedIds.length} tabs (${okCount} auto-filled). Review & click Submit in each tab.`, status: 'success', duration: 5000 })
      }
      loadData()
    } catch (err) {
      toast({ title: 'Batch Action Notice', description: err.response?.data?.error || err.message, status: 'warning', duration: 4500 })
    } finally {
      setBatchBusy(false)
    }
  }

  const loadData = async () => {
    try {
      const [bRes, aRes] = await Promise.all([
        api.getBrowserAgentStatus(),
        api.getAnalyticsOverview(),
      ])
      if (bRes?.success) setBrowserStatus(bRes.status)
      if (aRes?.success) setAnalytics(aRes.analytics)
    } catch (e) {
      console.warn('Browser agent status error:', e)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const selectedJob = jobs.find((j) => j.id === selectedJobId) || jobs[0] || null

  useEffect(() => {
    if (!selectedJobId && jobs.length > 0) {
      setSelectedJobId(jobs[0].id)
    }
  }, [jobs, selectedJobId])

  const handlePrepareSnapshot = async () => {
    if (!selectedJob) return
    setLoadingSnap(true)
    try {
      const res = await api.prepareApproval(selectedJob.id, {})
      if (res?.success) {
        setSnapshot(res.snapshot)
        setEligibility(res.eligibility)
        toast({ title: 'Application Snapshot Prepared', status: 'info', duration: 2500 })
        loadData()
      }
    } catch (err) {
      toast({ title: 'Preparation Failed', description: err.message, status: 'error' })
    } finally {
      setLoadingSnap(false)
    }
  }

  const handleApprove = async () => {
    if (!selectedJob || !snapshot) return
    try {
      const res = await api.approveSnapshot(selectedJob.id, snapshot.snapshot_hash)
      if (res?.success) {
        setSnapshot(res.snapshot)
        toast({ title: 'Application Approved', description: 'Opening visible browser and auto-filling form...', status: 'info', duration: 2500 })
        try {
          const fillRes = await api.fillBrowserForm(selectedJob.id)
          const count = fillRes.filled_fields?.length || 0
          if (count > 0) {
            toast({ title: 'Opened & Auto-Filled in Browser', description: `Filled ${count} fields. Review & click Submit in the browser.`, status: 'success', duration: 4500 })
          } else {
            toast({ title: 'Browser Opened', description: fillRes.message || 'Open the application form and click Auto-Fill again.', status: 'warning', duration: 4500 })
          }
        } catch (fillErr) {
          toast({ title: 'Approved (Auto-Fill Notice)', description: fillErr.response?.data?.error || fillErr.message, status: 'warning', duration: 4000 })
        }
        loadData()
      }
    } catch (err) {
      toast({ title: 'Approval Failed', description: err.response?.data?.error || err.message, status: 'error' })
    }
  }

  const handleConfirmSubmit = async () => {
    if (!selectedJob) return
    try {
      const res = await api.confirmUserSubmit(selectedJob.id, { verified: true, proof_text: 'User confirmed submission' })
      if (res?.success) {
        setSnapshot(res.snapshot)
        if (refreshJobs) refreshJobs()
        loadData()
        toast({ title: 'Submission Confirmed', status: 'success', duration: 2500 })
      }
    } catch (err) {
      toast({ title: 'Submission Blocked', description: err.response?.data?.error || err.message, status: 'warning' })
    }
  }

  return (
    <Box maxW="1400px" mx="auto">
      {/* Header & Controls */}
      <Box bg="white" border="1px solid" borderColor="#E5E7EB" borderRadius="xl" p={5} mb={5}>
        <Flex justify="space-between" align="center" wrap="wrap" gap={4}>
          <Box>
            <HStack spacing={2.5}>
              <Heading size="md" color="#111827">Browser Assistant &amp; Application Review</Heading>
              <Badge colorScheme={browserStatus?.playwright_installed ? 'green' : 'gray'}>
                {browserStatus?.playwright_installed ? 'Browser Ready' : 'Browser Not Installed'}
              </Badge>
            </HStack>
            <Text fontSize="sm" color="#4B5563" mt={1}>
              Step 1: Prepare Review &rarr; Step 2: Approve Application &rarr; Step 3: Open in Browser &amp; Confirm Submitted. Nothing is ever sent without your approval.
            </Text>
          </Box>
          <HStack spacing={2}>
            <Button size="sm" variant="outline" leftIcon={<FiRefreshCw />} onClick={loadData}>Refresh</Button>
            <Button size="sm" variant="outline" leftIcon={<FiPause />} onClick={() => api.pauseBrowserAgent().then(loadData)}>Pause</Button>
            <Button size="sm" variant="outline" leftIcon={<FiPlay />} onClick={() => api.resumeBrowserAgent().then(loadData)}>Resume</Button>
            <Button size="sm" colorScheme="red" variant="outline" leftIcon={<FiSquare />} onClick={() => api.stopBrowserAgent().then(loadData)}>Stop</Button>
          </HStack>
        </Flex>
      </Box>

      {/* Telemetry & Operational Metrics */}
      <SimpleGrid columns={{ base: 2, md: 5 }} spacing={3} mb={5}>
        <Box bg="white" border="1px solid" borderColor="#E5E7EB" borderRadius="xl" p={4}>
          <Text fontSize="xs" color="#4B5563" fontWeight="600">Jobs Discovered</Text>
          <Text fontSize="xl" fontWeight="700" color="#111827" mt={1}>{analytics?.total_jobs ?? 0}</Text>
        </Box>
        <Box bg="white" border="1px solid" borderColor="#E5E7EB" borderRadius="xl" p={4}>
          <Text fontSize="xs" color="#4B5563" fontWeight="600">Avg Match Score</Text>
          <Text fontSize="xl" fontWeight="700" color="#2563EB" mt={1}>{analytics?.avg_match_score ?? 0}%</Text>
        </Box>
        <Box bg="white" border="1px solid" borderColor="#E5E7EB" borderRadius="xl" p={4}>
          <Text fontSize="xs" color="#4B5563" fontWeight="600">Awaiting Review</Text>
          <Text fontSize="xl" fontWeight="700" color="#111827" mt={1}>{analytics?.snapshots_by_state?.REVIEW_PENDING ?? 0}</Text>
        </Box>
        <Box bg="white" border="1px solid" borderColor="#E5E7EB" borderRadius="xl" p={4}>
          <Text fontSize="xs" color="#4B5563" fontWeight="600">User Approved</Text>
          <Text fontSize="xl" fontWeight="700" color="green.600" mt={1}>{analytics?.snapshots_by_state?.USER_APPROVED ?? 0}</Text>
        </Box>
        <Box bg="white" border="1px solid" borderColor="#E5E7EB" borderRadius="xl" p={4}>
          <Text fontSize="xs" color="#4B5563" fontWeight="600">Verified Submitted</Text>
          <Text fontSize="xl" fontWeight="700" color="green.700" mt={1}>{analytics?.snapshots_by_state?.SUBMISSION_VERIFIED ?? 0}</Text>
        </Box>
      </SimpleGrid>

      {/* Supported Adapters & Quick Browser Launch */}
      <Box bg="white" border="1px solid" borderColor="#E5E7EB" borderRadius="xl" p={4} mb={5}>
        <VStack align="stretch" spacing={3}>
          <HStack spacing={2} wrap="wrap">
            <Text fontSize="xs" fontWeight="600" color="gray.600">Platform Adapters:</Text>
            {(browserStatus?.adapters || ['greenhouse', 'lever', 'ashby', 'workday', 'linkedin', 'naukri', 'indeed', 'wellfound']).map((a) => (
              <Badge key={a} bg="gray.100" color="gray.800" border="1px solid" borderColor="#E5E7EB" px={2} py={0.5}>
                {a}
              </Badge>
            ))}
          </HStack>
          <Flex gap={2} wrap="wrap" align="center">
            <Input
              size="sm"
              maxW="480px"
              value={targetUrl}
              onChange={(e) => setTargetUrl(e.target.value)}
              placeholder="Enter job portal URL (e.g. https://boards.greenhouse.io/ or https://www.linkedin.com/jobs/)"
            />
            <Button
              size="sm"
              bg="#2563EB"
              color="white"
              _hover={{ bg: '#1D4ED8' }}
              onClick={async () => {
                try {
                  const res = await api.launchBrowserAgent(targetUrl)
                  toast({ title: res.message || 'Browser launching', status: 'info', duration: 3000 })
                  loadData()
                } catch (err) {
                  toast({ title: 'Browser Launch Notice', description: err.response?.data?.error || err.message, status: 'warning', duration: 5000 })
                }
              }}
            >
              Open in Visible Browser
            </Button>
            {browserStatus?.activity && (
              <Text fontSize="xs" color="gray.600">Activity: {browserStatus.activity}</Text>
            )}
          </Flex>
        </VStack>
      </Box>

      {/* Human Approval Review Workspace */}
      <Box bg="white" border="1px solid" borderColor="#E5E7EB" borderRadius="xl" p={5}>
        <Flex justify="space-between" align="center" wrap="wrap" gap={3} mb={4}>
          <HStack spacing={2}>
            <FiShield color="#2563EB" />
            <Heading size="sm" color="#111827">Step-by-Step Application Review</Heading>
          </HStack>
          <HStack spacing={2} flex={1} maxW="520px" justify="flex-end">
            <Select
              size="sm"
              value={selectedJob?.id || ''}
              onChange={(e) => {
                setSelectedJobId(e.target.value)
                setSnapshot(null)
              }}
            >
              {jobs.length === 0 ? (
                <option value="">No jobs in pipeline yet</option>
              ) : (
                jobs.slice(0, 50).map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.company} — {j.title} ({j.match_score || 0}%)
                  </option>
                ))
              )}
            </Select>
            <Button size="sm" bg="#2563EB" color="white" _hover={{ bg: '#1D4ED8' }} isLoading={loadingSnap} isDisabled={!selectedJob} onClick={handlePrepareSnapshot}>
              Prepare Review
            </Button>
          </HStack>
        </Flex>

        {selectedJob && (
          <SimpleGrid columns={{ base: 1, lg: 2 }} spacing={5}>
            <Box p={4} bg="#FAFAFA" border="1px solid" borderColor="#E5E7EB" borderRadius="lg">
              <Text fontSize="xs" fontWeight="700" color="#4B5563" mb={2}>TARGET OPPORTUNITY</Text>
              <Text fontSize="md" fontWeight="700" color="#111827">{selectedJob.title}</Text>
              <Text fontSize="sm" color="#2563EB" fontWeight="600">{selectedJob.company} • {selectedJob.location || 'Remote'}</Text>
              {selectedJob.job_url && (
                <Button as="a" href={selectedJob.job_url} target="_blank" rel="noopener noreferrer" size="xs" variant="link" color="#2563EB" mt={2} rightIcon={<FiExternalLink />}>
                  Open Original Job Posting
                </Button>
              )}
              <Divider my={3} />
              <Text fontSize="xs" color="gray.700" noOfLines={8}>
                {selectedJob.description || 'No description saved yet.'}
              </Text>
            </Box>

            <Box p={4} bg="#FAFAFA" border="1px solid" borderColor="#E5E7EB" borderRadius="lg">
              <Text fontSize="xs" fontWeight="700" color="#4B5563" mb={2}>APPLICATION CHECK &amp; APPROVAL</Text>
              {snapshot ? (
                <VStack align="stretch" spacing={2.5}>
                  <HStack justify="space-between">
                    <Text fontSize="xs" color="#4B5563">Status</Text>
                    <Badge colorScheme={snapshot.state === 'USER_APPROVED' || snapshot.state === 'SUBMISSION_VERIFIED' ? 'green' : 'blue'}>
                      {snapshot.state}
                    </Badge>
                  </HStack>
                  <HStack justify="space-between">
                    <Text fontSize="xs" color="#4B5563">Verification ID</Text>
                    <Text fontSize="xs" fontFamily="mono" color="#111827">{(snapshot.snapshot_hash || '').slice(0, 16)}...</Text>
                  </HStack>
                  {eligibility && (
                    <HStack justify="space-between">
                      <Text fontSize="xs" color="#4B5563">Eligibility &amp; Score</Text>
                      <Text fontSize="xs" fontWeight="600" color="#111827">
                        {eligibility.score}% ({eligibility.eligible ? 'Eligible' : 'Needs Review'})
                      </Text>
                    </HStack>
                  )}
                  <HStack spacing={2} pt={2}>
                    <Button size="sm" bg="#2563EB" color="white" _hover={{ bg: '#1D4ED8' }} leftIcon={<FiCheckCircle />} isDisabled={snapshot.state === 'USER_APPROVED' || snapshot.state === 'SUBMISSION_VERIFIED'} onClick={handleApprove}>
                      Approve Application
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      isDisabled={snapshot.state !== 'USER_APPROVED'}
                      onClick={async () => {
                        try {
                          const res = await api.fillBrowserForm(selectedJob.id)
                          const count = res.filled_fields?.length || 0
                          if (count > 0) {
                            toast({ title: 'Form Prepared in Browser', description: `Filled ${count} fields. Review & click Submit in browser.`, status: 'success', duration: 4000 })
                          } else {
                            toast({ title: 'No Matching Form Fields Found', description: res.message || 'Open the application form in the browser and click Auto-Fill again.', status: 'warning', duration: 5000 })
                          }
                          loadData()
                        } catch (err) {
                          toast({ title: 'Auto-Fill Notice', description: err.response?.data?.error || err.message, status: 'warning' })
                        }
                      }}
                    >
                      Auto-Fill in Browser
                    </Button>
                    <Button size="sm" variant="outline" isDisabled={snapshot.state !== 'USER_APPROVED'} onClick={handleConfirmSubmit}>
                      Confirm Submitted
                    </Button>
                  </HStack>
                </VStack>
              ) : (
                <Text fontSize="xs" color="#4B5563">
                  Click &quot;Prepare Review&quot; to check your resume, match score, and form answers before opening the application portal.
                </Text>
              )}
            </Box>
          </SimpleGrid>
        )}
      </Box>

      {/* Batch Application Queue */}
      <Box bg="white" border="1px solid" borderColor="#E5E7EB" borderRadius="xl" p={5} mt={5}>
        <Flex justify="space-between" align="center" mb={3} wrap="wrap" gap={2}>
          <Box>
            <Heading size="sm" color="#111827">Batch Approve &amp; Multi-Tab Auto-Fill Queue</Heading>
            <Text fontSize="xs" color="#4B5563">
              Select up to 10 jobs to prepare, explicitly approve, and open in separate Chromium tabs with forms auto-filled (you still review &amp; click Submit).
            </Text>
          </Box>
          <HStack spacing={2} wrap="wrap">
            <Button
              size="xs"
              variant="outline"
              onClick={() => setSelectedBatchIds(selectedBatchIds.length === Math.min(jobs.length, 10) ? [] : jobs.slice(0, 10).map((j) => j.id))}
              isDisabled={jobs.length === 0}
            >
              {selectedBatchIds.length > 0 ? 'Clear Selection' : 'Select Top 10'}
            </Button>
            <Button
              size="xs"
              variant="outline"
              isLoading={batchBusy}
              isDisabled={selectedBatchIds.length === 0}
              onClick={() => handleBatchPrepareAndApproveFill(false)}
            >
              Prepare Selected ({selectedBatchIds.length})
            </Button>
            <Button
              size="xs"
              bg="#2563EB"
              color="white"
              _hover={{ bg: '#1D4ED8' }}
              isLoading={batchBusy}
              isDisabled={selectedBatchIds.length === 0}
              onClick={() => handleBatchPrepareAndApproveFill(true)}
            >
              Approve &amp; Auto-Fill Selected in Tabs
            </Button>
          </HStack>
        </Flex>
        {jobs.length === 0 ? (
          <Text fontSize="xs" color="#4B5563">No jobs in pipeline yet. Discover jobs first to use the batch queue.</Text>
        ) : (
          <VStack align="stretch" spacing={2} maxH="240px" overflowY="auto">
            {jobs.slice(0, 25).map((j) => (
              <Flex key={j.id} justify="space-between" align="center" p={2.5} border="1px solid #E5E7EB" borderRadius="md">
                <Checkbox isChecked={selectedBatchIds.includes(j.id)} onChange={() => toggleBatchId(j.id)}>
                  <Text fontSize="xs" fontWeight="600" color="#111827">{j.company} — {j.title}</Text>
                </Checkbox>
                <HStack spacing={2}>
                  <Badge>{j.match_score || 0}% Match</Badge>
                  <Button size="xs" variant="ghost" onClick={() => setSelectedJobId(j.id)}>Inspect</Button>
                </HStack>
              </Flex>
            ))}
          </VStack>
        )}
      </Box>
    </Box>
  )
}
