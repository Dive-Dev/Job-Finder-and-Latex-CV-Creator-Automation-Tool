import React, { useEffect, useState } from 'react'
import {
  Box,
  Flex,
  Grid,
  SimpleGrid,
  VStack,
  HStack,
  Text,
  Heading,
  Button,
  Badge,
  Progress,
  useColorMode,
} from '@chakra-ui/react'
import {
  FiBriefcase,
  FiSend,
  FiCheckCircle,
  FiTarget,
  FiCompass,
  FiFileText,
  FiEdit3,
  FiMessageSquare,
  FiSearch,
  FiUser,
  FiUsers,
  FiSettings,
  FiArrowRight,
  FiCalendar,
  FiClock,
  FiMusic,
  FiPlay,
  FiPause,
} from 'react-icons/fi'
import { api } from '../api'
import { lofiEngine } from '../utils/lofiPlayer'

function Sparkline({ color = '#4F46E5', points = '0,26 24,22 48,24 72,15 96,17 120,6' }) {
  return (
    <svg viewBox="0 0 120 32" style={{ width: '100%', height: '32px', display: 'block', color }} preserveAspectRatio="none">
      <defs>
        <linearGradient id={`grad-${color.replace('#', '')}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.22" />
          <stop offset="100%" stopColor={color} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <polygon points={`0,32 ${points} 120,32`} fill={`url(#grad-${color.replace('#', '')})`} />
      <polyline fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" points={points} />
    </svg>
  )
}

export default function DashboardTab({ jobs = [], profile = null, onNavigateTab, onOpenJob }) {
  const { colorMode } = useColorMode()
  const isDark = colorMode === 'dark'
  const [analytics, setAnalytics] = useState(null)
  const [lofiPlaying, setLofiPlaying] = useState(lofiEngine.isPlaying)

  useEffect(() => {
    api.getAnalyticsOverview().then((res) => {
      if (res?.success) setAnalytics(res.analytics)
    }).catch(() => {})
  }, [jobs.length])

  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const firstName = (profile?.name || 'Divesh').split(' ')[0]

  const totalJobs = jobs.length
  const avgMatch = totalJobs > 0
    ? Math.round(jobs.reduce((acc, j) => acc + (Number(j.match_score) || 75), 0) / totalJobs)
    : (analytics?.avg_match_score ?? 0)
  const appliedCount = jobs.filter((j) => j.status === 'Applied').length
  const interviewingCount = jobs.filter((j) => j.status === 'Interviewing').length
  const snapshots = analytics?.snapshots_by_state || {}
  const preparedCount = (snapshots.REVIEW_PENDING || 0) + (snapshots.USER_APPROVED || 0) + (snapshots.SUBMISSION_VERIFIED || 0)
  const autoAppliedCount = Math.max(appliedCount, snapshots.SUBMISSION_VERIFIED || 0, preparedCount)

  // Compute Goal Progress %
  const profileComplete = Boolean(profile?.name && profile?.email && (profile?.skills || []).length > 0)
  const resumeOptimized = jobs.some((j) => j.pdf_filename) || preparedCount > 0
  const appliedGoalMet = autoAppliedCount >= 10
  const interviewGoalMet = interviewingCount >= 1
  const completedSteps = [profileComplete, resumeOptimized, totalJobs > 0, appliedGoalMet || interviewGoalMet].filter(Boolean).length
  const goalPct = Math.min(100, Math.max(25, Math.round((completedSteps / 4) * 100)))

  const ringRadius = 46
  const ringCircumference = 2 * Math.PI * ringRadius
  const ringOffset = ringCircumference * (1 - goalPct / 100)

  const cardBg = isDark ? '#21093A' : '#FFFFFF'
  const surfaceSub = isDark ? '#2E1250' : '#FFF4E0'
  const borderCol = isDark ? '#3D1C5C' : '#E5D5C0'
  const headingCol = isDark ? '#FFF4E0' : '#2B0A3D'
  const subCol = isDark ? '#C9B8D9' : '#5B4A66'
  const primaryBg = isDark ? '#FFD60A' : '#2B0A3D'
  const primaryText = isDark ? '#2B0A3D' : '#FFF4E0'
  const brandHighlight = isDark ? '#FFD60A' : '#2B0A3D'
  const successCol = isDark ? '#2EE6A6' : '#059669'
  const infoCol = '#3A86FF'
  const accentCol = '#FF4D6D'

  const quickTiles = [
    { id: 'agent', label: 'Smart Job Finder', icon: FiCompass, bg: isDark ? 'rgba(255,214,10,0.14)' : '#FFF4E0', color: isDark ? '#FFD60A' : '#2B0A3D' },
    { id: 'browser', label: 'Auto-Apply Pilot', icon: FiSend, bg: isDark ? 'rgba(58,134,255,0.16)' : '#EFF6FF', color: '#3A86FF' },
    { id: 'latex', label: 'Resume Builder', icon: FiFileText, bg: isDark ? 'rgba(46,230,166,0.16)' : '#ECFDF5', color: successCol },
    { id: 'coverletter', label: 'Cover Letters', icon: FiEdit3, bg: isDark ? 'rgba(255,77,109,0.16)' : '#FFF1F2', color: '#FF4D6D' },
    { id: 'prep', label: 'Interview Practice', icon: FiMessageSquare, bg: isDark ? 'rgba(255,214,10,0.14)' : '#FFFBEB', color: isDark ? '#FFD60A' : '#D97706' },
    { id: 'ai', label: 'Job Match Scan', icon: FiTarget, bg: isDark ? 'rgba(46,230,166,0.16)' : '#ECFDF5', color: successCol },
    { id: 'companies', label: 'Company Explorer', icon: FiBriefcase, bg: isDark ? 'rgba(58,134,255,0.16)' : '#EFF6FF', color: '#3A86FF' },
    { id: 'intel', label: 'Company Research', icon: FiSearch, bg: isDark ? 'rgba(255,77,109,0.16)' : '#FFF1F2', color: '#FF4D6D' },
    { id: 'profile', label: 'My Profile', icon: FiUser, bg: isDark ? 'rgba(255,214,10,0.14)' : '#FFF4E0', color: isDark ? '#FFD60A' : '#2B0A3D' },
    { id: 'contacts', label: 'Recruiter Contacts', icon: FiUsers, bg: isDark ? 'rgba(46,230,166,0.16)' : '#ECFDF5', color: successCol },
    { id: 'settings', label: 'Settings', icon: FiSettings, bg: isDark ? 'rgba(201,184,217,0.16)' : '#F3F4F6', color: isDark ? '#FFF4E0' : '#2B0A3D' },
  ]

  const recentJobs = jobs.slice(0, 4)
  const topMatches = [...jobs].sort((a, b) => (Number(b.match_score) || 0) - (Number(a.match_score) || 0)).slice(0, 3)
  const savedJobs = jobs.filter((j) => !j.status || j.status === 'Saved' || j.status === 'Discovered')
  const appliedJobs = jobs.filter((j) => j.status === 'Applied')
  const interviewingJobs = jobs.filter((j) => j.status === 'Interviewing')
  const offerJobs = jobs.filter((j) => j.status === 'Offer')

  return (
    <Box maxW="1480px" mx="auto" py={1}>
      {/* Hero Welcome Banner */}
      <Box
        mb={5}
        borderRadius="2xl"
        overflow="hidden"
        border="1px solid"
        borderColor={borderCol}
        bg={
          isDark
            ? 'linear-gradient(120deg, #21093A 0%, #2E1250 60%, #140620 100%)'
            : 'linear-gradient(120deg, #FFF4E0 0%, #FFE8C8 55%, #FDE2B8 100%)'
        }
        p={{ base: 5, md: 6 }}
      >
        <Flex direction={{ base: 'column', md: 'row' }} align="center" justify="space-between" gap={6}>
          <VStack align="start" spacing={2.5} maxW="620px">
            <Heading size="lg" color={headingCol} fontWeight="800" letterSpacing="-0.02em">
              {greeting}, {firstName}!
            </Heading>
            <Text fontSize="sm" color={subCol}>
              Let&apos;s take the next step in your career journey with Karyanande AI — इस बार काम मेरा · ಈ ಸಲ ಕೆಲಸ ನಂದೆ.
            </Text>
            <HStack spacing={3} pt={1} wrap="wrap">
              <Button
                size="sm"
                bg={primaryBg}
                color={primaryText}
                _hover={{ opacity: 0.9 }}
                rightIcon={<FiArrowRight />}
                borderRadius="lg"
                fontWeight="700"
                px={4}
                onClick={() => onNavigateTab && onNavigateTab('pipeline')}
              >
                View Your Progress
              </Button>
              <Button
                size="sm"
                variant="outline"
                bg={isDark ? '#2E1250' : '#FFFFFF'}
                color={headingCol}
                borderColor={borderCol}
                leftIcon={<FiMusic size={14} />}
                rightIcon={lofiPlaying ? <FiPause size={13} /> : <FiPlay size={13} />}
                onClick={() => {
                  if (lofiEngine.isPlaying) {
                    lofiEngine.stop()
                    setLofiPlaying(false)
                  } else {
                    lofiEngine.start()
                    setLofiPlaying(true)
                  }
                }}
              >
                {lofiPlaying ? 'Lo-Fi Playing' : 'Lo-Fi Focus'}
              </Button>
            </HStack>
          </VStack>

          <Box
            w={{ base: 'full', md: '300px' }}
            h="145px"
            borderRadius="xl"
            overflow="hidden"
            boxShadow="md"
            border="1px solid"
            borderColor={borderCol}
            flexShrink={0}
          >
            <img
              src="/images/career_studio_hero.jpg"
              alt="Karyanande AI Career Studio"
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          </Box>
        </Flex>
      </Box>

      {/* 4 KPI Stat Cards with Sparklines */}
      <SimpleGrid columns={{ base: 1, sm: 2, lg: 4 }} spacing={4} mb={5}>
        {[
          { label: 'Jobs Found', value: totalJobs, delta: '+Live', color: brandHighlight, icon: FiBriefcase, pts: '0,26 24,22 48,25 72,14 96,18 120,6' },
          { label: 'Resumes & Auto-Fill', value: autoAppliedCount, delta: '+Ready', color: successCol, icon: FiSend, pts: '0,28 24,24 48,20 72,22 96,10 120,5' },
          { label: 'In Pipeline', value: totalJobs - appliedCount, delta: `${avgMatch}% Avg`, color: infoCol, icon: FiCheckCircle, pts: '0,25 24,21 48,18 72,16 96,14 120,8' },
          { label: 'Interviews Scheduled', value: interviewingCount, delta: 'Active', color: accentCol, icon: FiTarget, pts: '0,28 24,26 48,24 72,20 96,14 120,7' },
        ].map((kpi) => {
          const KpiIcon = kpi.icon
          return (
            <Box
              key={kpi.label}
              bg={cardBg}
              border="1px solid"
              borderColor={borderCol}
              borderRadius="xl"
              p={4}
              boxShadow="xs"
            >
              <Flex justify="space-between" align="start" mb={2}>
                <HStack spacing={3}>
                  <Flex
                    w="38px"
                    h="38px"
                    align="center"
                    justify="center"
                    borderRadius="lg"
                    bg={`${kpi.color}18`}
                    color={kpi.color}
                  >
                    <KpiIcon size={18} />
                  </Flex>
                  <Box>
                    <Text fontSize="xl" fontWeight="800" color={headingCol} lineHeight="1.1">
                      {kpi.value}
                    </Text>
                    <Text fontSize="xs" color={subCol} fontWeight="500">
                      {kpi.label}
                    </Text>
                  </Box>
                </HStack>
                <Text fontSize="xs" fontWeight="700" color={successCol}>
                  {kpi.delta}
                </Text>
              </Flex>
              <Sparkline color={kpi.color} points={kpi.pts} />
            </Box>
          )
        })}
      </SimpleGrid>

      {/* Auto-Apply Pilot + Hand-Picked Job Matches (CareerPilot Mockup Alignment) */}
      <Grid templateColumns={{ base: '1fr', lg: '0.95fr 1.35fr' }} gap={5} mb={5}>
        {/* Auto-Apply Pilot Card */}
        <Box bg={cardBg} border="1px solid" borderColor={borderCol} borderRadius="xl" p={5} boxShadow="xs">
          <Flex justify="space-between" align="center" mb={3}>
            <HStack spacing={2}>
              <FiSend color={brandHighlight} />
              <Text fontSize="sm" fontWeight="700" color={headingCol}>Auto-Apply Pilot</Text>
            </HStack>
            <Badge bg={isDark ? 'rgba(46,230,166,0.16)' : '#ECFDF5'} color={successCol} borderRadius="full" px={2.5} py={0.5} fontSize="2xs" fontWeight="700">
              Human-Approved
            </Badge>
          </Flex>
          <Text fontSize="xs" color={subCol} mb={3}>
            {preparedCount > 0
              ? `${preparedCount} tailored application${preparedCount === 1 ? '' : 's'} prepared and ready for your review.`
              : 'Tailors your LaTeX resume, fills portal forms, and pauses before final submit.'}
          </Text>
          <Progress
            value={totalJobs > 0 ? Math.min(100, Math.round(((appliedCount + preparedCount) / Math.max(1, totalJobs)) * 100)) : 20}
            size="sm"
            borderRadius="full"
            mb={3}
            bg={surfaceSub}
            sx={{ '& > div': { bg: brandHighlight } }}
          />
          <HStack spacing={2.5} wrap="wrap">
            <Button
              size="sm"
              bg={primaryBg}
              color={primaryText}
              _hover={{ opacity: 0.9 }}
              fontWeight="700"
              onClick={() => onNavigateTab && onNavigateTab('browser')}
            >
              Open Auto-Apply Pilot
            </Button>
            <Button
              size="sm"
              variant="outline"
              borderColor={borderCol}
              color={headingCol}
              onClick={() => onNavigateTab && onNavigateTab('pipeline')}
            >
              View Applied ({appliedCount})
            </Button>
          </HStack>
        </Box>

        {/* Hand-Picked Job Matches */}
        <Box bg={cardBg} border="1px solid" borderColor={borderCol} borderRadius="xl" p={5} boxShadow="xs">
          <Flex justify="space-between" align="center" mb={3}>
            <Text fontSize="sm" fontWeight="700" color={headingCol}>Hand-Picked Job Matches (Ready to Approve)</Text>
            <Button size="xs" variant="ghost" color={brandHighlight} rightIcon={<FiArrowRight />} onClick={() => onNavigateTab && onNavigateTab('agent')}>
              Smart Finder
            </Button>
          </Flex>
          <SimpleGrid columns={{ base: 1, md: 3 }} spacing={3}>
            {topMatches.length > 0 ? topMatches.map((job) => (
              <Box
                key={job.id}
                p={3}
                borderRadius="lg"
                bg={surfaceSub}
                border="1px solid"
                borderColor={borderCol}
                display="flex"
                flexDirection="column"
                justifyContent="space-between"
                gap={2}
              >
                <Box>
                  <Text fontSize="xs" fontWeight="700" color={headingCol} noOfLines={1}>{job.company}</Text>
                  <Text fontSize="xs" fontWeight="600" color={subCol} noOfLines={1}>{job.title}</Text>
                  <Text fontSize="2xs" color={successCol} fontWeight="700" mt={1}>
                    {job.match_score || 85}% Match &bull; {job.location || 'India'}
                  </Text>
                </Box>
                <Button
                  size="xs"
                  w="full"
                  bg={primaryBg}
                  color={primaryText}
                  _hover={{ opacity: 0.9 }}
                  fontWeight="700"
                  onClick={() => (onOpenJob ? onOpenJob(job) : onNavigateTab && onNavigateTab('browser'))}
                >
                  Review &amp; Apply
                </Button>
              </Box>
            )) : (
              <Text fontSize="xs" color={subCol}>Run Smart Job Finder to populate hand-picked matches.</Text>
            )}
          </SimpleGrid>
        </Box>
      </Grid>

      {/* Application Tracker (Where You Stand) */}
      <Box bg={cardBg} border="1px solid" borderColor={borderCol} borderRadius="xl" p={5} boxShadow="xs" mb={5}>
        <Flex justify="space-between" align="center" mb={3}>
          <Text fontSize="sm" fontWeight="700" color={headingCol}>Application Tracker (Where You Stand)</Text>
          <Button size="xs" variant="ghost" color={brandHighlight} rightIcon={<FiArrowRight />} onClick={() => onNavigateTab && onNavigateTab('pipeline')}>
            Open Tracker
          </Button>
        </Flex>
        <SimpleGrid columns={{ base: 1, sm: 2, lg: 4 }} spacing={3}>
          {[
            { label: 'Saved', items: savedJobs, accent: infoCol },
            { label: 'Applied', items: appliedJobs, accent: successCol },
            { label: 'Interviewing', items: interviewingJobs, accent: brandHighlight },
            { label: 'Offers', items: offerJobs, accent: accentCol },
          ].map((col) => (
            <Box key={col.label} p={3} borderRadius="lg" bg={surfaceSub} border="1px solid" borderColor={borderCol}>
              <HStack justify="space-between" mb={2}>
                <Text fontSize="xs" fontWeight="700" color={headingCol}>{col.label} ({col.items.length})</Text>
                <Box w="8px" h="8px" borderRadius="full" bg={col.accent} />
              </HStack>
              <VStack align="stretch" spacing={1.5}>
                {col.items.slice(0, 2).map((j) => (
                  <Text
                    key={j.id}
                    fontSize="2xs"
                    color={subCol}
                    noOfLines={1}
                    cursor="pointer"
                    _hover={{ color: headingCol, textDecoration: 'underline' }}
                    onClick={() => (onOpenJob ? onOpenJob(j) : onNavigateTab && onNavigateTab('pipeline'))}
                  >
                    {j.company} &bull; {j.title}
                  </Text>
                ))}
                {col.items.length === 0 && (
                  <Text fontSize="2xs" color={subCol}>No jobs in {col.label.toLowerCase()}</Text>
                )}
              </VStack>
            </Box>
          ))}
        </SimpleGrid>
      </Box>

      {/* Middle Row: Your Progress + Quick Access */}
      <Grid templateColumns={{ base: '1fr', lg: '1fr 1.25fr' }} spacing={5} gap={5} mb={5}>
        {/* Your Progress */}
        <Box bg={cardBg} border="1px solid" borderColor={borderCol} borderRadius="xl" p={5} boxShadow="xs">
          <Flex justify="space-between" align="center" mb={4}>
            <Text fontSize="sm" fontWeight="700" color={headingCol}>Your Progress</Text>
            <Badge bg={surfaceSub} color={subCol} borderRadius="md" px={2} py={0.5} fontSize="xs">
              Active Target
            </Badge>
          </Flex>

          <Flex align="center" justify="space-between" wrap="wrap" gap={4}>
            {/* Circular Progress Ring */}
            <Box position="relative" w="112px" h="112px" flexShrink={0}>
              <svg width="112" height="112" viewBox="0 0 112 112" style={{ color: brandHighlight }}>
                <circle
                  cx="56"
                  cy="56"
                  r={ringRadius}
                  fill="none"
                  stroke={surfaceSub}
                  strokeWidth="9"
                />
                <circle
                  cx="56"
                  cy="56"
                  r={ringRadius}
                  fill="none"
                  stroke={brandHighlight}
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  transform="rotate(-90 56 56)"
                />
              </svg>
              <Flex
                position="absolute"
                inset="0"
                direction="column"
                align="center"
                justify="center"
              >
                <Text fontSize="xl" fontWeight="800" color={headingCol} lineHeight="1">
                  {goalPct}%
                </Text>
                <Text fontSize="2xs" color={subCol} mt={0.5}>
                  Goal Progress
                </Text>
              </Flex>
            </Box>

            {/* Checklist */}
            <VStack align="start" spacing={2} flex={1} minW="160px">
              {[
                { label: 'Profile Complete', done: profileComplete },
                { label: 'Resume Optimized', done: resumeOptimized },
                { label: `Discovered ${totalJobs} Jobs`, done: totalJobs > 0 },
                { label: 'Schedule Interviews', done: interviewGoalMet },
              ].map((step) => (
                <HStack key={step.label} spacing={2}>
                  <Box
                    w="16px"
                    h="16px"
                    borderRadius="full"
                    bg={step.done ? brandHighlight : 'transparent'}
                    border="2px solid"
                    borderColor={step.done ? brandHighlight : borderCol}
                    display="flex"
                    alignItems="center"
                    justifyContent="center"
                    color={primaryText}
                    fontSize="10px"
                    fontWeight="800"
                  >
                    {step.done ? '✓' : ''}
                  </Box>
                  <Text fontSize="xs" fontWeight="500" color={headingCol}>
                    {step.label}
                  </Text>
                </HStack>
              ))}
            </VStack>

            {/* Next Goal Box */}
            <Box
              p={3}
              borderRadius="lg"
              bg={surfaceSub}
              border="1px solid"
              borderColor={borderCol}
              minW="145px"
            >
              <Text fontSize="2xs" fontWeight="600" color={subCol}>Next Goal</Text>
              <Text fontSize="xs" fontWeight="700" color={headingCol} mt={0.5} mb={2}>
                Apply &amp; Track Interviews
              </Text>
              <Progress value={goalPct} size="xs" borderRadius="full" bg={borderCol} sx={{ '& > div': { bg: brandHighlight } }} />
            </Box>
          </Flex>
        </Box>

        {/* Quick Access Grid */}
        <Box bg={cardBg} border="1px solid" borderColor={borderCol} borderRadius="xl" p={5} boxShadow="xs">
          <Flex justify="space-between" align="center" mb={3}>
            <Text fontSize="sm" fontWeight="700" color={headingCol}>Quick Access</Text>
            <Button size="xs" variant="ghost" color={brandHighlight} rightIcon={<FiArrowRight />} onClick={() => onNavigateTab && onNavigateTab('agent')}>
              Explore All
            </Button>
          </Flex>

          <SimpleGrid columns={{ base: 2, sm: 3, md: 4 }} spacing={2.5}>
            {quickTiles.map((tile) => {
              const TileIcon = tile.icon
              return (
                <Flex
                  key={tile.id}
                  direction="column"
                  align="center"
                  justify="center"
                  p={2.5}
                  borderRadius="lg"
                  bg={tile.bg}
                  cursor="pointer"
                  transition="all 0.15s ease"
                  _hover={{ transform: 'translateY(-2px)', boxShadow: 'sm' }}
                  onClick={() => onNavigateTab && onNavigateTab(tile.id)}
                >
                  <Box color={tile.color} mb={1}>
                    <TileIcon size={17} />
                  </Box>
                  <Text fontSize="xs" fontWeight="600" color={headingCol} textAlign="center" noOfLines={1}>
                    {tile.label}
                  </Text>
                </Flex>
              )
            })}
          </SimpleGrid>
        </Box>
      </Grid>

      {/* Bottom Row: Recent Activity, Upcoming Tasks, Dream Big Card */}
      <Grid templateColumns={{ base: '1fr', lg: '1fr 1fr 0.9fr' }} gap={5}>
        {/* Recent Activity */}
        <Box bg={cardBg} border="1px solid" borderColor={borderCol} borderRadius="xl" p={5} boxShadow="xs">
          <Flex justify="space-between" align="center" mb={3}>
            <HStack spacing={2}>
              <FiClock color={brandHighlight} />
              <Text fontSize="sm" fontWeight="700" color={headingCol}>Recent Activity</Text>
            </HStack>
            <Button size="xs" variant="ghost" color={brandHighlight} rightIcon={<FiArrowRight />} onClick={() => onNavigateTab && onNavigateTab('pipeline')}>
              See All
            </Button>
          </Flex>

          <VStack align="stretch" spacing={2.5}>
            {recentJobs.length > 0 ? recentJobs.map((j) => (
              <Flex
                key={j.id}
                justify="space-between"
                align="center"
                p={2}
                borderRadius="md"
                cursor="pointer"
                _hover={{ bg: surfaceSub }}
                onClick={() => (onOpenJob ? onOpenJob(j) : onNavigateTab && onNavigateTab('pipeline'))}
              >
                <HStack spacing={2.5} minW={0}>
                  <Box w="8px" h="8px" borderRadius="full" bg={j.status === 'Applied' ? successCol : brandHighlight} flexShrink={0} />
                  <Text fontSize="xs" fontWeight="500" color={headingCol} isTruncated>
                    {j.status === 'Applied' ? 'Applied to' : 'Tracked'} {j.company} — {j.title}
                  </Text>
                </HStack>
                <Text fontSize="2xs" color={subCol} flexShrink={0} ml={2}>
                  {j.match_score ? `${j.match_score}%` : 'Ready'}
                </Text>
              </Flex>
            )) : (
              <Text fontSize="xs" color={subCol}>Run Smart Job Finder to start tracking opportunities.</Text>
            )}
          </VStack>
        </Box>

        {/* Upcoming Tasks */}
        <Box bg={cardBg} border="1px solid" borderColor={borderCol} borderRadius="xl" p={5} boxShadow="xs">
          <Flex justify="space-between" align="center" mb={3}>
            <HStack spacing={2}>
              <FiCalendar color={brandHighlight} />
              <Text fontSize="sm" fontWeight="700" color={headingCol}>Upcoming Tasks</Text>
            </HStack>
            <Button size="xs" variant="ghost" color={brandHighlight} rightIcon={<FiArrowRight />} onClick={() => onNavigateTab && onNavigateTab('browser')}>
              Auto Apply
            </Button>
          </Flex>

          <VStack align="stretch" spacing={2.5}>
            {[
              { title: 'Run Smart Job Finder for Bengaluru (0–2 yrs)', sub: 'Filter by Work Mode & Latest Posted', tab: 'agent' },
              { title: 'Review & Auto-Fill queued jobs', sub: `${preparedCount} prepared in Auto-Apply Pilot`, tab: 'browser' },
              { title: 'Practice Interview Prep & STAR stories', sub: 'Tailored to your target JD', tab: 'prep' },
            ].map((task) => (
              <Flex
                key={task.title}
                align="start"
                gap={2.5}
                p={2}
                borderRadius="md"
                cursor="pointer"
                _hover={{ bg: surfaceSub }}
                onClick={() => onNavigateTab && onNavigateTab(task.tab)}
              >
                <Box w="14px" h="14px" mt="2px" borderRadius="full" border="2px solid" borderColor={borderCol} flexShrink={0} />
                <Box>
                  <Text fontSize="xs" fontWeight="600" color={headingCol}>{task.title}</Text>
                  <Text fontSize="2xs" color={subCol}>{task.sub}</Text>
                </Box>
              </Flex>
            ))}
          </VStack>
        </Box>

        {/* Dream Big. Apply Smart. Card */}
        <Box
          borderRadius="xl"
          p={5}
          bg="linear-gradient(135deg, #21093A 0%, #2B0A3D 55%, #FF4D6D 100%)"
          color="#FFF4E0"
          display="flex"
          flexDirection="column"
          justifyContent="space-between"
          boxShadow="md"
        >
          <Box>
            <Heading size="md" color="#FFF4E0" fontWeight="800" lineHeight="1.2" mb={2}>
              Dream Big.{'\n'}Apply Smart.
            </Heading>
            <Text fontSize="xs" color="#FFE8C8">
              Let Karyanande AI tailor your resume and accelerate your career growth.
            </Text>
          </Box>
          <Button
            mt={4}
            size="sm"
            bg="#FFD60A"
            color="#2B0A3D"
            fontWeight="700"
            _hover={{ opacity: 0.92 }}
            rightIcon={<FiArrowRight />}
            alignSelf="flex-start"
            borderRadius="lg"
            onClick={() => onNavigateTab && onNavigateTab('agent')}
          >
            Explore Features
          </Button>
        </Box>
      </Grid>
    </Box>
  )
}
