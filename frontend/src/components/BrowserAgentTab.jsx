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
  Modal,
  ModalOverlay,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalCloseButton,
  useToast,
} from '@chakra-ui/react'
import { FiPause, FiPlay, FiSquare, FiCheckCircle, FiShield, FiExternalLink, FiRefreshCw, FiEye, FiTrash2 } from 'react-icons/fi'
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
  const [deletedIds, setDeletedIds] = useState(new Set())
  const [batchBusy, setBatchBusy] = useState(false)
  const [jobDocs, setJobDocs] = useState(null)
  const [previewDoc, setPreviewDoc] = useState(null)

  const loadJobDocs = async (jid) => {
    if (!jid) {
      setJobDocs(null)
      return
    }
    try {
      const res = await api.getJobDocuments(jid)
      setJobDocs(res)
    } catch {
      setJobDocs(null)
    }
  }

  const handlePreviewTex = async (type, filename) => {
    try {
      const res = type === 'resume' ? await api.viewLatexFile(filename) : await api.viewCoverLetterFile(filename)
      if (res?.success) setPreviewDoc({ title: filename, content: res.content || '' })
    } catch (e) {
      toast({ title: 'Preview Error', description: e.message, status: 'error' })
    }
  }

  const toggleBatchId = (id) => {
    setSelectedBatchIds((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id])
  }

  const handleBatchPrepareAndApproveFill = async (autoApproveAndFill) => {
    if (selectedBatchIds.length === 0) return
    const batchIds = selectedBatchIds.slice(0, 100)
    setBatchBusy(true)
    toast({
      title: autoApproveAndFill ? `Approving ${batchIds.length} Jobs...` : `Preparing ${batchIds.length} Jobs...`,
      description: 'Processing batch in parallel on the backend.',
      status: 'info',
      duration: 2500,
    })
    try {
      const batchRes = await api.batchPrepareApprove(batchIds, autoApproveAndFill)
      const approvedIds = batchRes?.approved_ids || []
      const preparedCount = batchRes?.prepared_count || 0
      if (!autoApproveAndFill) {
        toast({ title: 'Batch Snapshots Prepared', description: `Prepared ${preparedCount} jobs for review.`, status: 'info', duration: 3000 })
      } else if (approvedIds.length > 0) {
        toast({ title: 'Approved Batch', description: `Starting wave auto-fill for ${approvedIds.length} jobs in Chrome...`, status: 'info', duration: 3500 })
        const bRes = await api.batchFillBrowserForms(approvedIds)
        if (bRes?.async) {
          toast({ title: `Batch Started (${approvedIds.length} Jobs)`, description: bRes.message || 'Watch live progress below or in the Chrome Extension.', status: 'success', duration: 6000 })
        } else {
          const okCount = (bRes.results || []).filter((r) => r.success && r.filled_count > 0).length
          toast({ title: 'Batch Auto-Fill Complete', description: `Opened ${approvedIds.length} tabs (${okCount} auto-filled). Review & click Submit in each tab.`, status: 'success', duration: 5000 })
        }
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
    const timer = setInterval(loadData, 2000)
    return () => clearInterval(timer)
  }, [])

  const handleDeleteJobFromPilot = async (jid) => {
    try {
      setDeletedIds((prev) => new Set([...prev, jid]))
      await api.deleteJob(jid)
      setSelectedBatchIds((prev) => prev.filter((id) => id !== jid))
      if (selectedJobId === jid) setSelectedJobId('')
      toast({ title: 'Application deleted', status: 'info', duration: 2000 })
      if (refreshJobs) await refreshJobs()
    } catch (err) {
      setDeletedIds((prev) => {
        const next = new Set(prev)
        next.delete(jid)
        return next
      })
      toast({ title: 'Delete failed', description: err.response?.data?.error || err.message, status: 'error' })
    }
  }

  const handleBatchDeleteFromPilot = async () => {
    if (selectedBatchIds.length === 0) return
    const toDelete = [...selectedBatchIds]
    setBatchBusy(true)
    try {
      setDeletedIds((prev) => new Set([...prev, ...toDelete]))
      await api.deleteJobsBatch(toDelete)
      setSelectedBatchIds([])
      if (toDelete.includes(selectedJobId)) setSelectedJobId('')
      toast({ title: `Deleted ${toDelete.length} application(s)`, status: 'success', duration: 2500 })
      if (refreshJobs) await refreshJobs()
    } catch (err) {
      toast({ title: 'Batch delete failed', description: err.response?.data?.error || err.message, status: 'error' })
    } finally {
      setBatchBusy(false)
    }
  }

  // Exclude jobs already marked as Applied / Interviewing / Offer or deleted from Auto-Apply Pilot lists
  const pendingJobs = React.useMemo(
    () => jobs.filter((j) => {
      if (deletedIds.has(j.id)) return false
      const st = (j.status || '').toLowerCase()
      return st !== 'applied' && st !== 'interviewing' && st !== 'offer'
    }),
    [jobs, deletedIds]
  )

  const selectedJob = pendingJobs.find((j) => j.id === selectedJobId) || pendingJobs[0] || null

  useEffect(() => {
    if (pendingJobs.length > 0 && (!selectedJobId || !pendingJobs.some((j) => j.id === selectedJobId))) {
      setSelectedJobId(pendingJobs[0].id)
    }
    setSelectedBatchIds((prev) => prev.filter((id) => pendingJobs.some((j) => j.id === id)))
  }, [pendingJobs, selectedJobId])

  useEffect(() => {
    loadJobDocs(selectedJobId)
  }, [selectedJobId, snapshot?.updated_at])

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
          const unanswered = fillRes.unanswered_questions || []
          if (count > 0 && unanswered.length === 0) {
            toast({ title: 'Opened & Auto-Filled in Browser', description: `Filled ${count} fields. Review & click Submit in Chrome.`, status: 'success', duration: 4500 })
          } else if (unanswered.length > 0) {
            toast({
              title: `Filled ${count} Fields • Need Your Input (${unanswered.length})`,
              description: fillRes.prompt_message || `Please answer: ${unanswered.slice(0, 3).join(', ')} in Chrome. JobPulse will learn your answers for next time.`,
              status: 'warning',
              duration: 7000,
              isClosable: true,
            })
          } else {
            toast({ title: 'Manual Assistance Needed', description: fillRes.prompt_message || fillRes.message || 'Open the application form in Chrome and click Auto-Fill again.', status: 'warning', duration: 6000, isClosable: true })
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
      <Box className="arcade-card" p={5} mb={5}>
        <Flex justify="space-between" align="center" wrap="wrap" gap={4}>
          <Box>
            <HStack spacing={2.5}>
              <Heading size="md" color="#111827">Auto Apply Pilot</Heading>
              <Badge colorScheme={browserStatus?.playwright_installed ? 'green' : 'gray'}>
                {browserStatus?.playwright_installed ? 'Browser Ready' : 'Browser Not Installed'}
              </Badge>
            </HStack>
            <HStack spacing={2} mt={2.5} wrap="wrap">
              {[
                { n: '1', label: 'Select Job', active: Boolean(selectedJob) },
                { n: '2', label: 'Prepare Review', active: Boolean(snapshot) },
                { n: '3', label: 'Approve & Auto-Fill', active: snapshot?.state === 'USER_APPROVED' || snapshot?.state === 'SUBMISSION_VERIFIED' },
                { n: '4', label: 'Submit in Browser', active: snapshot?.state === 'SUBMISSION_VERIFIED' },
              ].map((st) => (
                <HStack key={st.n} spacing={1.5} px={2.5} py={1} borderRadius="full" border="1px solid" borderColor={st.active ? '#2563EB' : '#E5E7EB'}>
                  <Box w="18px" h="18px" borderRadius="full" bg={st.active ? '#2563EB' : 'var(--surface-sub)'} border="1px solid" borderColor={st.active ? '#2563EB' : '#4B5563'} color={st.active ? '#FFFFFF' : 'var(--arcade-text-main)'} fontSize="11px" fontWeight="700" display="flex" alignItems="center" justifyContent="center">
                    {st.n}
                  </Box>
                  <Text fontSize="xs" fontWeight={st.active ? '600' : '500'}>{st.label}</Text>
                </HStack>
              ))}
            </HStack>
          </Box>
          <HStack spacing={2}>
            <Button size="sm" variant="outline" leftIcon={<FiRefreshCw />} onClick={loadData}>Refresh</Button>
            <Button size="sm" variant="outline" leftIcon={<FiPause />} onClick={() => api.pauseBrowserAgent().then(loadData)}>Pause</Button>
            <Button size="sm" variant="outline" leftIcon={<FiPlay />} onClick={() => api.resumeBrowserAgent().then(loadData)}>Resume</Button>
            <Button size="sm" colorScheme="red" variant="outline" leftIcon={<FiSquare />} onClick={() => api.stopBrowserAgent().then(loadData)}>Stop</Button>
          </HStack>
        </Flex>
        {(browserStatus?.batch_progress?.total > 0) && (
          <Box mt={3} p={2.5} bg="rgba(37, 99, 235, 0.06)" border="1px solid #BFDBFE" borderRadius="md">
            <Flex justify="space-between" align="center" mb={1}>
              <Text fontSize="xs" fontWeight="700" color="#2563EB">
                Batch Progress: {browserStatus.batch_progress.current} / {browserStatus.batch_progress.total}
              </Text>
              <Text fontSize="xs" color="#374151" isTruncated maxW="360px">
                {browserStatus.batch_progress.current_job} {browserStatus.batch_progress.current_company ? `@ ${browserStatus.batch_progress.current_company}` : ''}
              </Text>
            </Flex>
            <Box className="arcade-hp-bar" h="8px">
              <Box
                className="arcade-hp-fill"
                w={`${Math.round((browserStatus.batch_progress.current / Math.max(1, browserStatus.batch_progress.total)) * 100)}%`}
              />
            </Box>
          </Box>
        )}
        {(browserStatus?.action_log?.length > 0) && (
          <Box mt={3} p={2.5} bg="var(--surface-sub, #FAFAFA)" border="1px solid" borderColor="gray.200" borderRadius="md" maxH="110px" overflowY="auto">
            <Text fontSize="xs" fontWeight="700" color="#2563EB" mb={1}>Live Browser Activity</Text>
            {browserStatus.action_log.slice(-5).map((entry, idx) => (
              <Text key={idx} fontSize="xs" fontFamily="mono" color="#374151">{entry}</Text>
            ))}
          </Box>
        )}
      </Box>

      {/* Telemetry & Operational Metrics */}
      <SimpleGrid columns={{ base: 2, md: 5 }} spacing={3} mb={5}>
        <Box className="arcade-card" p={4}>
          <Text fontSize="xs" color="#4B5563" fontWeight="600">Jobs Discovered</Text>
          <Text fontSize="xl" fontWeight="700" color="#111827" mt={1}>{analytics?.total_jobs ?? 0}</Text>
        </Box>
        <Box className="arcade-card" p={4}>
          <Text fontSize="xs" color="#4B5563" fontWeight="600">Avg Match Score</Text>
          <Text fontSize="xl" fontWeight="700" color="#2563EB" mt={1}>{analytics?.avg_match_score ?? 0}%</Text>
        </Box>
        <Box className="arcade-card" p={4}>
          <Text fontSize="xs" color="#4B5563" fontWeight="600">Awaiting Review</Text>
          <Text fontSize="xl" fontWeight="700" color="#111827" mt={1}>{analytics?.snapshots_by_state?.REVIEW_PENDING ?? 0}</Text>
        </Box>
        <Box className="arcade-card" p={4}>
          <Text fontSize="xs" color="#4B5563" fontWeight="600">User Approved</Text>
          <Text fontSize="xl" fontWeight="700" color="green.600" mt={1}>{analytics?.snapshots_by_state?.USER_APPROVED ?? 0}</Text>
        </Box>
        <Box className="arcade-card" p={4}>
          <Text fontSize="xs" color="#4B5563" fontWeight="600">Verified Submitted</Text>
          <Text fontSize="xl" fontWeight="700" color="green.700" mt={1}>{analytics?.snapshots_by_state?.SUBMISSION_VERIFIED ?? 0}</Text>
        </Box>
      </SimpleGrid>

      {/* Supported Adapters & Quick Browser Launch */}
      <Box className="arcade-card" p={4} mb={5}>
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
      <Box className="arcade-card" p={5}>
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
              {pendingJobs.length === 0 ? (
                <option value="">No pending jobs to apply</option>
              ) : (
                pendingJobs.slice(0, 50).map((j) => (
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
            <Box p={4} bg="var(--surface-sub)" border="1px solid" borderColor="var(--arcade-border-color)" borderRadius="lg">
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

            <Box p={4} bg="var(--surface-sub)" border="1px solid" borderColor="var(--arcade-border-color)" borderRadius="lg">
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
                  <HStack spacing={2} pt={1} wrap="wrap">
                    {jobDocs?.resume_pdf && (
                      <Button as="a" href={jobDocs.resume_view_url} target="_blank" size="xs" variant="outline" leftIcon={<FiEye />}>
                        View Resume PDF
                      </Button>
                    )}
                    {!jobDocs?.resume_pdf && jobDocs?.resume_tex && (
                      <Button size="xs" variant="outline" leftIcon={<FiEye />} onClick={() => handlePreviewTex('resume', jobDocs.resume_tex)}>
                        View Resume (.tex)
                      </Button>
                    )}
                    {jobDocs?.cover_letter_pdf && (
                      <Button as="a" href={jobDocs.cover_letter_view_url} target="_blank" size="xs" variant="outline" leftIcon={<FiEye />}>
                        View Cover Letter PDF
                      </Button>
                    )}
                    {!jobDocs?.cover_letter_pdf && jobDocs?.cover_letter_tex && (
                      <Button size="xs" variant="outline" leftIcon={<FiEye />} onClick={() => handlePreviewTex('cover', jobDocs.cover_letter_tex)}>
                        View Cover Letter (.tex)
                      </Button>
                    )}
                  </HStack>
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
      <Box className="arcade-card" p={5} mt={5}>
        <Flex justify="space-between" align="center" mb={3} wrap="wrap" gap={2}>
          <Box>
            <Heading size="sm" color="#111827">Batch Approve &amp; Multi-Tab Auto-Fill Queue (Up to 100 Jobs)</Heading>
            <Text fontSize="xs" color="#4B5563">
              Select up to 100 jobs to prepare, explicitly approve, and open in safe waves of 5 Chrome tabs with forms auto-filled (you still review &amp; click Submit).
            </Text>
          </Box>
          <HStack spacing={2} wrap="wrap">
            <Button
              size="xs"
              variant="outline"
              onClick={() => setSelectedBatchIds(selectedBatchIds.length === Math.min(pendingJobs.length, 10) ? [] : pendingJobs.slice(0, 10).map((j) => j.id))}
              isDisabled={pendingJobs.length === 0}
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
              colorScheme="red"
              variant="outline"
              leftIcon={<FiTrash2 />}
              isLoading={batchBusy}
              isDisabled={selectedBatchIds.length === 0}
              onClick={handleBatchDeleteFromPilot}
            >
              Delete ({selectedBatchIds.length})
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
        {pendingJobs.length === 0 ? (
          <Text fontSize="xs" color="#4B5563">All jobs have been applied! Discover new jobs to populate the batch queue.</Text>
        ) : (
          <VStack align="stretch" spacing={2} maxH="240px" overflowY="auto">
            {pendingJobs.slice(0, 25).map((j) => (
              <Flex key={j.id} justify="space-between" align="center" p={2.5} border="1px solid #E5E7EB" borderRadius="md">
                <Checkbox isChecked={selectedBatchIds.includes(j.id)} onChange={() => toggleBatchId(j.id)}>
                  <Text fontSize="xs" fontWeight="600" color="#111827">{j.company} — {j.title}</Text>
                </Checkbox>
                <HStack spacing={2}>
                  <Badge>{j.match_score || 0}% Match</Badge>
                  <Button size="xs" variant="ghost" onClick={() => setSelectedJobId(j.id)}>Inspect</Button>
                  <Button size="xs" variant="ghost" colorScheme="red" onClick={() => handleDeleteJobFromPilot(j.id)} title="Delete application">
                    <FiTrash2 />
                  </Button>
                </HStack>
              </Flex>
            ))}
          </VStack>
        )}
      </Box>

      <Modal isOpen={Boolean(previewDoc)} onClose={() => setPreviewDoc(null)} size="xl">
        <ModalOverlay />
        <ModalContent bg="white">
          <ModalHeader fontSize="sm" color="#111827">{previewDoc?.title}</ModalHeader>
          <ModalCloseButton />
          <ModalBody pb={5}>
            <Box as="pre" p={3} bg="#FAFAFA" border="1px solid #E5E7EB" borderRadius="md" fontSize="xs" maxH="65vh" overflowY="auto" whiteSpace="pre-wrap" color="#111827">
              {previewDoc?.content}
            </Box>
          </ModalBody>
        </ModalContent>
      </Modal>
    </Box>
  )
}
