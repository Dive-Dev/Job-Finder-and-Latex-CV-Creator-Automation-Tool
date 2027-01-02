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

  const cardBg = isDark ? '#111827' : '#FFFFFF'
  const borderCol = isDark ? '#1F2937' : '#E5E7EB'
  const headingCol = isDark ? '#F8FAFC' : '#111827'
  const subCol = isDark ? '#CBD5E1' : '#4B5563'

  const quickTiles = [
    { id: 'agent', label: 'Job Discovery', icon: FiCompass, bg: isDark ? 'rgba(79,70,229,0.16)' : '#F5F3FF', color: isDark ? '#A78BFA' : '#6D28D9' },
    { id: 'browser', label: 'Auto Apply Pilot', icon: FiSend, bg: isDark ? 'rgba(37,99,235,0.16)' : '#EFF6FF', color: '#2563EB' },
    { id: 'latex', label: 'LaTeX CV Studio', icon: FiFileText, bg: isDark ? 'rgba(16,185,129,0.16)' : '#ECFDF5', color: '#059669' },
    { id: 'coverletter', label: 'Cover Letters', icon: FiEdit3, bg: isDark ? 'rgba(245,158,11,0.16)' : '#FFFBEB', color: '#D97706' },
    { id: 'prep', label: 'Interview Prep', icon: FiMessageSquare, bg: isDark ? 'rgba(139,92,246,0.16)' : '#F5F3FF', color: '#7C3AED' },
    { id: 'ai', label: 'JD Analyzer', icon: FiTarget, bg: isDark ? 'rgba(16,185,129,0.16)' : '#ECFDF5', color: '#059669' },
    { id: 'companies', label: 'Company Portals', icon: FiBriefcase, bg: isDark ? 'rgba(37,99,235,0.16)' : '#EFF6FF', color: '#2563EB' },
    { id: 'intel', label: 'Company Research', icon: FiSearch, bg: isDark ? 'rgba(245,158,11,0.16)' : '#FFFBEB', color: '#D97706' },
    { id: 'profile', label: 'Candidate Profile', icon: FiUser, bg: isDark ? 'rgba(79,70,229,0.16)' : '#EEF2FF', color: isDark ? '#818CF8' : '#4F46E5' },
    { id: 'contacts', label: 'HR Contacts', icon: FiUsers, bg: isDark ? 'rgba(16,185,129,0.16)' : '#ECFDF5', color: '#059669' },
    { id: 'settings', label: 'Settings', icon: FiSettings, bg: isDark ? 'rgba(100,116,139,0.2)' : '#F3F4F6', color: isDark ? '#E2E8F0' : '#374151' },
  ]

  const recentJobs = jobs.slice(0, 4)

  return (
    <Box maxW="1480px" mx="auto" py={1}>
      {/* Hero Welcome Banner */}
      <Box
        mb={5}
        borderRadius="2xl"
        overflow="hidden"
        border="1px solid"
        borderColor={isDark ? '#312E81' : '#E0E7FF'}
        bg={
          isDark
            ? 'linear-gradient(120deg, #1E1B4B 0%, #312E81 60%, #1E293B 100%)'
            : 'linear-gradient(120deg, #EEF2FF 0%, #E0E7FF 55%, #C7D2FE 100%)'
        }
        p={{ base: 5, md: 6 }}
      >
        <Flex direction={{ base: 'column', md: 'row' }} align="center" justify="space-between" gap={6}>
          <VStack align="start" spacing={2.5} maxW="620px">
            <Heading size="lg" color={isDark ? '#FFFFFF' : '#111827'} fontWeight="800" letterSpacing="-0.02em">
              {greeting}, {firstName}!
            </Heading>
            <Text fontSize="sm" color={isDark ? '#CBD5E1' : '#374151'}>
              Let&apos;s take the next step in your career journey with JobPulse AI.
            </Text>
            <HStack spacing={3} pt={1} wrap="wrap">
              <Button
                size="sm"
                bg="#4F46E5"
                color="#FFFFFF"
                _hover={{ bg: '#4338CA' }}
                rightIcon={<FiArrowRight />}
                borderRadius="lg"
                px={4}
                onClick={() => onNavigateTab && onNavigateTab('pipeline')}
              >
                View Your Progress
              </Button>
              <Button
                size="sm"
                variant="outline"
                bg={isDark ? 'rgba(15,23,42,0.5)' : '#FFFFFF'}
                color={isDark ? '#F8FAFC' : '#111827'}
                borderColor={isDark ? '#4338CA' : '#C7D2FE'}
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
            borderColor={isDark ? '#4338CA' : '#FFFFFF'}
            flexShrink={0}
          >
            <img
              src="/images/career_studio_hero.jpg"
              alt="JobPulse AI Career Studio"
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          </Box>
        </Flex>
      </Box>

      {/* 4 KPI Stat Cards with Sparklines */}
      <SimpleGrid columns={{ base: 1, sm: 2, lg: 4 }} spacing={4} mb={5}>
        {[
          { label: 'Jobs Found', value: totalJobs, delta: '+Live', color: '#4F46E5', icon: FiBriefcase, pts: '0,26 24,22 48,25 72,14 96,18 120,6' },
          { label: 'Resumes & Auto-Fill', value: autoAppliedCount, delta: '+Ready', color: '#10B981', icon: FiSend, pts: '0,28 24,24 48,20 72,22 96,10 120,5' },
          { label: 'In Pipeline', value: totalJobs - appliedCount, delta: `${avgMatch}% Avg`, color: '#2563EB', icon: FiCheckCircle, pts: '0,25 24,21 48,18 72,16 96,14 120,8' },
          { label: 'Interviews Scheduled', value: interviewingCount, delta: 'Active', color: '#F59E0B', icon: FiTarget, pts: '0,28 24,26 48,24 72,20 96,14 120,7' },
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
                <Text fontSize="xs" fontWeight="700" color="#10B981">
                  {kpi.delta}
                </Text>
              </Flex>
              <Sparkline color={kpi.color} points={kpi.pts} />
            </Box>
          )
        })}
      </SimpleGrid>

      {/* Middle Row: Your Progress + Quick Access */}
      <Grid templateColumns={{ base: '1fr', lg: '1fr 1.25fr' }} spacing={5} gap={5} mb={5}>
        {/* Your Progress */}
        <Box bg={cardBg} border="1px solid" borderColor={borderCol} borderRadius="xl" p={5} boxShadow="xs">
          <Flex justify="space-between" align="center" mb={4}>
            <Text fontSize="sm" fontWeight="700" color={headingCol}>Your Progress</Text>
            <Badge bg={isDark ? '#1E293B' : '#F3F4F6'} color={subCol} borderRadius="md" px={2} py={0.5} fontSize="xs">
              Active Target
            </Badge>
          </Flex>

          <Flex align="center" justify="space-between" wrap="wrap" gap={4}>
            {/* Circular Progress Ring */}
            <Box position="relative" w="112px" h="112px" flexShrink={0}>
              <svg width="112" height="112" viewBox="0 0 112 112" style={{ color: '#4F46E5' }}>
                <circle
                  cx="56"
                  cy="56"
                  r={ringRadius}
                  fill="none"
                  stroke={isDark ? '#1E293B' : '#E5E7EB'}
                  strokeWidth="9"
                />
                <circle
                  cx="56"
                  cy="56"
                  r={ringRadius}
                  fill="none"
                  stroke="#4F46E5"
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
                    bg={step.done ? '#4F46E5' : 'transparent'}
                    border="2px solid"
                    borderColor={step.done ? '#4F46E5' : borderCol}
                    display="flex"
                    alignItems="center"
                    justifyContent="center"
                    color="#FFFFFF"
                    fontSize="10px"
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
              bg={isDark ? '#1E293B' : '#F8FAFC'}
              border="1px solid"
              borderColor={borderCol}
              minW="145px"
            >
              <Text fontSize="2xs" fontWeight="600" color={subCol}>Next Goal</Text>
              <Text fontSize="xs" fontWeight="700" color={headingCol} mt={0.5} mb={2}>
                Apply &amp; Track Interviews
              </Text>
              <Progress value={goalPct} size="xs" colorScheme="purple" borderRadius="full" />
            </Box>
          </Flex>
        </Box>

        {/* Quick Access Grid */}
        <Box bg={cardBg} border="1px solid" borderColor={borderCol} borderRadius="xl" p={5} boxShadow="xs">
          <Flex justify="space-between" align="center" mb={3}>
            <Text fontSize="sm" fontWeight="700" color={headingCol}>Quick Access</Text>
            <Button size="xs" variant="ghost" color="#4F46E5" rightIcon={<FiArrowRight />} onClick={() => onNavigateTab && onNavigateTab('agent')}>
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
              <FiClock color="#4F46E5" />
              <Text fontSize="sm" fontWeight="700" color={headingCol}>Recent Activity</Text>
            </HStack>
            <Button size="xs" variant="ghost" color="#4F46E5" rightIcon={<FiArrowRight />} onClick={() => onNavigateTab && onNavigateTab('pipeline')}>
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
                _hover={{ bg: isDark ? '#1E293B' : '#F9FAFB' }}
                onClick={() => (onOpenJob ? onOpenJob(j) : onNavigateTab && onNavigateTab('pipeline'))}
              >
                <HStack spacing={2.5} minW={0}>
                  <Box w="8px" h="8px" borderRadius="full" bg={j.status === 'Applied' ? '#10B981' : '#4F46E5'} flexShrink={0} />
                  <Text fontSize="xs" fontWeight="500" color={headingCol} isTruncated>
                    {j.status === 'Applied' ? 'Applied to' : 'Tracked'} {j.company} — {j.title}
                  </Text>
                </HStack>
                <Text fontSize="2xs" color={subCol} flexShrink={0} ml={2}>
                  {j.match_score ? `${j.match_score}%` : 'Ready'}
                </Text>
              </Flex>
            )) : (
              <Text fontSize="xs" color={subCol}>Run Job Discovery to start tracking opportunities.</Text>
            )}
          </VStack>
        </Box>

        {/* Upcoming Tasks */}
        <Box bg={cardBg} border="1px solid" borderColor={borderCol} borderRadius="xl" p={5} boxShadow="xs">
          <Flex justify="space-between" align="center" mb={3}>
            <HStack spacing={2}>
              <FiCalendar color="#4F46E5" />
              <Text fontSize="sm" fontWeight="700" color={headingCol}>Upcoming Tasks</Text>
            </HStack>
            <Button size="xs" variant="ghost" color="#4F46E5" rightIcon={<FiArrowRight />} onClick={() => onNavigateTab && onNavigateTab('browser')}>
              Auto Apply
            </Button>
          </Flex>

          <VStack align="stretch" spacing={2.5}>
            {[
              { title: 'Run Job Discovery for Bengaluru (0–2 yrs)', sub: 'Filter by Work Mode & Latest Posted', tab: 'agent' },
              { title: 'Review & Auto-Fill queued jobs', sub: `${preparedCount} prepared in Auto Apply Pilot`, tab: 'browser' },
              { title: 'Practice Interview Prep & STAR stories', sub: 'Tailored to your target JD', tab: 'prep' },
            ].map((task) => (
              <Flex
                key={task.title}
                align="start"
                gap={2.5}
                p={2}
                borderRadius="md"
                cursor="pointer"
                _hover={{ bg: isDark ? '#1E293B' : '#F9FAFB' }}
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
          bg="linear-gradient(135deg, #312E81 0%, #4F46E5 60%, #7C3AED 100%)"
          color="#FFFFFF"
          display="flex"
          flexDirection="column"
          justifyContent="space-between"
          boxShadow="md"
        >
          <Box>
            <Heading size="md" color="#FFFFFF" fontWeight="800" lineHeight="1.2" mb={2}>
              Dream Big.{'\n'}Apply Smart.
            </Heading>
            <Text fontSize="xs" color="#E0E7FF">
              Let JobPulse AI tailor your resume and accelerate your career growth.
            </Text>
          </Box>
          <Button
            mt={4}
            size="sm"
            bg="#FFFFFF"
            color="#312E81"
            _hover={{ bg: '#EEF2FF' }}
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
