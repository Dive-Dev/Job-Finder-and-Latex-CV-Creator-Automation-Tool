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
  Select,
  Slider,
  SliderTrack,
  SliderFilledTrack,
  SliderThumb,
} from '@chakra-ui/react'
import {
  FiSearch,
  FiCompass,
  FiCheckCircle,
  FiTrendingUp,
  FiBriefcase,
  FiMusic,
  FiPlay,
  FiPause,
  FiVolume2,
  FiArrowRight,
} from 'react-icons/fi'
import { api } from '../api'
import { lofiEngine } from '../utils/lofiPlayer'

export default function DashboardTab({ jobs = [], profile = null, onNavigateTab, onOpenJob }) {
  const [analytics, setAnalytics] = useState(null)
  const [lofiPlaying, setLofiPlaying] = useState(lofiEngine.isPlaying)
  const [lofiPreset, setLofiPreset] = useState(lofiEngine.preset)
  const [lofiVol, setLofiVol] = useState(Math.round(lofiEngine.volume * 100))

  useEffect(() => {
    api.getAnalyticsOverview().then((res) => {
      if (res?.success) setAnalytics(res.analytics)
    }).catch(() => {})
  }, [jobs.length])

  const totalJobs = jobs.length
  const wishlistCount = jobs.filter((j) => (j.status || 'Wishlist') === 'Wishlist').length
  const appliedCount = jobs.filter((j) => j.status === 'Applied').length
  const interviewingCount = jobs.filter((j) => j.status === 'Interviewing').length
  const offerCount = jobs.filter((j) => j.status === 'Offer').length

  const avgMatch = totalJobs > 0
    ? Math.round(jobs.reduce((acc, j) => acc + (Number(j.match_score) || 75), 0) / totalJobs)
    : (analytics?.avg_match_score ?? 0)

  const snapshots = analytics?.snapshots_by_state || {}
  const preparedCount = (snapshots.REVIEW_PENDING || 0) + (snapshots.USER_APPROVED || 0) + (snapshots.SUBMISSION_VERIFIED || 0)
  const verifiedSubmitted = snapshots.SUBMISSION_VERIFIED || appliedCount
  const dailyGoal = 20
  const goalPct = Math.min(100, Math.round(((preparedCount + appliedCount) / dailyGoal) * 100))

  const topJobs = [...jobs]
    .sort((a, b) => (Number(b.match_score) || 0) - (Number(a.match_score) || 0))
    .slice(0, 5)

  const toggleLofi = () => {
    if (lofiEngine.isPlaying) {
      lofiEngine.stop()
      setLofiPlaying(false)
    } else {
      lofiEngine.start(lofiPreset)
      setLofiPlaying(true)
    }
  }

  return (
    <Box maxW="1440px" mx="auto" py={1}>
      {/* Hero Banner with Custom Illustration */}
      <Box className="arcade-card" p={{ base: 5, md: 7 }} mb={6}>
        <Grid templateColumns={{ base: '1fr', md: '1.4fr 1fr' }} gap={6} alignItems="center">
          <VStack align="start" spacing={3}>
            <HStack spacing={2}>
              <Badge px={2.5} py={0.5} borderRadius="full">Progress Overview</Badge>
              <Badge px={2.5} py={0.5} borderRadius="full">0–2 yrs Entry &amp; Junior</Badge>
            </HStack>
            <Heading size="lg" color="#111827" lineHeight="1.2">
              Welcome back, {profile?.name || 'Candidate'}
            </Heading>
            <Text fontSize="sm" color="#4B5563" maxW="540px">
              Track your daily job discovery, ATS match quality, tailored resumes, and human-approved browser applications in one workspace.
            </Text>
            <HStack spacing={3} pt={1} wrap="wrap">
              <Button
                className="arcade-btn-orange"
                size="sm"
                leftIcon={<FiSearch />}
                onClick={() => onNavigateTab && onNavigateTab('discovery')}
              >
                Discover Eligible Jobs
              </Button>
              <Button
                className="arcade-btn"
                size="sm"
                leftIcon={<FiCompass />}
                onClick={() => onNavigateTab && onNavigateTab('browser')}
              >
                Open Browser Assistant
              </Button>
            </HStack>
          </VStack>

          <Flex justify="center" align="center">
            <Box
              borderRadius="xl"
              overflow="hidden"
              border="1px solid #E5E7EB"
              maxW="340px"
              w="full"
              bg="var(--surface-sub)"
            >
              <img
                src="/images/career_studio_hero.jpg"
                alt="JobPulse Career Workspace"
                style={{ width: '100%', height: 'auto', display: 'block' }}
                onError={(e) => { e.currentTarget.style.display = 'none' }}
              />
            </Box>
          </Flex>
        </Grid>
      </Box>

      {/* KPI Metrics Row */}
      <SimpleGrid columns={{ base: 2, md: 4 }} spacing={4} mb={6}>
        <Box className="arcade-card" p={5}>
          <HStack justify="space-between" mb={2}>
            <Text fontSize="xs" fontWeight="600" color="#4B5563">Jobs Tracked</Text>
            <FiBriefcase color="#2563EB" />
          </HStack>
          <Text fontSize="2xl" fontWeight="700" color="#111827">{totalJobs}</Text>
          <Text fontSize="xs" color="#4B5563" mt={1}>{wishlistCount} saved in queue</Text>
        </Box>

        <Box className="arcade-card" p={5}>
          <HStack justify="space-between" mb={2}>
            <Text fontSize="xs" fontWeight="600" color="#4B5563">Avg Match Score</Text>
            <FiTrendingUp color="#2563EB" />
          </HStack>
          <Text fontSize="2xl" fontWeight="700" color="#2563EB">{avgMatch}%</Text>
          <Text fontSize="xs" color="#4B5563" mt={1}>Filtered to 0–2 yr stack</Text>
        </Box>

        <Box className="arcade-card" p={5}>
          <HStack justify="space-between" mb={2}>
            <Text fontSize="xs" fontWeight="600" color="#4B5563">Prepared &amp; Approved</Text>
            <FiCheckCircle color="#2563EB" />
          </HStack>
          <Text fontSize="2xl" fontWeight="700" color="#111827">{preparedCount}</Text>
          <Text fontSize="xs" color="#4B5563" mt={1}>{snapshots.USER_APPROVED || 0} ready for browser</Text>
        </Box>

        <Box className="arcade-card" p={5}>
          <HStack justify="space-between" mb={2}>
            <Text fontSize="xs" fontWeight="600" color="#4B5563">Applied &amp; Interviews</Text>
            <FiCompass color="#2563EB" />
          </HStack>
          <Text fontSize="2xl" fontWeight="700" color="#111827">{verifiedSubmitted}</Text>
          <Text fontSize="xs" color="#4B5563" mt={1}>{interviewingCount} interviewing • {offerCount} offers</Text>
        </Box>
      </SimpleGrid>

      {/* Main Grid: Funnel Progress + Lo-Fi Focus Player + Top Matches */}
      <Grid templateColumns={{ base: '1fr', lg: '1.2fr 1fr' }} gap={5}>
        {/* Left: Application Pipeline Progress */}
        <Box className="arcade-card" p={5}>
          <Flex justify="space-between" align="center" mb={4}>
            <Box>
              <Heading size="sm" color="#111827">Application Progress &amp; Daily Goal</Heading>
              <Text fontSize="xs" color="#4B5563">Daily target: {dailyGoal} high-fit applications prepared/applied</Text>
            </Box>
            <Badge px={2.5} py={1}>{goalPct}% of Daily Goal</Badge>
          </Flex>

          <Box mb={5}>
            <Progress value={goalPct} size="sm" borderRadius="full" colorScheme="blue" bg="var(--surface-sub)" />
          </Box>

          <VStack align="stretch" spacing={3}>
            {[
              { label: 'Saved / Wishlist', count: wishlistCount, pct: totalJobs ? (wishlistCount / totalJobs) * 100 : 0 },
              { label: 'Applied', count: appliedCount, pct: totalJobs ? (appliedCount / totalJobs) * 100 : 0 },
              { label: 'Interviewing', count: interviewingCount, pct: totalJobs ? (interviewingCount / totalJobs) * 100 : 0 },
              { label: 'Offers', count: offerCount, pct: totalJobs ? (offerCount / totalJobs) * 100 : 0 },
            ].map((stage) => (
              <Box key={stage.label}>
                <Flex justify="space-between" fontSize="xs" mb={1}>
                  <Text fontWeight="600" color="#111827">{stage.label}</Text>
                  <Text color="#4B5563">{stage.count} jobs</Text>
                </Flex>
                <Progress value={stage.pct} size="xs" borderRadius="full" colorScheme="blue" bg="var(--surface-sub)" />
              </Box>
            ))}
          </VStack>
        </Box>

        {/* Right: Lo-Fi Focus Music + Top Matched Roles */}
        <VStack align="stretch" spacing={5}>
          {/* Lo-Fi Focus Music Card */}
          <Box className="arcade-card" p={5}>
            <Flex justify="space-between" align="center" mb={3}>
              <HStack spacing={2}>
                <FiMusic color="#2563EB" />
                <Heading size="sm" color="#111827">Lo-Fi Focus Radio</Heading>
              </HStack>
              <Badge>{lofiPlaying ? 'Playing' : 'Paused'}</Badge>
            </Flex>
            <Text fontSize="xs" color="#4B5563" mb={3}>
              Built-in ambient lo-fi chords to keep you focused while tailoring resumes and reviewing applications.
            </Text>
            <HStack spacing={3} mb={3} wrap="wrap">
              <Button
                size="sm"
                className="arcade-btn-orange"
                leftIcon={lofiPlaying ? <FiPause /> : <FiPlay />}
                onClick={toggleLofi}
              >
                {lofiPlaying ? 'Pause Lo-Fi' : 'Play Lo-Fi'}
              </Button>
              <Select
                size="sm"
                maxW="190px"
                value={lofiPreset}
                onChange={(e) => {
                  setLofiPreset(e.target.value)
                  lofiEngine.setPreset(e.target.value)
                }}
              >
                <option value="chill_chords">Warm Lo-Fi Chords</option>
                <option value="rain_focus">Rainy Study Focus</option>
              </Select>
            </HStack>
            <HStack spacing={3}>
              <FiVolume2 color="#4B5563" />
              <Slider
                value={lofiVol}
                min={0}
                max={100}
                onChange={(v) => {
                  setLofiVol(v)
                  lofiEngine.setVolume(v / 100)
                }}
              >
                <SliderTrack bg="#E5E7EB">
                  <SliderFilledTrack bg="#2563EB" />
                </SliderTrack>
                <SliderThumb />
              </Slider>
              <Text fontSize="xs" color="#4B5563" minW="34px">{lofiVol}%</Text>
            </HStack>
          </Box>

          {/* Top Matched Roles */}
          <Box className="arcade-card" p={5}>
            <Flex justify="space-between" align="center" mb={3}>
              <Heading size="sm" color="#111827">Top Matched Opportunities</Heading>
              <Button size="xs" variant="ghost" rightIcon={<FiArrowRight />} onClick={() => onNavigateTab && onNavigateTab('pipeline')}>
                View All
              </Button>
            </Flex>
            {topJobs.length === 0 ? (
              <Text fontSize="xs" color="#4B5563">
                No jobs in your pipeline yet. Click &quot;Discover Eligible Jobs&quot; above to find 0–2 year matches.
              </Text>
            ) : (
              <VStack align="stretch" spacing={2}>
                {topJobs.map((j) => (
                  <Flex
                    key={j.id}
                    justify="space-between"
                    align="center"
                    p={2.5}
                    border="1px solid #E5E7EB"
                    borderRadius="lg"
                    cursor="pointer"
                    onClick={() => onOpenJob ? onOpenJob(j) : (onNavigateTab && onNavigateTab('browser'))}
                  >
                    <Box minW="0" pr={2}>
                      <Text fontSize="xs" fontWeight="600" color="#111827" isTruncated>{j.title}</Text>
                      <Text fontSize="xs" color="#4B5563" isTruncated>{j.company} • {j.location || 'Remote'}</Text>
                    </Box>
                    <Badge flexShrink={0}>{j.match_score || 75}%</Badge>
                  </Flex>
                ))}
              </VStack>
            )}
          </Box>
        </VStack>
      </Grid>
    </Box>
  )
}
