import React, { useState, useEffect, useMemo } from 'react'
import {
  Box,
  Flex,
  Grid,
  SimpleGrid,
  Heading,
  Text,
  Button,
  Input,
  Select,
  VStack,
  HStack,
  Badge,
  Progress,
  useToast,
  FormControl,
  FormLabel,
  Table,
  Thead,
  Tbody,
  Tr,
  Th,
  Td,
  useColorMode,
} from '@chakra-ui/react'
import {
  FiSearch,
  FiCompass,
  FiSquare,
  FiExternalLink,
  FiFileText,
  FiEdit3,
  FiUsers,
  FiArrowRight,
  FiCheckCircle,
  FiMapPin,
} from 'react-icons/fi'
import { api } from '../api'
import { getCountryFlag, getUniqueCountries, filterAndSortJobs, MATCH_PERCENT_OPTIONS } from '../utils/locationHelper'

/**
 * Smart Job Finder (Job Radar)
 * Collects user job requirements and runs Live ATS/LinkedIn Discovery alongside
 * the Autonomous Job Agent silently in the background, streaming results into
 * the Application Tracker.
 */
function JobRadarVisual({ isScanning, foundCount, isDark }) {
  const ringColor = isDark ? 'rgba(255, 214, 10, 0.25)' : 'rgba(43, 10, 61, 0.16)'
  const coreColor = isDark ? '#FFD60A' : '#2B0A3D'
  const sweepColor = isDark ? 'rgba(46, 230, 166, 0.35)' : 'rgba(58, 134, 255, 0.28)'

  const blips = [
    { cx: 74, cy: 66, color: '#3A86FF', label: 'LinkedIn' },
    { cx: 172, cy: 82, color: '#2EE6A6', label: 'Careers' },
    { cx: 162, cy: 164, color: '#FFD60A', label: 'Boards' },
    { cx: 68, cy: 158, color: '#FF4D6D', label: 'Portals' },
  ]

  return (
    <Box position="relative" w="240px" h="240px" mx="auto" flexShrink={0}>
      <svg viewBox="0 0 240 240" width="240" height="240" style={{ display: 'block', color: isDark ? '#FFF4E0' : '#2B0A3D' }}>
        <defs>
          <radialGradient id="radarBg" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={isDark ? '#2E1250' : '#FFF4E0'} stopOpacity="0.95" />
            <stop offset="100%" stopColor={isDark ? '#140620' : '#FFFFFF'} stopOpacity="0.95" />
          </radialGradient>
          <linearGradient id="sweepGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={sweepColor} stopOpacity="0.85" />
            <stop offset="100%" stopColor={sweepColor} stopOpacity="0" />
          </linearGradient>
        </defs>

        <circle cx="120" cy="120" r="112" fill="url(#radarBg)" stroke={ringColor} strokeWidth="2" />
        <circle cx="120" cy="120" r="82" fill="none" stroke={ringColor} strokeWidth="1.2" strokeDasharray="4 4" />
        <circle cx="120" cy="120" r="52" fill="none" stroke={ringColor} strokeWidth="1.2" />
        <circle cx="120" cy="120" r="22" fill="none" stroke={ringColor} strokeWidth="1.2" />

        <line x1="8" y1="120" x2="232" y2="120" stroke={ringColor} strokeWidth="1" />
        <line x1="120" y1="8" x2="120" y2="232" stroke={ringColor} strokeWidth="1" />

        {isScanning && (
          <g className="radar-sweep">
            <path d="M120 120 L120 8 A112 112 0 0 1 218 66 Z" fill="url(#sweepGrad)" />
            <line x1="120" y1="120" x2="120" y2="10" stroke={coreColor} strokeWidth="2" opacity="0.8" />
          </g>
        )}

        {blips.map((b, idx) => (
          <g key={idx}>
            {isScanning && (
              <circle
                cx={b.cx}
                cy={b.cy}
                r="10"
                fill={b.color}
                opacity="0.35"
                className="radar-ping"
                style={{ transformOrigin: `${b.cx}px ${b.cy}px`, animationDelay: `${idx * 0.35}s` }}
              />
            )}
            <circle cx={b.cx} cy={b.cy} r="5.5" fill={b.color} stroke={isDark ? '#140620' : '#FFFFFF'} strokeWidth="2" />
          </g>
        ))}

        <circle cx="120" cy="120" r="7" fill={coreColor} />
      </svg>

      <Flex
        position="absolute"
        bottom="8px"
        left="50%"
        transform="translateX(-50%)"
        bg={isDark ? '#21093A' : '#FFFFFF'}
        border="1px solid"
        borderColor={ringColor}
        px={3}
        py={0.5}
        borderRadius="full"
        boxShadow="xs"
      >
        <Text fontSize="2xs" fontWeight="700" color={isDark ? '#FFF4E0' : '#2B0A3D'} whiteSpace="nowrap">
          {isScanning ? 'Scanning Sources...' : `${foundCount} Matches Ready`}
        </Text>
      </Flex>
    </Box>
  )
}

/**
 * Main Job Radar workspace component (mounted for both `agent` and `discovery` routes).
 */
export default function AgentTab({
  userProfile,
  onNavigateTab,
  refreshJobs,
  onSelectJobForCv,
  onSelectJobForCoverLetter,
  onFindHrForCompany,
}) {
  const toast = useToast()
  const { colorMode } = useColorMode()
  const isDark = colorMode === 'dark'

  const cardBg = isDark ? '#21093A' : '#FFFFFF'
  const surfaceSub = isDark ? '#2E1250' : '#FFF4E0'
  const borderCol = isDark ? '#3D1C5C' : '#E5D5C0'
  const headingCol = isDark ? '#FFF4E0' : '#2B0A3D'
  const subCol = isDark ? '#C9B8D9' : '#5B4A66'
  const primaryBg = isDark ? '#FFD60A' : '#2B0A3D'
  const primaryText = isDark ? '#2B0A3D' : '#FFF4E0'
  const successCol = isDark ? '#2EE6A6' : '#059669'

  const defaultRoles = userProfile?.target_roles?.length
    ? (Array.isArray(userProfile.target_roles) ? userProfile.target_roles.join(', ') : userProfile.target_roles)
    : (userProfile?.title || 'Software Engineer, Full Stack Developer, AI Engineer')
  const defaultLoc = userProfile?.location || 'Bengaluru, Karnataka, India'

  // User Job Requirements Form
  const [targetRoles, setTargetRoles] = useState(defaultRoles)
  const [locationScope, setLocationScope] = useState('city')
  const [targetLocation, setTargetLocation] = useState(defaultLoc)
  const [expFilter, setExpFilter] = useState('0-2')
  const [workModeFilter, setWorkModeFilter] = useState('all')
  const [dateFilter, setDateFilter] = useState('any')
  const [targetCompanies, setTargetCompanies] = useState('Amazon, Walmart Global Tech, Visa, PhonePe, Razorpay, Swiggy')
  const [minThreshold, setMinThreshold] = useState('75')
  const [maxJobs, setMaxJobs] = useState('30')

  // Radar & Background Engines State
  const [radarRunning, setRadarRunning] = useState(false)
  const [radarProgress, setRadarProgress] = useState(0)
  const [radarStatusText, setRadarStatusText] = useState('Enter your job requirements and start the radar to scan job boards, LinkedIn, and company career sites.')
  const [sourceStates, setSourceStates] = useState({
    linkedin: { label: 'LinkedIn Jobs', status: 'Ready', count: 0 },
    careers: { label: 'Company Career Sites', status: 'Ready', count: 0 },
    boards: { label: 'Job Boards & Feeds', status: 'Ready', count: 0 },
    tracker: { label: 'Pipeline Tracker Sync', status: 'Ready', count: 0 },
  })

  const [discoveredJobs, setDiscoveredJobs] = useState([])
  const [agentStatus, setAgentStatus] = useState({ state: 'idle', progress_pct: 0, deliverables: [], stats: {} })

  // Table filters
  const [countryFilter, setCountryFilter] = useState('All')
  const [matchFilter, setMatchFilter] = useState('all')
  const [sortBy, setSortBy] = useState('date_desc')

  // Sync profile defaults
  useEffect(() => {
    if (userProfile?.title) {
      const roles = userProfile.target_roles?.length
        ? (Array.isArray(userProfile.target_roles) ? userProfile.target_roles.join(', ') : userProfile.target_roles)
        : userProfile.title
      setTargetRoles(roles)
    }
    if (userProfile?.location) {
      setTargetLocation(userProfile.location)
    }
  }, [userProfile])

  // Check if background agent is already running on mount
  useEffect(() => {
    api.getAgentStatus().then((res) => {
      if (res && res.state === 'running') {
        setAgentStatus(res)
        setRadarRunning(true)
        setRadarProgress(Math.max(25, res.progress_pct || 25))
        setRadarStatusText('Radar scan in progress across company career portals...')
      } else if (res?.deliverables?.length) {
        setAgentStatus(res)
      }
    }).catch(() => {})
  }, [])

  // Poll background agent silently while running
  useEffect(() => {
    if (agentStatus.state !== 'running') return undefined
    const interval = setInterval(async () => {
      try {
        const res = await api.getAgentStatus()
        if (!res) return
        setAgentStatus(res)
        const pct = Math.max(35, Math.min(98, res.progress_pct || 45))
        setRadarProgress(pct)
        setRadarStatusText(res.current_step ? `Scanning & evaluating: ${res.current_step}` : 'Evaluating matches & pushing to Application Tracker...')

        const deliverablesCount = res.deliverables?.length || 0
        if (deliverablesCount > 0) {
          setSourceStates((prev) => ({
            ...prev,
            careers: { ...prev.careers, status: res.state === 'completed' ? 'Done' : 'Scanning', count: deliverablesCount },
            tracker: { ...prev.tracker, status: res.state === 'completed' ? 'Synced' : 'Syncing', count: Math.max(prev.tracker.count, deliverablesCount) },
          }))
        }

        if (res.state === 'completed') {
          setRadarRunning(false)
          setRadarProgress(100)
          setRadarStatusText(`Radar scan complete! Results pushed to Application Tracker.`)
          setSourceStates((prev) => ({
            ...prev,
            linkedin: { ...prev.linkedin, status: 'Done' },
            careers: { ...prev.careers, status: 'Done', count: Math.max(prev.careers.count, deliverablesCount) },
            boards: { ...prev.boards, status: 'Done' },
            tracker: { ...prev.tracker, status: 'Synced' },
          }))
          if (refreshJobs) refreshJobs()
          toast({
            title: 'Job Radar Scan Complete',
            description: 'Discovered jobs have been pushed to your Application Tracker.',
            status: 'success',
            duration: 4500,
          })
        } else if (res.state === 'failed' || res.state === 'stopped') {
          setRadarRunning(false)
          setRadarStatusText(res.state === 'stopped' ? 'Radar scan stopped by user.' : 'Radar scan finished with partial results.')
        }
      } catch (e) {
        // Ignore transient poll errors
      }
    }, 1500)
    return () => clearInterval(interval)
  }, [agentStatus.state])

  // Merge results from instant discovery + background agent deliverables
  const mergedJobs = useMemo(() => {
    const seen = new Set()
    const combined = []
    for (const j of [...discoveredJobs, ...(agentStatus?.deliverables || [])]) {
      const key = (j.url || `${j.company}-${j.title}`).toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      combined.push(j)
    }
    return combined
  }, [discoveredJobs, agentStatus?.deliverables])

  const uniqueCountries = useMemo(() => getUniqueCountries(mergedJobs), [mergedJobs])
  const displayedJobs = useMemo(() => {
    const base = filterAndSortJobs(mergedJobs, { countryFilter, minMatch: matchFilter, sortBy })
    return base.filter((j) => {
      if (workModeFilter !== 'all') {
        const blob = `${j.location || ''} ${j.title || ''} ${j.role_type || ''}`.toLowerCase()
        if (workModeFilter === 'remote' && !blob.includes('remote') && !blob.includes('wfh')) return false
        if (workModeFilter === 'hybrid' && !blob.includes('hybrid')) return false
        if (workModeFilter === 'onsite' && (blob.includes('remote') || blob.includes('hybrid'))) return false
      }
      if (dateFilter === '24h') {
        const pd = (j.posted_date || '').toLowerCase()
        if (pd && !pd.includes('hour') && !pd.includes('min') && !pd.includes('today') && !pd.includes('just')) return false
      }
      return true
    })
  }, [mergedJobs, countryFilter, matchFilter, sortBy, workModeFilter, dateFilter])

  const handleStartRadar = async (e) => {
    e.preventDefault()
    const effectiveLocation = locationScope === 'country' ? 'India' : (targetLocation.trim() || 'Bengaluru, Karnataka, India')

    setRadarRunning(true)
    setRadarProgress(15)
    setRadarStatusText(`Sweeping LinkedIn, company career sites, and job boards for "${targetRoles}" in ${effectiveLocation}...`)
    setSourceStates({
      linkedin: { label: 'LinkedIn Jobs', status: 'Scanning', count: 0 },
      careers: { label: 'Company Career Sites', status: 'Scanning', count: 0 },
      boards: { label: 'Job Boards & Feeds', status: 'Scanning', count: 0 },
      tracker: { label: 'Pipeline Tracker Sync', status: 'Syncing', count: 0 },
    })

    // Launch background autonomous crawler + fast multi-source discovery in parallel
    let agentStarted = false
    const agentPromise = api.startAgent({
      target_roles: targetRoles,
      target_companies: targetCompanies,
      target_location: effectiveLocation,
      min_match_threshold: parseInt(minThreshold, 10) || 75,
      max_jobs: parseInt(maxJobs, 10) || 30,
      auto_tailor_resumes: true,
      auto_scout_hr: true,
      auto_sync_pipeline: true,
    }).then((res) => {
      if (res?.success) {
        agentStarted = true
        setAgentStatus((prev) => ({ ...prev, state: 'running', progress_pct: 15 }))
      }
      return res
    }).catch(() => null)

    // Run fast multi-source discovery & auto-push to Application Tracker
    try {
      const [_, res] = await Promise.all([
        agentPromise,
        api.scrapeMcp({
          role: targetRoles,
          location: effectiveLocation,
          company: targetCompanies.trim() || undefined,
          max_results: parseInt(maxJobs, 10) || 30,
          work_mode: workModeFilter,
          experience_range: expFilter,
          date_posted: dateFilter,
          include_linkedin: true,
          auto_save: true,
        }),
      ])

      if (res?.success && res.jobs) {
        setDiscoveredJobs(res.jobs)
        const liCount = res.jobs.filter((j) => (j.source || '').toLowerCase().includes('linkedin')).length
        const careerCount = res.jobs.filter((j) => {
          const s = (j.source || '').toLowerCase()
          return s.includes('greenhouse') || s.includes('lever') || s.includes('career') || s.includes('workday')
        }).length
        const boardCount = Math.max(0, res.jobs.length - liCount - careerCount)
        const pushed = res.new_count ?? res.count ?? res.jobs.length

        setSourceStates({
          linkedin: { label: 'LinkedIn Jobs', status: 'Done', count: liCount },
          careers: { label: 'Company Career Sites', status: agentStarted ? 'Scanning' : 'Done', count: careerCount },
          boards: { label: 'Job Boards & Feeds', status: 'Done', count: boardCount },
          tracker: { label: 'Pipeline Tracker Sync', status: 'Synced', count: pushed },
        })
        if (agentStarted) {
          setRadarProgress((prev) => Math.max(prev, 70))
          setRadarStatusText(`Found ${res.count} jobs (+${pushed} pushed to Application Tracker). Deep career-site scan continuing in background...`)
        } else {
          setRadarRunning(false)
          setRadarProgress(100)
          setRadarStatusText(`Radar scan complete! Found ${res.count} jobs (+${pushed} pushed to Application Tracker).`)
        }
        if (refreshJobs) refreshJobs()
      } else {
        setSourceStates((prev) => ({
          ...prev,
          linkedin: { ...prev.linkedin, status: 'Done' },
          careers: { ...prev.careers, status: agentStarted ? 'Scanning' : 'Done' },
          boards: { ...prev.boards, status: 'Done' },
        }))
        if (!agentStarted) {
          setRadarRunning(false)
          setRadarProgress(100)
          setRadarStatusText('Radar scan finished. Adjust filters or try broader keywords if needed.')
        }
      }
    } catch (err) {
      if (!agentStarted) setRadarRunning(false)
      toast({ title: 'Radar Search Notice', description: err.message, status: 'warning', duration: 3500 })
    }
  }

  const handleStopRadar = async () => {
    try {
      await api.stopAgent()
    } catch (_) {}
    setRadarRunning(false)
    setRadarStatusText('Radar scan paused.')
    setSourceStates((prev) => ({
      linkedin: { ...prev.linkedin, status: prev.linkedin.status === 'Scanning' ? 'Paused' : prev.linkedin.status },
      careers: { ...prev.careers, status: prev.careers.status === 'Scanning' ? 'Paused' : prev.careers.status },
      boards: { ...prev.boards, status: prev.boards.status === 'Scanning' ? 'Paused' : prev.boards.status },
      tracker: { ...prev.tracker, status: 'Synced' },
    }))
  }

  return (
    <Box maxW="1500px" mx="auto" py={1}>
      {/* Top 2-Column Layout: Requirements Form + Live Job Radar */}
      <Grid templateColumns={{ base: '1fr', lg: '1.15fr 0.95fr' }} gap={5} mb={5}>
        {/* Left: User Job Requirements Form */}
        <Box bg={cardBg} border="1px solid" borderColor={borderCol} borderRadius="xl" p={5} boxShadow="xs">
          <Flex justify="space-between" align="center" mb={4} wrap="wrap" gap={2}>
            <HStack spacing={2.5}>
              <Flex w="34px" h="34px" borderRadius="lg" bg={surfaceSub} color={headingCol} align="center" justify="center">
                <FiCompass size={18} />
              </Flex>
              <Box>
                <Heading size="sm" color={headingCol} fontWeight="700">
                  Job Requirements &amp; Radar Search
                </Heading>
                <Text fontSize="xs" color={subCol}>
                  Tell us what you are looking for — we scan LinkedIn, career sites &amp; job boards automatically.
                </Text>
              </Box>
            </HStack>
          </Flex>

          <form onSubmit={handleStartRadar}>
            <VStack spacing={3.5} align="stretch">
              <FormControl isRequired>
                <FormLabel fontSize="xs" fontWeight="600" color={headingCol} mb={1}>
                  Target Job Roles / Skills
                </FormLabel>
                <Input
                  size="sm"
                  value={targetRoles}
                  onChange={(e) => setTargetRoles(e.target.value)}
                  placeholder="e.g. Software Engineer, Full Stack Developer, AI Engineer"
                  borderColor={borderCol}
                  bg={isDark ? '#2E1250' : '#FFFFFF'}
                />
              </FormControl>

              <SimpleGrid columns={{ base: 1, sm: 2 }} spacing={3}>
                <FormControl>
                  <FormLabel fontSize="xs" fontWeight="600" color={headingCol} mb={1}>
                    Location Scope
                  </FormLabel>
                  <Select
                    size="sm"
                    value={locationScope}
                    onChange={(e) => setLocationScope(e.target.value)}
                    borderColor={borderCol}
                    bg={isDark ? '#2E1250' : '#FFFFFF'}
                  >
                    <option value="city">Specific City / Region</option>
                    <option value="country">Entire Country (India)</option>
                  </Select>
                </FormControl>

                <FormControl>
                  <FormLabel fontSize="xs" fontWeight="600" color={headingCol} mb={1}>
                    Preferred Location
                  </FormLabel>
                  <Input
                    size="sm"
                    isDisabled={locationScope === 'country'}
                    value={locationScope === 'country' ? 'India (All Cities)' : targetLocation}
                    onChange={(e) => setTargetLocation(e.target.value)}
                    placeholder="Bengaluru, Karnataka, India"
                    borderColor={borderCol}
                    bg={isDark ? '#2E1250' : '#FFFFFF'}
                  />
                </FormControl>
              </SimpleGrid>

              <SimpleGrid columns={{ base: 1, sm: 3 }} spacing={3}>
                <FormControl>
                  <FormLabel fontSize="xs" fontWeight="600" color={headingCol} mb={1}>
                    Experience Level
                  </FormLabel>
                  <Select
                    size="sm"
                    value={expFilter}
                    onChange={(e) => setExpFilter(e.target.value)}
                    borderColor={borderCol}
                    bg={isDark ? '#2E1250' : '#FFFFFF'}
                  >
                    <option value="0-2">0–2 Years (Entry / Junior)</option>
                    <option value="2-5">2–5 Years (Mid-Level)</option>
                    <option value="5+">5+ Years (Senior)</option>
                    <option value="any">Any Experience</option>
                  </Select>
                </FormControl>

                <FormControl>
                  <FormLabel fontSize="xs" fontWeight="600" color={headingCol} mb={1}>
                    Work Mode
                  </FormLabel>
                  <Select
                    size="sm"
                    value={workModeFilter}
                    onChange={(e) => setWorkModeFilter(e.target.value)}
                    borderColor={borderCol}
                    bg={isDark ? '#2E1250' : '#FFFFFF'}
                  >
                    <option value="all">All Work Modes</option>
                    <option value="remote">Remote Only</option>
                    <option value="hybrid">Hybrid</option>
                    <option value="onsite">On-Site</option>
                  </Select>
                </FormControl>

                <FormControl>
                  <FormLabel fontSize="xs" fontWeight="600" color={headingCol} mb={1}>
                    Posted Within
                  </FormLabel>
                  <Select
                    size="sm"
                    value={dateFilter}
                    onChange={(e) => setDateFilter(e.target.value)}
                    borderColor={borderCol}
                    bg={isDark ? '#2E1250' : '#FFFFFF'}
                  >
                    <option value="any">Any Time</option>
                    <option value="24h">Last 24 Hours</option>
                    <option value="7d">Last 7 Days</option>
                  </Select>
                </FormControl>
              </SimpleGrid>

              <SimpleGrid columns={{ base: 1, sm: 3 }} spacing={3}>
                <FormControl>
                  <FormLabel fontSize="xs" fontWeight="600" color={headingCol} mb={1}>
                    Target Companies (Optional)
                  </FormLabel>
                  <Input
                    size="sm"
                    value={targetCompanies}
                    onChange={(e) => setTargetCompanies(e.target.value)}
                    placeholder="Amazon, Razorpay, Stripe..."
                    borderColor={borderCol}
                    bg={isDark ? '#2E1250' : '#FFFFFF'}
                  />
                </FormControl>

                <FormControl>
                  <FormLabel fontSize="xs" fontWeight="600" color={headingCol} mb={1}>
                    Minimum Match %
                  </FormLabel>
                  <Select
                    size="sm"
                    value={minThreshold}
                    onChange={(e) => setMinThreshold(e.target.value)}
                    borderColor={borderCol}
                    bg={isDark ? '#2E1250' : '#FFFFFF'}
                  >
                    <option value="60">60%+ Match</option>
                    <option value="75">75%+ Match</option>
                    <option value="85">85%+ Match</option>
                  </Select>
                </FormControl>

                <FormControl>
                  <FormLabel fontSize="xs" fontWeight="600" color={headingCol} mb={1}>
                    Max Jobs to Fetch
                  </FormLabel>
                  <Select
                    size="sm"
                    value={maxJobs}
                    onChange={(e) => setMaxJobs(e.target.value)}
                    borderColor={borderCol}
                    bg={isDark ? '#2E1250' : '#FFFFFF'}
                  >
                    <option value="15">15 Jobs</option>
                    <option value="30">30 Jobs</option>
                    <option value="50">50 Jobs</option>
                  </Select>
                </FormControl>
              </SimpleGrid>

              <HStack spacing={3} pt={1} wrap="wrap">
                <Button
                  type="submit"
                  size="sm"
                  bg={primaryBg}
                  color={primaryText}
                  _hover={{ opacity: 0.9 }}
                  fontWeight="700"
                  leftIcon={<FiSearch />}
                  isLoading={radarRunning}
                  loadingText="Scanning Radar..."
                  px={5}
                >
                  Start Job Radar
                </Button>

                {radarRunning && (
                  <Button
                    size="sm"
                    variant="outline"
                    borderColor="#FF4D6D"
                    color="#FF4D6D"
                    leftIcon={<FiSquare />}
                    onClick={handleStopRadar}
                  >
                    Stop Scan
                  </Button>
                )}

                <Button
                  size="sm"
                  variant="ghost"
                  color={isDark ? '#FFD60A' : '#2B0A3D'}
                  rightIcon={<FiArrowRight />}
                  onClick={() => onNavigateTab && onNavigateTab('pipeline')}
                >
                  Open Application Tracker
                </Button>
              </HStack>
            </VStack>
          </form>
        </Box>

        {/* Right: Live Job Radar & Source Progress */}
        <Box bg={cardBg} border="1px solid" borderColor={borderCol} borderRadius="xl" p={5} boxShadow="xs">
          <Flex justify="space-between" align="center" mb={3}>
            <HStack spacing={2}>
              <FiCompass color={isDark ? '#FFD60A' : '#2B0A3D'} />
              <Text fontSize="sm" fontWeight="700" color={headingCol}>Live Job Radar</Text>
            </HStack>
            <Badge
              bg={radarRunning ? (isDark ? 'rgba(46,230,166,0.18)' : '#ECFDF5') : surfaceSub}
              color={radarRunning ? successCol : headingCol}
              borderRadius="full"
              px={2.5}
              py={0.5}
              fontSize="2xs"
              fontWeight="700"
            >
              {radarRunning ? 'LIVE SCANNING' : mergedJobs.length > 0 ? 'SCAN COMPLETE' : 'READY'}
            </Badge>
          </Flex>

          <Flex direction={{ base: 'column', sm: 'row' }} align="center" gap={4}>
            <JobRadarVisual isScanning={radarRunning} foundCount={mergedJobs.length} isDark={isDark} />

            <VStack align="stretch" spacing={2.5} flex={1} w="full">
              <Box>
                <Flex justify="space-between" mb={1}>
                  <Text fontSize="xs" fontWeight="600" color={headingCol}>Scan Progress</Text>
                  <Text fontSize="xs" fontWeight="700" color={isDark ? '#FFD60A' : '#2B0A3D'}>{radarProgress}%</Text>
                </Flex>
                <Progress
                  value={radarProgress}
                  size="sm"
                  borderRadius="full"
                  bg={surfaceSub}
                  sx={{ '& > div': { bg: isDark ? '#FFD60A' : '#2B0A3D' } }}
                />
                <Text fontSize="2xs" color={subCol} mt={1.5} noOfLines={2}>
                  {radarStatusText}
                </Text>
              </Box>

              {/* Source-by-Source Status */}
              <VStack align="stretch" spacing={1.5}>
                {Object.entries(sourceStates).map(([key, src]) => (
                  <Flex
                    key={key}
                    justify="space-between"
                    align="center"
                    px={3}
                    py={1.5}
                    borderRadius="lg"
                    bg={surfaceSub}
                    border="1px solid"
                    borderColor={borderCol}
                  >
                    <Text fontSize="xs" fontWeight="600" color={headingCol}>{src.label}</Text>
                    <HStack spacing={2}>
                      {src.count > 0 && (
                        <Text fontSize="2xs" fontWeight="700" color={successCol}>
                          {src.count} {key === 'tracker' ? 'pushed' : 'found'}
                        </Text>
                      )}
                      <Badge
                        fontSize="2xs"
                        borderRadius="md"
                        px={2}
                        bg={
                          src.status === 'Done' || src.status === 'Synced'
                            ? (isDark ? 'rgba(46,230,166,0.18)' : '#ECFDF5')
                            : src.status === 'Scanning' || src.status === 'Syncing'
                              ? (isDark ? 'rgba(58,134,255,0.2)' : '#EFF6FF')
                              : (isDark ? '#21093A' : '#FFFFFF')
                        }
                        color={
                          src.status === 'Done' || src.status === 'Synced'
                            ? successCol
                            : src.status === 'Scanning' || src.status === 'Syncing'
                              ? '#3A86FF'
                              : subCol
                        }
                      >
                        {src.status}
                      </Badge>
                    </HStack>
                  </Flex>
                ))}
              </VStack>
            </VStack>
          </Flex>
        </Box>
      </Grid>

      {/* Discovered Matches List (Auto-Pushed to Application Tracker) */}
      <Box bg={cardBg} border="1px solid" borderColor={borderCol} borderRadius="xl" p={5} boxShadow="xs">
        <Flex justify="space-between" align="center" mb={4} wrap="wrap" gap={3}>
          <HStack spacing={2.5}>
            <Heading size="sm" color={headingCol} fontWeight="700">
              Radar Matches Found ({displayedJobs.length})
            </Heading>
            {mergedJobs.length > 0 && (
              <Badge bg={isDark ? 'rgba(46,230,166,0.18)' : '#ECFDF5'} color={successCol} borderRadius="full" px={2.5} py={0.5} fontSize="2xs">
                <HStack spacing={1}>
                  <FiCheckCircle size={11} />
                  <span>Pushed to Application Tracker</span>
                </HStack>
              </Badge>
            )}
          </HStack>

          <HStack spacing={2} wrap="wrap">
            <Select
              size="xs"
              w="140px"
              value={countryFilter}
              onChange={(e) => setCountryFilter(e.target.value)}
              borderColor={borderCol}
              bg={isDark ? '#2E1250' : '#FFFFFF'}
            >
              <option value="All">All Countries</option>
              {uniqueCountries.map((c) => (
                <option key={c.country} value={c.country}>{c.label}</option>
              ))}
            </Select>

            <Select
              size="xs"
              w="130px"
              value={matchFilter}
              onChange={(e) => setMatchFilter(e.target.value)}
              borderColor={borderCol}
              bg={isDark ? '#2E1250' : '#FFFFFF'}
            >
              {MATCH_PERCENT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </Select>

            <Select
              size="xs"
              w="150px"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              borderColor={borderCol}
              bg={isDark ? '#2E1250' : '#FFFFFF'}
            >
              <option value="date_desc">Newest Posted</option>
              <option value="match_desc">Highest Match %</option>
            </Select>
          </HStack>
        </Flex>

        {displayedJobs.length === 0 ? (
          <Flex direction="column" align="center" justify="center" py={10} textAlign="center" bg={surfaceSub} borderRadius="xl" border="1px dashed" borderColor={borderCol}>
            <FiCompass size={28} color={isDark ? '#FFD60A' : '#2B0A3D'} />
            <Text fontSize="sm" fontWeight="700" color={headingCol} mt={2}>
              {radarRunning ? 'Radar is sweeping job sources...' : 'Ready to scan for matching roles'}
            </Text>
            <Text fontSize="xs" color={subCol} maxW="440px" mt={1}>
              {radarRunning
                ? 'Matching roles will appear here and automatically sync into your Application Tracker.'
                : 'Fill in your job requirements above and click Start Job Radar to discover matching openings.'}
            </Text>
          </Flex>
        ) : (
          <Box overflowX="auto">
            <Table size="sm" variant="simple">
              <Thead>
                <Tr>
                  <Th color={subCol} borderColor={borderCol}>Match</Th>
                  <Th color={subCol} borderColor={borderCol}>Role &amp; Company</Th>
                  <Th color={subCol} borderColor={borderCol}>Location</Th>
                  <Th color={subCol} borderColor={borderCol}>Source</Th>
                  <Th color={subCol} borderColor={borderCol} textAlign="right">Actions</Th>
                </Tr>
              </Thead>
              <Tbody>
                {displayedJobs.map((job, idx) => {
                  const score = Number(job.match_score) || 82
                  return (
                    <Tr key={job.id || job.url || idx} _hover={{ bg: surfaceSub }}>
                      <Td borderColor={borderCol}>
                        <Badge
                          borderRadius="full"
                          px={2.5}
                          py={0.5}
                          fontSize="xs"
                          fontWeight="700"
                          bg={score >= 80 ? (isDark ? 'rgba(46,230,166,0.18)' : '#ECFDF5') : (isDark ? 'rgba(255,214,10,0.18)' : '#FFFBEB')}
                          color={score >= 80 ? successCol : (isDark ? '#FFD60A' : '#B45309')}
                        >
                          {score}%
                        </Badge>
                      </Td>
                      <Td borderColor={borderCol}>
                        <Text fontSize="xs" fontWeight="700" color={headingCol}>{job.title}</Text>
                        <Text fontSize="2xs" color={subCol}>
                          {job.company} {job.posted_date ? `• ${job.posted_date}` : ''}
                        </Text>
                      </Td>
                      <Td borderColor={borderCol}>
                        <HStack spacing={1}>
                          <FiMapPin size={11} color={subCol} />
                          <Text fontSize="xs" color={subCol} noOfLines={1}>
                            {getCountryFlag(job.location)} {job.location || 'India'}
                          </Text>
                        </HStack>
                      </Td>
                      <Td borderColor={borderCol}>
                        <Badge fontSize="2xs" borderRadius="md" px={2} bg={surfaceSub} color={headingCol} border="1px solid" borderColor={borderCol}>
                          {job.source || 'Career Site'}
                        </Badge>
                      </Td>
                      <Td borderColor={borderCol} textAlign="right">
                        <HStack spacing={1.5} justify="flex-end">
                          {onSelectJobForCv && job.id && (
                            <Button size="xs" variant="outline" borderColor={borderCol} color={headingCol} leftIcon={<FiFileText size={11} />} onClick={() => onSelectJobForCv(job.id, job.pdf_filename)}>
                              CV
                            </Button>
                          )}
                          {onSelectJobForCoverLetter && (
                            <Button size="xs" variant="outline" borderColor={borderCol} color={headingCol} leftIcon={<FiEdit3 size={11} />} onClick={() => onSelectJobForCoverLetter(job)}>
                              Letter
                            </Button>
                          )}
                          {onFindHrForCompany && job.company && (
                            <Button size="xs" variant="outline" borderColor={borderCol} color={headingCol} leftIcon={<FiUsers size={11} />} onClick={() => onFindHrForCompany(job.company)}>
                              HR
                            </Button>
                          )}
                          {job.url && (
                            <Button
                              as="a"
                              href={job.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              size="xs"
                              bg={primaryBg}
                              color={primaryText}
                              _hover={{ opacity: 0.9 }}
                              rightIcon={<FiExternalLink size={11} />}
                            >
                              Open
                            </Button>
                          )}
                        </HStack>
                      </Td>
                    </Tr>
                  )
                })}
              </Tbody>
            </Table>
          </Box>
        )}
      </Box>
    </Box>
  )
}
