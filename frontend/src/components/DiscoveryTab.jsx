import React, { useState } from 'react'
import {
  Box,
  Flex,
  Grid,
  Heading,
  Text,
  Button,
  Input,
  Select,
  Checkbox,
  VStack,
  HStack,
  Badge,
  Table,
  Thead,
  Tbody,
  Tr,
  Th,
  Td,
  Card,
  CardBody,
  useToast,
  Tag,
  FormControl,
  FormLabel,
  Modal,
  ModalOverlay,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalCloseButton,
  useDisclosure,
  Textarea,
  Progress,
} from '@chakra-ui/react'
import {
  FiCompass,
  FiSearch,
  FiExternalLink,
  FiTrash2,
  FiCheckCircle,
  FiMail,
  FiFileText,
  FiZap,
  FiShield,
  FiCpu,
  FiInfo,
  FiCode,
  FiList,
} from 'react-icons/fi'
import { api } from '../api'
import { detectCountry, getCountryFlag, getUniqueCountries, filterAndSortJobs, MATCH_PERCENT_OPTIONS } from '../utils/locationHelper'

export default function DiscoveryTab({ userProfile, refreshJobs, onSelectJobForCv, onSelectJobForCoverLetter, onFindHrForCompany }) {
  const toast = useToast()

  // Free MCP Search state
  const defaultRoles = userProfile?.target_roles?.length
    ? (Array.isArray(userProfile.target_roles) ? userProfile.target_roles.join(', ') : userProfile.target_roles)
    : (userProfile?.title || 'Software Engineer, Python Developer')
  const defaultLoc = userProfile?.location || 'Bengaluru, Karnataka, India'

  const [mcpRole, setMcpRole] = useState(defaultRoles)
  const [locationScope, setLocationScope] = useState('city') // 'city' | 'country'
  const [mcpLocation, setMcpLocation] = useState(defaultLoc)
  const [mcpCompany, setMcpCompany] = useState('')
  const [mcpMax, setMcpMax] = useState('15')
  const [workModeFilter, setWorkModeFilter] = useState('all')
  const [expFilter, setExpFilter] = useState('0-2')
  const [dateFilter, setDateFilter] = useState('any')
  const [includeLinkedIn, setIncludeLinkedIn] = useState(true)
  const [loadingMcp, setLoadingMcp] = useState(false)
  const [searchStage, setSearchStage] = useState('')

  // Direct MCP URL Scraper state
  const [mcpUrl, setMcpUrl] = useState('')
  const [loadingMcpUrl, setLoadingMcpUrl] = useState(false)
  const [mcpUrlResult, setMcpUrlResult] = useState(null)
  const { isOpen: isUrlModalOpen, onOpen: onOpenUrlModal, onClose: onCloseUrlModal } = useDisclosure()

  // Streamed Results
  const [discoveredJobs, setDiscoveredJobs] = useState([])
  const [selectedIds, setSelectedIds] = useState(new Set())
  const [lastMetrics, setLastMetrics] = useState(null)
  const [countryFilter, setCountryFilter] = useState('All')
  const [matchFilter, setMatchFilter] = useState('all')
  const [sortBy, setSortBy] = useState('date_desc')

  const uniqueCountries = React.useMemo(() => getUniqueCountries(discoveredJobs), [discoveredJobs])
  const displayedDiscoveredJobs = React.useMemo(() => {
    const base = filterAndSortJobs(discoveredJobs, { countryFilter, minMatch: matchFilter, sortBy })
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
  }, [discoveredJobs, countryFilter, matchFilter, sortBy, workModeFilter, dateFilter])

  // Synchronize when user switches profile
  React.useEffect(() => {
    if (userProfile?.title) {
      const roles = userProfile.target_roles?.length
        ? (Array.isArray(userProfile.target_roles) ? userProfile.target_roles.join(', ') : userProfile.target_roles)
        : userProfile.title
      setMcpRole(roles)
    }
  }, [userProfile])

  // --- FREE MCP SCRAPER HANDLER ---
  const handleScrapeMcp = async (e) => {
    e.preventDefault()
    setLoadingMcp(true)
    setSearchStage('Querying LinkedIn & verified ATS feeds (Greenhouse, Lever, Naukri)...')
    try {
      const effectiveLocation = locationScope === 'country' ? 'India' : (mcpLocation.trim() || 'Bengaluru, Karnataka, India')
      const res = await api.scrapeMcp({
        role: mcpRole,
        location: effectiveLocation,
        company: mcpCompany.trim() || undefined,
        max_results: parseInt(mcpMax),
        work_mode: workModeFilter,
        experience_range: expFilter,
        date_posted: dateFilter,
        include_linkedin: includeLinkedIn,
        auto_save: true,
      })

      if (res.success && res.jobs) {
        setDiscoveredJobs(res.jobs)
        setLastMetrics({
          total: res.count,
          newCount: res.new_count,
          duplicatesSkipped: res.duplicates_skipped,
          engine: res.engine || 'Free MCP Official ATS Engine',
        })

        toast({
          title: `Job Search Complete: ${res.count} Jobs Found`,
          description: `+${res.new_count} new jobs added. ${res.duplicates_skipped} duplicates skipped.`,
          status: 'success',
          duration: 4000,
          isClosable: true,
        })
        refreshJobs()
      } else {
        toast({
          title: 'Scraper Notice',
          description: res.error || 'No jobs returned from query.',
          status: 'warning',
          duration: 3500,
        })
      }
    } catch (err) {
      toast({
        title: 'MCP Engine Scraper Error',
        description: err.message,
        status: 'error',
        duration: 4500,
      })
    } finally {
      setLoadingMcp(false)
    }
  }

  // --- INSPECT SINGLE URL HANDLER ---
  const handleScrapeUrlMcp = async (e) => {
    e.preventDefault()
    if (!mcpUrl.trim()) return
    setLoadingMcpUrl(true)
    try {
      const res = await api.scrapeUrlMcp({ url: mcpUrl.trim() })
      if (res.success && res.data) {
        setMcpUrlResult(res.data)
        onOpenUrlModal()
        toast({
          title: 'Job Decrypted via Free MCP',
          description: `Extracted: ${res.data.title || 'Job Posting'}`,
          status: 'success',
          duration: 3000,
        })
        refreshJobs()
      } else {
        toast({
          title: 'Scrape Failed',
          description: res.error || 'Could not parse URL',
          status: 'error',
          duration: 3500,
        })
      }
    } catch (err) {
      toast({
        title: 'Error Parsing URL',
        description: err.message,
        status: 'error',
        duration: 4000,
      })
    } finally {
      setLoadingMcpUrl(false)
    }
  }

  const toggleSelect = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleSelectAll = () => {
    if (selectedIds.size === displayedDiscoveredJobs.length && displayedDiscoveredJobs.length > 0) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(displayedDiscoveredJobs.map((j) => j.id || j.canonical_key)))
    }
  }

  const handleBatchDelete = async () => {
    if (selectedIds.size === 0) return
    try {
      await api.deleteJobsBatch(Array.from(selectedIds))
      setDiscoveredJobs((prev) => prev.filter((j) => !selectedIds.has(j.id)))
      setSelectedIds(new Set())
      toast({ title: 'Deleted selected Jobs', status: 'info', duration: 2000 })
      refreshJobs()
    } catch (err) {
      toast({ title: 'Delete failed', description: err.message, status: 'error' })
    }
  }

  return (
    <Box maxW="1500px" mx="auto" py={2}>
      {/* Top Banner: Free MCP Server & Duplicate Protection Status */}
      <Box
        mb={6}
        className="arcade-card"
        p={4}
        bg="white"
        border="1px solid" borderColor="gray.200"
        boxShadow="xs"
      >
        <Flex justify="space-between" align="center" wrap="wrap" gap={3}>
          <HStack spacing={3}>
            <Box
              p={2.5}
              bg="rgba(37, 99, 235, 0.08)"
              border="1px solid" borderColor="var(--arcade-border-color, #E5E7EB)"
              boxShadow="xs"
              color="var(--arcade-text-main, #111827)"
            >
              <FiZap size={22} />
            </Box>
            <Box>
              <HStack spacing={2} wrap="wrap">
                <Text fontSize="md" fontWeight="700" color="gray.900">
                  Live ATS &amp; Job Board Discovery
                </Text>
                <Badge bg="#2563EB" color="#FFFFFF" fontSize="xs" px={2} py={0.5}>
                  Free ATS Feeds
                </Badge>
                <Badge bg="rgba(16, 185, 129, 0.2)" color="#34D399" fontSize="xs" px={2} py={0.5}>
                  Deduplicated
                </Badge>
              </HStack>
              <Text fontSize="xs" color="gray.600" mt={1}>
                Directly extracts official public ATS feeds (Greenhouse, Lever) via Model Context Protocol. Zero bot blocks, zero duplicate pollution in jobs.db.
              </Text>
            </Box>
          </HStack>

          <HStack spacing={2}>
            <Badge
              bg="rgba(229, 231, 235, 0.6)"
              color="#374151"
              border="1px solid #374151"
              px={3}
              py={1.5}
              fontSize="xs"
            >
              <span className="blink">●</span> MCP SERVER ONLINE: jobpulse-mcp-scraper
            </Badge>
          </HStack>
        </Flex>
      </Box>

      {/* Discovery Workspace */}
      <Grid templateColumns={{ base: '1fr' }} gap={6} mb={6}>
        {/* Method 1: Free MCP Live ATS Scraper */}
        <Box
          className="arcade-card"
          p={5}
          bg="white"
          border="1px solid" borderColor="gray.200"
          boxShadow="xs"
        >
          <Flex align="center" justify="space-between" mb={2} wrap="wrap" gap={2}>
            <HStack spacing={2}>
              <Text fontSize="xs" color="#374151" textTransform="uppercase">
                Method 1: Live ATS Job Search
              </Text>
              <Badge bg="#2563EB" color="#FFFFFF" fontSize="xs">
                PRIMARY
              </Badge>
            </HStack>
            <Badge bg="rgba(37, 99, 235, 0.08)" color="#2563EB" border="1px solid #2563EB" fontSize="xs">
              GREENHOUSE • LEVER • VERIFIED ATS
            </Badge>
          </Flex>
          <Text fontSize="xs" color="#4B5563" mb={4}>
            Queries live career streams directly from verified tech companies. No Selenium overhead, no Cloudflare captchas.
          </Text>

          <form onSubmit={handleScrapeMcp}>
            <VStack spacing={3.5} align="stretch">
              <Grid templateColumns={{ base: '1fr', md: '1fr 1fr' }} gap={3}>
                <FormControl isRequired>
                  <FormLabel fontSize="xs" color="#374151" mb={1}>
                    TARGET ROLE / KEYWORDS
                  </FormLabel>
                  <Input
                    size="sm"
                    value={mcpRole}
                    onChange={(e) => setMcpRole(e.target.value)}
                    placeholder="e.g. Software Engineer, Backend, Python"
                    bg="white"
                    border="1px solid" borderColor="gray.200"
                    _focus={{ borderColor: '#2563EB', boxShadow: '2px 2px 0px #374151' }}
                    color="#111827"
                  />
                </FormControl>

                <FormControl>
                  <FormLabel fontSize="xs" color="#374151" mb={1}>
                    TARGET COMPANY (OPTIONAL)
                  </FormLabel>
                  <Input
                    size="sm"
                    value={mcpCompany}
                    onChange={(e) => setMcpCompany(e.target.value)}
                    placeholder="e.g. Amazon, PhonePe, Razorpay, or blank"
                    bg="white"
                    border="1px solid" borderColor="gray.200"
                    _focus={{ borderColor: '#2563EB', boxShadow: '2px 2px 0px #374151' }}
                    color="#111827"
                  />
                </FormControl>
              </Grid>

              <Flex gap={3} direction={{ base: 'column', md: 'row' }} align={{ base: 'stretch', md: 'flex-end' }}>
                <FormControl maxW={{ base: 'full', md: '190px' }}>
                  <FormLabel fontSize="xs" color="#374151" mb={1}>
                    LOCATION SCOPE
                  </FormLabel>
                  <Select
                    size="sm"
                    value={locationScope}
                    onChange={(e) => {
                      const val = e.target.value
                      setLocationScope(val)
                      if (val === 'country') setMcpLocation('India')
                      else if (mcpLocation === 'India' || !mcpLocation.trim()) setMcpLocation('Bengaluru, Karnataka, India')
                    }}
                  >
                    <option value="city">Specific City / Place</option>
                    <option value="country">Country-wide (India)</option>
                  </Select>
                </FormControl>

                <FormControl flex={2}>
                  <FormLabel fontSize="xs" color="#374151" mb={1}>
                    {locationScope === 'country' ? 'COUNTRY' : 'SPECIFIC CITY / PLACE'}
                  </FormLabel>
                  <Input
                    size="sm"
                    value={mcpLocation}
                    onChange={(e) => {
                      setMcpLocation(e.target.value)
                      if (e.target.value.trim().toLowerCase() === 'india') setLocationScope('country')
                      else setLocationScope('city')
                    }}
                    placeholder="e.g. Bengaluru, Karnataka, India"
                    _focus={{ borderColor: '#2563EB', boxShadow: '2px 2px 0px #374151' }}
                  />
                  <HStack spacing={1.5} mt={1.5} wrap="wrap">
                    {['Bengaluru, Karnataka, India', 'Hyderabad, India', 'Pune, India', 'Mumbai, India', 'Delhi NCR, India', 'Chennai, India', 'India', 'Remote, India'].map((loc) => (
                      <Badge
                        key={loc}
                        cursor="pointer"
                        fontSize="xs"
                        px={1.5}
                        py={0.5}
                        bg={mcpLocation === loc ? '#2563EB' : 'rgba(37, 99, 235, 0.08)'}
                        color={mcpLocation === loc ? '#FFFFFF' : '#111827'}
                        border="1px solid rgba(37, 99, 235, 0.08)"
                        onClick={() => {
                          setMcpLocation(loc)
                          setLocationScope(loc === 'India' ? 'country' : 'city')
                        }}
                      >
                        {loc}
                      </Badge>
                    ))}
                  </HStack>
                </FormControl>

                <FormControl maxW={{ base: 'full', md: '160px' }}>
                  <FormLabel fontSize="xs" color="#374151" mb={1}>
                    LINKEDIN + ATS
                  </FormLabel>
                  <Checkbox
                    size="sm"
                    isChecked={includeLinkedIn}
                    onChange={(e) => setIncludeLinkedIn(e.target.checked)}
                    colorScheme="blue"
                  >
                    <Text fontSize="xs">Include LinkedIn</Text>
                  </Checkbox>
                </FormControl>

                <FormControl maxW={{ base: 'full', md: '140px' }}>
                  <FormLabel fontSize="xs" color="#374151" mb={1}>
                    Jobs COUNT
                  </FormLabel>
                  <Select
                    size="sm"
                    value={mcpMax}
                    onChange={(e) => setMcpMax(e.target.value)}
                  >
                    <option value="15">15 Jobs</option>
                    <option value="50">50 Jobs</option>
                    <option value="100">100 Jobs</option>
                    <option value="250">250 Jobs</option>
                    <option value="500">500 Jobs</option>
                    <option value="1000">1000 Jobs (MAX BLAST)</option>
                  </Select>
                </FormControl>

                <Button
                  type="submit"
                  size="sm"
                  className="arcade-btn-orange"
                  minW={{ base: 'full', md: '150px' }}
                  h="36px"
                  isLoading={loadingMcp}
                  leftIcon={<FiZap />}
                >
                  Search Jobs
                </Button>
              </Flex>

              {/* Job Discovery Filters: Work Mode, Experience, Date Posted */}
              <Grid templateColumns={{ base: '1fr', md: 'repeat(3, 1fr)' }} gap={3}>
                <FormControl>
                  <FormLabel fontSize="xs" color="#374151" mb={1}>
                    WORK MODE
                  </FormLabel>
                  <Select size="sm" value={workModeFilter} onChange={(e) => setWorkModeFilter(e.target.value)}>
                    <option value="all">All (Onsite / Hybrid / Remote)</option>
                    <option value="onsite">Onsite</option>
                    <option value="hybrid">Hybrid</option>
                    <option value="remote">Remote</option>
                  </Select>
                </FormControl>
                <FormControl>
                  <FormLabel fontSize="xs" color="#374151" mb={1}>
                    EXPERIENCE LEVEL
                  </FormLabel>
                  <Select size="sm" value={expFilter} onChange={(e) => setExpFilter(e.target.value)}>
                    <option value="0-2">0–2 Years (Entry / Junior)</option>
                    <option value="0-1">0–1 Years (Fresher / Intern)</option>
                    <option value="all">All Experience Levels</option>
                  </Select>
                </FormControl>
                <FormControl>
                  <FormLabel fontSize="xs" color="#374151" mb={1}>
                    DATE POSTED
                  </FormLabel>
                  <Select size="sm" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)}>
                    <option value="any">Latest / Any Time</option>
                    <option value="24h">Past 24 Hours</option>
                    <option value="7d">Past Week</option>
                  </Select>
                </FormControl>
              </Grid>

              {loadingMcp && (
                <Box p={3} bg="rgba(37, 99, 235, 0.06)" border="1px solid #BFDBFE" borderRadius="md">
                  <Flex justify="space-between" align="center" mb={1.5}>
                    <Text fontSize="xs" fontWeight="600" color="#2563EB">
                      {searchStage || 'Finding matching jobs...'}
                    </Text>
                    <Badge bg="#2563EB" color="#FFFFFF" fontSize="2xs">IN PROGRESS</Badge>
                  </Flex>
                  <Progress size="xs" isIndeterminate colorScheme="blue" borderRadius="full" />
                </Box>
              )}

              {/* Priority Target Companies Quick Selector */}
              <Box pt={3} borderTop="2px dashed rgba(37, 99, 235, 0.08)">
                <Text fontSize="xs" color="#374151" mb={2}>
                  🎯 PRIORITY Companies (₹9 LPA+ TARGETS):
                </Text>
                <HStack spacing={1.5} wrap="wrap">
                  {['Amazon', 'Walmart Global Tech', 'Visa', 'American Express', 'Oracle', 'Salesforce', 'Intuit', 'ServiceNow', 'PhonePe', 'Razorpay', 'Flipkart', 'Swiggy', 'Meesho', 'Freshworks', 'JPMorganChase'].map((comp) => {
                    const isSelected = mcpCompany.toLowerCase() === comp.toLowerCase()
                    return (
                      <Badge
                        key={comp}
                        fontSize="xs"
                        px={2}
                        py={1}
                        cursor="pointer"
                        bg={isSelected ? '#2563EB' : 'rgba(37, 99, 235, 0.08)'}
                        color={isSelected ? '#111827' : '#374151'}
                        border={isSelected ? '2px solid #374151' : '1px solid rgba(37, 99, 235, 0.08)'}
                        boxShadow={isSelected ? '2px 2px 0px #374151' : 'none'}
                        _hover={{
                          bg: '#2563EB',
                          color: '#111827',
                          transform: 'translateY(-1px)',
                        }}
                        onClick={() => {
                          setMcpCompany(comp)
                          if (!mcpLocation) setMcpLocation('Bengaluru')
                        }}
                      >
                        {comp}
                      </Badge>
                    )
                  })}
                </HStack>
              </Box>
            </VStack>
          </form>
        </Box>
      </Grid>

      {/* Metrics Banner */}
      {lastMetrics && (
        <Box
          mb={5}
          className="arcade-card"
          p={3.5}
          bg="white"
          border="1px solid" borderColor="gray.200"
          boxShadow="xs"
        >
          <HStack spacing={6} justify="space-around" wrap="wrap">
            <HStack>
              <Text fontSize="xs" color="#4B5563">TOTAL SCOUTED:</Text>
              <Badge bg="#2563EB" color="#FFFFFF" fontSize="xs" px={2} py={0.5}>
                {lastMetrics.total}
              </Badge>
            </HStack>
            <HStack>
              <Text fontSize="xs" color="#4B5563">NEW Jobs ADDED:</Text>
              <Badge bg="#2563EB" color="#FFFFFF" fontSize="xs" px={2} py={0.5}>
                +{lastMetrics.newCount}
              </Badge>
            </HStack>
            <HStack>
              <Text fontSize="xs" color="#4B5563">DUPLICATES SHIELDED:</Text>
              <Badge bg="gray.100" color="#111827" border="1px solid" borderColor="gray.200" fontSize="xs" px={2} py={0.5}>
                🛡️ {lastMetrics.duplicatesSkipped} BLOCKED
              </Badge>
            </HStack>
            <HStack>
              <Text fontSize="xs" color="#4B5563">ENGINE:</Text>
              <Text fontSize="xs" color="#111827">
                {lastMetrics.engine}
              </Text>
            </HStack>
          </HStack>
        </Box>
      )}

      {/* Discovered Opportunities Grid */}
      {discoveredJobs.length > 0 && (
        <Box
          className="arcade-card"
            p={5}
            bg="white"
            border="1px solid" borderColor="gray.200"
            boxShadow="xs"
          >
            <Flex justify="space-between" align="center" mb={4} wrap="wrap" gap={3}>
              <Box>
                <HStack spacing={2}>
                  <Text fontSize="sm" color="#374151" textTransform="uppercase">
                    📊 DISCOVERED Job STREAM ({displayedDiscoveredJobs.length} / {discoveredJobs.length} ITEMS)
                  </Text>
                  <Badge bg="#2563EB" color="#FFFFFF" fontSize="xs">
                    LIVE FEED
                  </Badge>
                </HStack>
                <Text fontSize="xs" color="#4B5563" mt={0.5}>
                  Opportunities synced to jobs.db with zero duplicate re-adds. Filter & sort by Location/Country enabled.
                </Text>
              </Box>

              <HStack spacing={2.5} wrap="wrap">
                {/* Country Filter Select */}
                <Select
                  size="xs"
                  maxW="165px"
                  value={countryFilter}
                  onChange={(e) => setCountryFilter(e.target.value)}
                  bg="white"
                  borderColor="#2563EB"
                  color="#111827"
                  title="Filter by Country"
                >
                  <option value="All">🌐 ALL COUNTRIES</option>
                  {uniqueCountries.map((c) => (
                    <option key={c.country} value={c.country}>
                      {c.flag} {c.country} ({c.count})
                    </option>
                  ))}
                </Select>

                {/* Match % Filter Select */}
                <Select
                  size="xs"
                  maxW="150px"
                  value={matchFilter}
                  onChange={(e) => setMatchFilter(e.target.value)}
                  bg="white"
                  borderColor="#10B981"
                  color="#111827"
                  title="Filter by Minimum Match %"
                >
                  {MATCH_PERCENT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      🎯 {opt.label}
                    </option>
                  ))}
                </Select>

                {/* Sort By Select */}
                <Select
                  size="xs"
                  maxW="175px"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  bg="white"
                  borderColor="#2563EB"
                  color="#111827"
                  title="Sort Opportunities"
                >
                  <option value="location_asc">Location (A → Z)</option>
                  <option value="location_desc">Location (Z → A)</option>
                  <option value="country_asc">Country (A → Z)</option>
                  <option value="match_desc">Match % (High → Low)</option>
                  <option value="company_asc">Company (A → Z)</option>
                  <option value="title_asc">Role (A → Z)</option>
                  <option value="date_desc">Newest</option>
                </Select>

                <Button
                  as="a"
                  href="#/pipeline"
                  size="sm"
                  className="arcade-btn-orange"
                  leftIcon={<FiList />}
                  fontSize="xs"
                >
                  VIEW PIPELINE TRACKER ↗
                </Button>

                {selectedIds.size > 0 && (
                  <HStack spacing={2}>
                    <Badge bg="gray.100" color="#111827" border="1px solid" borderColor="gray.200" px={2} py={1}>
                      {selectedIds.size} SELECTED
                    </Badge>
                    <Button
                      size="xs"
                      bg="#d9534f"
                      color="#111827"
                      border="2px solid #111827"
                      boxShadow="xs"
                      leftIcon={<FiTrash2 />}
                      onClick={handleBatchDelete}
                    >
                      DELETE
                    </Button>
                  </HStack>
                )}
              </HStack>
            </Flex>

            <Box overflowX="auto" border="1px solid" borderColor="gray.200" borderRadius="sm">
              <Table variant="simple" size="sm">
                <Thead bg="gray.50">
                  <Tr>
                    <Th width="45px" textAlign="center" borderColor="rgba(37, 99, 235, 0.08)">
                      <Checkbox
                        size="sm"
                        isChecked={selectedIds.size === displayedDiscoveredJobs.length && displayedDiscoveredJobs.length > 0}
                        onChange={toggleSelectAll}
                      />
                    </Th>
                    <Th color="#374151" width="125px" borderColor="rgba(37, 99, 235, 0.08)">STATUS</Th>
                    <Th
                      color="#374151"
                      width="120px"
                      borderColor="rgba(37, 99, 235, 0.08)"
                      cursor="pointer"
                      userSelect="none"
                      _hover={{ color: '#111827' }}
                      onClick={() => setSortBy(s => s === 'match_desc' ? 'date_desc' : 'match_desc')}
                      title="Sort by Match %"
                    >
                      Match % {sortBy === 'match_desc' ? '▼' : '↕'}
                    </Th>
                    <Th
                      color="#374151"
                      borderColor="rgba(37, 99, 235, 0.08)"
                      cursor="pointer"
                      userSelect="none"
                      _hover={{ color: '#111827' }}
                      onClick={() => setSortBy(s => s === 'title_asc' ? 'date_desc' : 'title_asc')}
                      title="Sort by Role Title"
                    >
                      ROLE TITLE {sortBy === 'title_asc' ? '▲' : '↕'}
                    </Th>
                    <Th
                      color="#374151"
                      borderColor="rgba(37, 99, 235, 0.08)"
                      cursor="pointer"
                      userSelect="none"
                      _hover={{ color: '#111827' }}
                      onClick={() => setSortBy(s => s === 'company_asc' ? 'date_desc' : 'company_asc')}
                      title="Sort by Company"
                    >
                      COMPANY {sortBy === 'company_asc' ? '▲' : '↕'}
                    </Th>
                    <Th color="#374151" borderColor="rgba(37, 99, 235, 0.08)">SKILLS</Th>
                    <Th
                      color="#374151"
                      borderColor="rgba(37, 99, 235, 0.08)"
                      cursor="pointer"
                      userSelect="none"
                      _hover={{ color: '#111827' }}
                      onClick={() => setSortBy(s => s === 'location_asc' ? 'location_desc' : 'location_asc')}
                      title="Click to sort by Location"
                    >
                      <HStack spacing={1}>
                        <Text>REALM</Text>
                        <Badge bg="#2563EB" color="#FFFFFF" fontSize="xs" px={1}>
                          {sortBy === 'location_asc' ? 'LOC ▲' : sortBy === 'location_desc' ? 'LOC ▼' : sortBy === 'country_asc' ? 'CTRY ▲' : '↕'}
                        </Badge>
                      </HStack>
                    </Th>
                    <Th color="#374151" textAlign="right" borderColor="rgba(37, 99, 235, 0.08)">ACTIONS</Th>
                  </Tr>
                </Thead>
                <Tbody>
                  {displayedDiscoveredJobs.map((j, idx) => {
                    const score = j.match_score || 75
                    const isDup = j.is_duplicate
                    const key = j.id || j.canonical_key || idx
                    const countryName = detectCountry(j.location)
                    const countryFlag = getCountryFlag(countryName)

                    return (
                      <Tr key={key} _hover={{ bg: 'rgba(37, 99, 235, 0.08)' }}>
                        <Td textAlign="center" borderColor="rgba(37, 99, 235, 0.08)">
                          <Checkbox
                            size="sm"
                            isChecked={selectedIds.has(j.id || key)}
                            onChange={() => toggleSelect(j.id || key)}
                          />
                        </Td>
                        <Td borderColor="rgba(37, 99, 235, 0.08)">
                          {isDup ? (
                            <Badge bg="gray.100" color="#111827" border="1px solid" borderColor="gray.200" fontSize="xs" px={1.5} py={0.5}>
                              🛡️ DUP BLOCKED
                            </Badge>
                          ) : (
                            <Badge bg="#2563EB" color="#FFFFFF" fontSize="xs" px={1.5} py={0.5}>
                              ✨ NEW Job
                            </Badge>
                          )}
                        </Td>
                        <Td borderColor="rgba(37, 99, 235, 0.08)">
                          <Box w="100px">
                            <Flex justify="space-between" align="center" mb={0.5}>
                              <Text fontSize="xs" color="#374151">
                                {score}% Match
                              </Text>
                            </Flex>

              {/* Job Discovery Filters: Work Mode, Experience, Date Posted */}
              <Grid templateColumns={{ base: '1fr', md: 'repeat(3, 1fr)' }} gap={3}>
                <FormControl>
                  <FormLabel fontSize="xs" color="#374151" mb={1}>
                    WORK MODE
                  </FormLabel>
                  <Select size="sm" value={workModeFilter} onChange={(e) => setWorkModeFilter(e.target.value)}>
                    <option value="all">All (Onsite / Hybrid / Remote)</option>
                    <option value="onsite">Onsite</option>
                    <option value="hybrid">Hybrid</option>
                    <option value="remote">Remote</option>
                  </Select>
                </FormControl>
                <FormControl>
                  <FormLabel fontSize="xs" color="#374151" mb={1}>
                    EXPERIENCE LEVEL
                  </FormLabel>
                  <Select size="sm" value={expFilter} onChange={(e) => setExpFilter(e.target.value)}>
                    <option value="0-2">0–2 Years (Entry / Junior)</option>
                    <option value="0-1">0–1 Years (Fresher / Intern)</option>
                    <option value="all">All Experience Levels</option>
                  </Select>
                </FormControl>
                <FormControl>
                  <FormLabel fontSize="xs" color="#374151" mb={1}>
                    DATE POSTED
                  </FormLabel>
                  <Select size="sm" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)}>
                    <option value="any">Latest / Any Time</option>
                    <option value="24h">Past 24 Hours</option>
                    <option value="7d">Past Week</option>
                  </Select>
                </FormControl>
              </Grid>

              {loadingMcp && (
                <Box p={3} bg="rgba(37, 99, 235, 0.06)" border="1px solid #BFDBFE" borderRadius="md">
                  <Flex justify="space-between" align="center" mb={1.5}>
                    <Text fontSize="xs" fontWeight="600" color="#2563EB">
                      {searchStage || 'Finding matching jobs...'}
                    </Text>
                    <Badge bg="#2563EB" color="#FFFFFF" fontSize="2xs">IN PROGRESS</Badge>
                  </Flex>
                  <Progress size="xs" isIndeterminate colorScheme="blue" borderRadius="full" />
                </Box>
              )}
                            <Box className="arcade-hp-bar" h="8px">
                              <Box className="arcade-hp-fill" w={`${score}%`} />
                            </Box>
                          </Box>
                        </Td>
                        <Td borderColor="rgba(37, 99, 235, 0.08)">
                          <VStack align="start" spacing={0.5}>
                            <Text fontWeight="700" color="#111827">{j.title}</Text>
                            {j.posted_date && (
                              <Text fontSize="2xs" color="#2563EB" fontWeight="600">
                                📅 Posted: {j.posted_date}
                              </Text>
                            )}
                          </VStack>
                        </Td>
                        <Td borderColor="rgba(37, 99, 235, 0.08)">
                          <Text fontSize="xs" color="#374151">{j.company}</Text>
                        </Td>
                        <Td maxW="200px" borderColor="rgba(37, 99, 235, 0.08)">
                          <HStack spacing={1} wrap="wrap">
                            {(Array.isArray(j.skills) ? j.skills : []).slice(0, 3).map((sk) => (
                              <Badge key={sk} fontSize="xs" bg="rgba(37, 99, 235, 0.08)" color="#111827" border="1px solid rgba(37, 99, 235, 0.08)">
                                {sk}
                              </Badge>
                            ))}
                          </HStack>
                        </Td>
                        <Td color="gray.700" fontSize="xs" borderColor="rgba(37, 99, 235, 0.08)">
                          <VStack align="start" spacing={1}>
                            <HStack spacing={1}>
                              <Text fontSize="xs">{countryFlag}</Text>
                              <Text isTruncated maxW="140px" title={j.location || 'Remote'}>
                                {j.location || 'Remote'}
                              </Text>
                            </HStack>
                            <Badge fontSize="xs" bg="rgba(37, 99, 235, 0.08)" color="#2563EB">
                              {countryName}
                            </Badge>
                          </VStack>
                        </Td>
                      <Td textAlign="right" borderColor="rgba(37, 99, 235, 0.08)">
                        <HStack spacing={1.5} justify="flex-end">
                          {j.id && (
                            <>
                              <Button
                                size="xs"
                                className="arcade-btn"
                                leftIcon={<FiFileText />}
                                onClick={() => onSelectJobForCv(j.id)}
                              >
                                CV
                              </Button>
                              <Button
                                size="xs"
                                className="arcade-btn-orange"
                                leftIcon={<FiMail />}
                                onClick={() => onSelectJobForCoverLetter(j)}
                              >
                                LETTER
                              </Button>
                            </>
                          )}
                          {j.job_url && (
                            <Button
                              as="a"
                              href={j.job_url}
                              target="_blank"
                              size="xs"
                              className="arcade-btn-yellow"
                            >
                              PORTAL ↗
                            </Button>
                          )}
                          <Button
                            size="xs"
                            variant="outline"
                            fontSize="xs"
                            borderColor="#2563EB"
                            color="#111827"
                            onClick={() => onFindHrForCompany(j.company)}
                          >
                            HR 👥
                          </Button>
                        </HStack>
                      </Td>
                    </Tr>
                  )
                })}
              </Tbody>
            </Table>
          </Box>
        </Box>
      )}

      {/* Modal: MCP URL Scraping Details */}
      <Modal isOpen={isUrlModalOpen} onClose={onCloseUrlModal} size="xl">
        <ModalOverlay backdropFilter="blur(8px)" bg="blackAlpha.800" />
        <ModalContent
          bg="white"
          border="1px solid" borderColor="gray.200"
          boxShadow="xs"
          color="#111827"
        >
          <ModalHeader borderBottom="2px solid #2563EB" color="#374151">
            <HStack spacing={2}>
              <FiZap color="#2563EB" />
              <Text>DECRYPTED Job DATA (FREE MCP)</Text>
            </HStack>
          </ModalHeader>
          <ModalCloseButton color="#4B5563" />
          <ModalBody pb={6} pt={4}>
            {mcpUrlResult && (
              <VStack spacing={4} align="stretch">
                <Box>
                  <Text fontSize="xs" color="#374151">Job URL</Text>
                  <Text fontSize="xs" color="gray.700" wordBreak="break-all">{mcpUrlResult.url}</Text>
                </Box>
                <Box>
                  <Text fontSize="xs" color="#374151">ROLE TITLE</Text>
                  <Heading size="sm" color="#111827">{mcpUrlResult.title || 'Job Posting'}</Heading>
                </Box>
                <Box>
                  <Text fontSize="xs" color="#374151" mb={1}>REQUIRED SKILLS</Text>
                  <HStack spacing={1.5} wrap="wrap">
                    {mcpUrlResult.skills?.length > 0 ? (
                      mcpUrlResult.skills.map((s) => (
                        <Badge key={s} bg="#2563EB" color="#FFFFFF" fontSize="xs">
                          {s}
                        </Badge>
                      ))
                    ) : (
                      <Text fontSize="xs" color="#4B5563">None detected</Text>
                    )}
                  </HStack>
                </Box>
                <Box>
                  <Text fontSize="xs" color="#374151" mb={1}>PARSED DESCRIPTION</Text>
                  <Textarea
                    size="xs"
                    rows={10}
                    isReadOnly
                    value={mcpUrlResult.description}
                    bg="gray.50"
                    border="1px solid" borderColor="gray.200"
                    color="#111827"
                  />
                </Box>
              </VStack>
            )}
          </ModalBody>
        </ModalContent>
      </Modal>
    </Box>
  )
}
