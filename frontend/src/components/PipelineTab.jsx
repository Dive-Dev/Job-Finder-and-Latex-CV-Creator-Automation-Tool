import React, { useState } from 'react'
import {
  Box,
  Flex,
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
  Grid,
  SimpleGrid,
  useDisclosure,
  Tooltip,
  useColorModeValue,
} from '@chakra-ui/react'
import {
  FiGrid,
  FiList,
  FiTrash2,
  FiCheckCircle,
  FiExternalLink,
  FiMail,
  FiFileText,
  FiSearch,
  FiEye,
  FiAward,
  FiCopy,
  FiTrendingUp,
  FiRefreshCw,
  FiMapPin,
} from 'react-icons/fi'
import { api } from '../api'
import JobDetailDrawer from './JobDetailDrawer'
import { matchComplexJobQuery } from '../utils/queryParser'
import { detectCountry, getCountryFlag, getUniqueCountries, filterAndSortJobs, MATCH_PERCENT_OPTIONS } from '../utils/locationHelper'

function getJobSourceInfo(job) {
  const src = (job?.source || '').toLowerCase()
  const ats = (job?.ats_provider || '').toLowerCase()
  const url = (job?.job_url || job?.career_page_url || '').toLowerCase()
  if (src.includes('linkedin') || url.includes('linkedin.com')) {
    return { label: 'LinkedIn', bg: 'blue.50', color: 'blue.700' }
  }
  if (ats.includes('greenhouse') || src.includes('greenhouse') || url.includes('greenhouse.io')) {
    return { label: 'Career Site (Greenhouse)', bg: 'green.50', color: 'green.700' }
  }
  if (ats.includes('lever') || src.includes('lever') || url.includes('lever.co')) {
    return { label: 'Career Site (Lever)', bg: 'green.50', color: 'green.700' }
  }
  if (ats.includes('workday') || src.includes('workday') || url.includes('myworkdayjobs')) {
    return { label: 'Career Site (Workday)', bg: 'purple.50', color: 'purple.700' }
  }
  if (src.includes('naukri') || ats.includes('naukri') || url.includes('naukri.com')) {
    return { label: 'Naukri', bg: 'teal.50', color: 'teal.700' }
  }
  return { label: job?.source || 'Company Career Site', bg: 'gray.100', color: 'gray.700' }
}

export default function PipelineTab({
  jobs = [],
  refreshJobs,
  onSelectJobForCv,
  onSelectJobForCoverLetter,
  onSelectJobForPrep,
  onFindHrForCompany,
}) {
  const toast = useToast()
  const [viewMode, setViewMode] = useState('sheets') // 'sheets' | 'kanban'
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [growthFilter, setGrowthFilter] = useState('All')
  const [countryFilter, setCountryFilter] = useState('All')
  const [matchFilter, setMatchFilter] = useState('all')
  const [sortBy, setSortBy] = useState('date_desc')
  const [deduplicating, setDeduplicating] = useState(false)
  const [selectedIds, setSelectedIds] = useState(new Set())

  // Job Detail Drawer State
  const [activeJobForDrawer, setActiveJobForDrawer] = useState(null)
  const {
    isOpen: isDrawerOpen,
    onOpen: onOpenDrawer,
    onClose: onCloseDrawer,
  } = useDisclosure()

  // Safely parse jobs array
  const safeJobs = Array.isArray(jobs) ? jobs : []

  // Metrics computation
  const metrics = {
    total: safeJobs.length,
    wishlist: safeJobs.filter((j) => (j.status || 'Wishlist') === 'Wishlist').length,
    applied: safeJobs.filter((j) => j.status === 'Applied').length,
    interviewing: safeJobs.filter((j) => j.status === 'Interviewing').length,
    offer: safeJobs.filter((j) => j.status === 'Offer').length,
    rejected: safeJobs.filter((j) => j.status === 'Rejected').length,
  }

  const handleDeduplicatePipeline = async () => {
    setDeduplicating(true)
    try {
      const res = await api.deduplicateJobs()
      if (res.success) {
        toast({
          title: 'Deduplication Complete!',
          description: `Cleaned up ${res.removed_duplicates_count} duplicate listings across ${res.merged_clusters_count} company roles.`,
          status: 'success',
          duration: 3500,
        })
        if (refreshJobs) refreshJobs()
      }
    } catch (err) {
      toast({ title: 'Deduplication Error', description: err.message, status: 'error' })
    } finally {
      setDeduplicating(false)
    }
  }

  const uniqueCountries = React.useMemo(() => getUniqueCountries(safeJobs), [safeJobs])

  const filteredJobs = safeJobs.filter((j) => {
    const status = j.status || 'Wishlist'
    const matchesStatus = statusFilter === 'All' || status === statusFilter
    const matchesGrowth = growthFilter === 'All' || (j.growth_level || '').toLowerCase().includes(growthFilter.toLowerCase())
    const jobCountry = detectCountry(j.location)
    const matchesCountry = countryFilter === 'All' || jobCountry.toLowerCase() === countryFilter.toLowerCase()
    const matchesMatch = matchFilter === 'all' || (parseFloat(j.match_score) || 0) >= parseFloat(matchFilter)
    const matchesQuery = matchComplexJobQuery(j, searchQuery)
    return matchesStatus && matchesGrowth && matchesCountry && matchesMatch && matchesQuery
  })

  // Apply sorting (by location, country, score, company, date)
  const sortedJobs = React.useMemo(() => {
    return filterAndSortJobs(filteredJobs, { countryFilter: 'All', sortBy })
  }, [filteredJobs, sortBy])

  // Table pagination state — eliminates DOM lag with 1000+ jobs
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(50) // 25, 50, 100, 250, 'All'

  React.useEffect(() => {
    setCurrentPage(1)
  }, [searchQuery, statusFilter, growthFilter, countryFilter, matchFilter, sortBy])

  const totalFiltered = sortedJobs.length
  const numericPageSize = pageSize === 'All' ? Math.max(1, totalFiltered) : Number(pageSize)
  const totalPages = Math.max(1, Math.ceil(totalFiltered / (numericPageSize || 1)))
  const validPage = Math.min(Math.max(1, currentPage), totalPages)

  const paginatedJobs = pageSize === 'All'
    ? sortedJobs
    : sortedJobs.slice((validPage - 1) * numericPageSize, validPage * numericPageSize)

  const toggleSelect = (id, e) => {
    if (e) e.stopPropagation()
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleSelectAll = () => {
    const activeIds = paginatedJobs.map((j) => j.id)
    const allSelected = activeIds.length > 0 && activeIds.every((id) => selectedIds.has(id))
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (allSelected) {
        activeIds.forEach((id) => next.delete(id))
      } else {
        activeIds.forEach((id) => next.add(id))
      }
      return next
    })
  }

  const handleStatusChange = async (id, newStatus) => {
    try {
      await api.updateJobStatus(id, newStatus)
      toast({ title: `Status updated to ${newStatus}`, status: 'success', duration: 2000 })
      if (refreshJobs) refreshJobs()
    } catch (err) {
      toast({ title: 'Update failed', description: err.message, status: 'error' })
    }
  }

  const handleDeleteJob = async (id, e) => {
    if (e) e.stopPropagation()
    try {
      await api.deleteJob(id)
      toast({ title: 'Application removed', status: 'info', duration: 2000 })
      if (refreshJobs) refreshJobs()
    } catch (err) {
      toast({ title: 'Delete failed', description: err.message, status: 'error' })
    }
  }

  const handleDeleteBatch = async () => {
    if (selectedIds.size === 0) return
    const ids = Array.from(selectedIds)
    try {
      await api.deleteJobsBatch(ids)
      toast({ title: `Deleted ${ids.length} application(s)`, status: 'success', duration: 2500 })
      setSelectedIds(new Set())
      if (refreshJobs) await refreshJobs()
    } catch (err) {
      toast({ title: 'Batch delete failed', description: err.response?.data?.error || err.message, status: 'error' })
    }
  }

  const handleMarkBatchApplied = async () => {
    if (selectedIds.size === 0) return
    try {
      const res = await api.updateJobsBatchStatus(Array.from(selectedIds), 'Applied')
      toast({ title: `Marked ${res.updated_count || selectedIds.size} as Applied!`, status: 'success', duration: 2500 })
      setSelectedIds(new Set())
      if (refreshJobs) refreshJobs()
    } catch (err) {
      toast({ title: 'Update failed', description: err.message, status: 'error' })
    }
  }

  const openDrawerForJob = (job) => {
    setActiveJobForDrawer(job)
    onOpenDrawer()
  }

  const kanbanColumns = ['Wishlist', 'Applied', 'Interviewing', 'Offer', 'Rejected']

  // Color mode dynamic values
  const metricCardBg = useColorModeValue('#FFFFFF', '#101426')
  const metricTextDark = useColorModeValue('#0E121E', '#111827')
  const kanbanColBg = useColorModeValue('#F4F6FC', '#101426')
  const kanbanCardBg = useColorModeValue('#FFFFFF', '#090c18')
  const kanbanTextMain = useColorModeValue('#0E121E', '#111827')
  const kanbanTextSub = useColorModeValue('#4A5568', 'gray.400')

  return (
    <Box>
      {/* 1. Clean Pipeline Metrics */}
      <SimpleGrid columns={{ base: 2, sm: 3, md: 6 }} spacing={3} mb={5}>
        <Box p={3.5} className="arcade-card">
          <Text fontSize="xs" fontWeight="600" color="#4B5563">Total Jobs</Text>
          <Text fontSize="xl" fontWeight="700" color="gray.900" mt={1}>{metrics.total}</Text>
        </Box>
        <Box p={3.5} className="arcade-card">
          <Text fontSize="xs" fontWeight="600" color="amber.600">Wishlist</Text>
          <Text fontSize="xl" fontWeight="700" color="gray.900" mt={1}>{metrics.wishlist}</Text>
        </Box>
        <Box p={3.5} className="arcade-card">
          <Text fontSize="xs" fontWeight="600" color="blue.600">Applied</Text>
          <Text fontSize="xl" fontWeight="700" color="blue.600" mt={1}>{metrics.applied}</Text>
        </Box>
        <Box p={3.5} className="arcade-card">
          <Text fontSize="xs" fontWeight="600" color="orange.600">Interviewing</Text>
          <Text fontSize="xl" fontWeight="700" color="orange.600" mt={1}>{metrics.interviewing}</Text>
        </Box>
        <Box p={3.5} className="arcade-card">
          <Text fontSize="xs" fontWeight="600" color="green.600">Offers</Text>
          <Text fontSize="xl" fontWeight="700" color="green.600" mt={1}>{metrics.offer}</Text>
        </Box>
        <Box p={3.5} className="arcade-card">
          <Text fontSize="xs" fontWeight="600" color="#4B5563">Rejected</Text>
          <Text fontSize="xl" fontWeight="700" color="#4B5563" mt={1}>{metrics.rejected}</Text>
        </Box>
      </SimpleGrid>

      {/* 2. Top Filter & Search Controls */}
      <Card bg="white" borderColor="gray.200" borderWidth="1px" borderRadius="xl" boxShadow="xs" mb={5}>
        <CardBody p={4}>
          <Flex justify="space-between" align="center" wrap="wrap" gap={3}>
            {/* Search Input & Filters */}
            <Flex flex={1} minW={{ base: 'full', lg: '600px' }} gap={2.5} wrap="wrap" align="center">
              <Box position="relative" flex={1} minW="220px">
                <Input
                  size="sm"
                  placeholder="Search role, company:Amazon, skill:Python, min_score:80..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </Box>

              <Select
                size="sm"
                maxW={{ base: 'full', sm: '150px' }}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="All">All Statuses ({safeJobs.length})</option>
                <option value="Wishlist">Wishlist ({metrics.wishlist})</option>
                <option value="Applied">Applied ({metrics.applied})</option>
                <option value="Interviewing">Interviewing ({metrics.interviewing})</option>
                <option value="Offer">Offers ({metrics.offer})</option>
                <option value="Rejected">Rejected ({metrics.rejected})</option>
              </Select>

              <Select
                size="sm"
                maxW={{ base: 'full', sm: '160px' }}
                value={growthFilter}
                onChange={(e) => setGrowthFilter(e.target.value)}
              >
                <option value="All">Growth: All</option>
                <option value="Target Fit">Target Fit</option>
                <option value="Stretch">Stretch / Growth</option>
                <option value="Leadership">Leadership</option>
                <option value="Foundation">Foundation</option>
              </Select>

              {/* Country Filter Dropdown */}
              <Select
                size="sm"
                maxW={{ base: 'full', sm: '175px' }}
                value={countryFilter}
                onChange={(e) => setCountryFilter(e.target.value)}
                borderColor="rgba(37, 99, 235, 0.08)"
                _hover={{ borderColor: '#2563EB' }}
                title="Filter by Country"
              >
                <option value="All">🌐 All Countries ({safeJobs.length})</option>
                {uniqueCountries.map((c) => (
                  <option key={c.country} value={c.country}>
                    {c.label}
                  </option>
                ))}
              </Select>

              {/* Match % Filter Dropdown */}
              <Select
                size="sm"
                maxW={{ base: 'full', sm: '150px' }}
                value={matchFilter}
                onChange={(e) => setMatchFilter(e.target.value)}
                borderColor="rgba(16, 185, 129, 0.45)"
                _hover={{ borderColor: '#10B981' }}
                title="Filter by Minimum Match %"
              >
                {MATCH_PERCENT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    🎯 {opt.label}
                  </option>
                ))}
              </Select>

              {/* Sort By Dropdown */}
              <Select
                size="sm"
                maxW={{ base: 'full', sm: '190px' }}
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                borderColor="rgba(37, 99, 235, 0.08)"
                _hover={{ borderColor: '#2563EB' }}
                fontWeight="600"
                title="Sort Opportunities"
              >
                <option value="location_asc">📍 Sort: Location (A → Z)</option>
                <option value="location_desc">📍 Sort: Location (Z → A)</option>
                <option value="country_asc">🌐 Sort: Country (A → Z)</option>
                <option value="match_desc">Sort: Match % (High → Low)</option>
                <option value="growth_desc">📈 Sort: Growth (High → Low)</option>
                <option value="company_asc">🏢 Sort: Company (A → Z)</option>
                <option value="title_asc">💼 Sort: Role Title (A → Z)</option>
                <option value="date_desc">🕒 Sort: Newest Added</option>
              </Select>

              <Button
                size="sm"
                variant="outline"
                borderColor="gray.300"
                color="gray.700"
                bg="white"
                _hover={{ bg: 'gray.50', borderColor: 'gray.400' }}
                leftIcon={<FiRefreshCw />}
                flexShrink={0}
                onClick={() => {
                  if (refreshJobs) refreshJobs()
                  toast({ title: 'Pipeline Refreshed', status: 'info', duration: 1500 })
                }}
                fontSize="xs"
                title="Reload latest jobs from database"
              >
                Refresh
              </Button>

              <Button
                size="sm"
                variant="outline"
                borderColor="gray.300"
                color="gray.700"
                bg="white"
                _hover={{ bg: 'gray.50', borderColor: 'gray.400' }}
                leftIcon={<FiCopy />}
                flexShrink={0}
                onClick={handleDeduplicatePipeline}
                isLoading={deduplicating}
                fontSize="xs"
                title="Detect and merge duplicate job postings in pipeline"
              >
                Clean Duplicates
              </Button>
            </Flex>

            {/* View Switcher: Sheets Grid vs Kanban */}
            <HStack spacing={2} w={{ base: 'full', md: 'auto' }} justify={{ base: 'space-between', md: 'flex-end' }}>
              <Button
                size="sm"
                variant={viewMode === 'sheets' ? 'solid' : 'outline'}
                leftIcon={<FiList />}
                onClick={() => setViewMode('sheets')}
              >
                Sheets Table
              </Button>
              <Button
                size="sm"
                variant={viewMode === 'kanban' ? 'solid' : 'outline'}
                leftIcon={<FiGrid />}
                onClick={() => setViewMode('kanban')}
              >
                Kanban Board
              </Button>
            </HStack>
          </Flex>

          {/* Sticky Batch Actions Bar */}
          {selectedIds.size > 0 && (
            <Flex
              mt={3}
              p={2.5}
              bg="rgba(37, 99, 235, 0.08)"
              border="1px solid rgba(37, 99, 235, 0.08)"
              borderRadius="lg"
              justify="space-between"
              align="center"
              wrap="wrap"
              gap={2}
            >
              <HStack spacing={2}>
                <Badge bg="rgba(37, 99, 235, 0.08)" color="#2563EB" border="1px solid rgba(37, 99, 235, 0.08)" fontSize="xs" px={2} py={0.5}>
                  {selectedIds.size} Selected
                </Badge>
                <Text fontSize="xs" color="#111827">Quick batch actions:</Text>
              </HStack>
              <HStack spacing={2}>
                <Button size="xs" colorScheme="red" leftIcon={<FiTrash2 />} onClick={handleDeleteBatch}>
                  Delete Selected
                </Button>
                <Button size="xs" variant="solid" leftIcon={<FiCheckCircle />} onClick={handleMarkBatchApplied}>
                  Mark Applied
                </Button>
                <Button size="xs" variant="ghost" onClick={() => setSelectedIds(new Set())}>
                  Deselect
                </Button>
              </HStack>
            </Flex>
          )}
        </CardBody>
      </Card>

      {/* 3. Sheets Table View */}
      {viewMode === 'sheets' && (
        <Card bg="white" borderColor="gray.200" borderWidth="1px" borderRadius="xl" boxShadow="xs">
          <CardBody p={0}>
            <Box overflowX="auto" overflowY="auto" maxH="72vh" className="custom-scroll">
              <Table variant="simple" size="sm">
                <Thead bg="gray.50">
                  <Tr>
                    <Th width="40px" textAlign="center">
                      <Checkbox
                        size="sm"
                        colorScheme="blue"
                        isChecked={paginatedJobs.length > 0 && paginatedJobs.every((j) => selectedIds.has(j.id))}
                        isIndeterminate={paginatedJobs.some((j) => selectedIds.has(j.id)) && !paginatedJobs.every((j) => selectedIds.has(j.id))}
                        onChange={toggleSelectAll}
                      />
                    </Th>
                    <Th
                      color="gray.600"
                      width="115px"
                      fontSize="xs"
                      cursor="pointer"
                      userSelect="none"
                      _hover={{ color: 'gray.900' }}
                      onClick={() => setSortBy(s => s === 'match_desc' ? 'date_desc' : 'match_desc')}
                      title="Sort by Match %"
                    >
                      Match {sortBy === 'match_desc' ? '▼' : '↕'}
                    </Th>
                    <Th
                      color="gray.600"
                      fontSize="xs"
                      cursor="pointer"
                      userSelect="none"
                      _hover={{ color: 'gray.900' }}
                      onClick={() => setSortBy(s => s === 'title_asc' ? 'date_desc' : 'title_asc')}
                      title="Sort by Title (A-Z)"
                    >
                      Role {sortBy === 'title_asc' ? '▲' : '↕'}
                    </Th>
                    <Th
                      color="gray.600"
                      fontSize="xs"
                      cursor="pointer"
                      userSelect="none"
                      _hover={{ color: 'gray.900' }}
                      onClick={() => setSortBy(s => s === 'company_asc' ? 'date_desc' : 'company_asc')}
                      title="Sort by Company (A-Z)"
                    >
                      Company {sortBy === 'company_asc' ? '▲' : '↕'}
                    </Th>
                    <Th
                      color="gray.600"
                      fontSize="xs"
                      display={{ base: 'none', md: 'table-cell' }}
                      cursor="pointer"
                      userSelect="none"
                      _hover={{ color: 'gray.900' }}
                      onClick={() => setSortBy(s => s === 'location_asc' ? 'location_desc' : 'location_asc')}
                      title="Click to sort by Location (A-Z / Z-A)"
                    >
                      <HStack spacing={1}>
                        <Text>Location</Text>
                        <Badge bg="gray.200" color="gray.700" fontSize="xs" px={1.5}>
                          {sortBy === 'location_asc' ? '▲' : sortBy === 'location_desc' ? '▼' : sortBy === 'country_asc' ? 'Country' : '↕'}
                        </Badge>
                      </HStack>
                    </Th>
                    <Th color="gray.600" width="145px" fontSize="xs">Status</Th>
                    <Th color="gray.600" textAlign="right" fontSize="xs">Actions</Th>
                  </Tr>
                </Thead>
                <Tbody>
                  {paginatedJobs.length > 0 ? (
                    paginatedJobs.map((j) => {
                      const score = j.match_score || 75
                      const isSel = selectedIds.has(j.id)
                      const status = j.status || 'Wishlist'
                      const countryName = detectCountry(j.location)
                      const countryFlag = getCountryFlag(countryName)

                      return (
                        <Tr
                          key={j.id}
                          bg={isSel ? 'rgba(37, 99, 235, 0.08)' : undefined}
                          _hover={{ bg: 'rgba(37, 99, 235, 0.08)', cursor: 'pointer' }}
                          onClick={() => openDrawerForJob(j)}
                        >
                          {/* Checkbox */}
                          <Td textAlign="center" onClick={(e) => e.stopPropagation()}>
                            <Checkbox
                              size="sm"
                              colorScheme="blue"
                              isChecked={isSel}
                              onChange={(e) => toggleSelect(j.id, e)}
                            />
                          </Td>

                          {/* Match % & Growth Badge */}
                          <Td>
                            <VStack align="start" spacing={1} minW="110px">
                              <Badge
                                bg={score >= 80 ? 'rgba(16, 185, 129, 0.25)' : score >= 70 ? 'rgba(37, 99, 235, 0.08)' : 'rgba(229, 231, 235, 0.6)'}
                                color={score >= 80 ? '#10b981' : score >= 70 ? '#2563EB' : '#374151'}
                                border="1.5px solid"
                                borderColor={score >= 80 ? '#10b981' : score >= 70 ? '#2563EB' : '#374151'}
                                fontSize="xs"
                                fontFamily="pixel"
                              >
                                {score}% Match
                              </Badge>
                              {/* Match Progress Bar */}
                              <Box w="full" bg="gray.50" border="1px solid rgba(37, 99, 235, 0.08)" h="6px" overflow="hidden">
                                <Box
                                  h="full"
                                  w={`${score}%`}
                                  bg={score >= 80 ? '#10b981' : score >= 70 ? '#2563EB' : '#2563EB'}
                                  boxShadow={`0 0 6px ${score >= 80 ? '#10b981' : '#2563EB'}`}
                                />
                              </Box>
                              {j.growth_level && (
                                <Badge
                                  bg={j.growth_level.includes('Stretch') ? 'rgba(37, 99, 235, 0.08)' : 'rgba(37, 99, 235, 0.08)'}
                                  color={j.growth_level.includes('Stretch') ? '#2563EB' : '#2563EB'}
                                  border="1px solid"
                                  borderColor={j.growth_level.includes('Stretch') ? '#2563EB' : '#2563EB'}
                                  fontSize="xs"
                                  px={1}
                                >
                                  {j.growth_level}
                                </Badge>
                              )}
                            </VStack>
                          </Td>

                          {/* Title, Type, ID & Resume */}
                          <Td py={3}>
                            <VStack align="start" spacing={0.5}>
                              <Text fontWeight="600" color="gray.900" fontSize="xs">
                                {j.title}
                              </Text>
                              <Text fontSize="xs" color="#4B5563">
                                {j.role_type || 'Full-time'}
                              </Text>
                              <HStack spacing={1.5} wrap="wrap" pt={0.5}>
                                <Badge fontSize="2xs" fontFamily="mono" bg="gray.100" color="gray.700" px={1.5} py={0.5} borderRadius="sm">
                                  ID: {j.id}
                                </Badge>
                                {(j.pdf_filename || j.resume_pdf) && (
                                  <Badge fontSize="2xs" fontFamily="mono" bg="purple.50" color="purple.700" px={1.5} py={0.5} borderRadius="sm" maxW="210px" isTruncated title={j.pdf_filename || j.resume_pdf}>
                                    {j.pdf_filename || j.resume_pdf}
                                  </Badge>
                                )}
                              </HStack>
                            </VStack>
                          </Td>

                          {/* Company */}
                          <Td py={3}>
                            <VStack align="start" spacing={1}>
                              <Text color="blue.700" fontWeight="600" fontSize="xs">
                                {j.company}
                              </Text>
                              <Badge fontSize="2xs" px={1.5} py={0.5} bg={getJobSourceInfo(j).bg} color={getJobSourceInfo(j).color} borderRadius="sm">
                                {getJobSourceInfo(j).label}
                              </Badge>
                            </VStack>
                          </Td>

                          {/* Location & Country */}
                          <Td py={3} display={{ base: 'none', md: 'table-cell' }}>
                            <VStack align="start" spacing={1}>
                              <HStack spacing={1}>
                                <Text fontSize="xs">{countryFlag}</Text>
                                <Text color="gray.700" fontSize="xs" isTruncated maxW="150px" title={j.location || 'Remote'}>
                                  {j.location || 'Remote'}
                                </Text>
                              </HStack>
                              <Badge
                                bg="gray.100"
                                color="gray.700"
                                border="1px solid"
                                borderColor="gray.200"
                                fontSize="xs"
                                px={1.5}
                              >
                                {countryName}
                              </Badge>
                            </VStack>
                          </Td>

                          {/* Status Select */}
                          <Td py={3} onClick={(e) => e.stopPropagation()}>
                            <Select
                              size="xs"
                              value={status}
                              onChange={(e) => handleStatusChange(j.id, e.target.value)}
                              borderRadius="md"
                              bg="white"
                              borderColor="gray.300"
                              fontWeight="600"
                              color={
                                status === 'Applied' ? 'blue.600' :
                                status === 'Interviewing' ? 'orange.600' :
                                status === 'Offer' ? 'green.600' : 'gray.800'
                              }
                            >
                              <option value="Wishlist">Wishlist</option>
                              <option value="Applied">Applied</option>
                              <option value="Interviewing">Interviewing</option>
                              <option value="Offer">Offer</option>
                              <option value="Rejected">Rejected</option>
                            </Select>
                          </Td>

                          {/* Clean Actions (View Details, Apply, Delete) */}
                          <Td py={3} textAlign="right" onClick={(e) => e.stopPropagation()}>
                            <HStack spacing={1.5} justify="flex-end">
                              <Button
                                size="xs"
                                variant="outline"
                                leftIcon={<FiEye />}
                                onClick={() => openDrawerForJob(j)}
                                title="View Full Description & Tailor Actions"
                              >
                                Details
                              </Button>

                              {j.job_url && (
                                <Button
                                  as="a"
                                  href={j.job_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  size="xs"
                                  variant="gradient"
                                  title="Open Official Job Application Link (status updates only after explicit confirmation)"
                                >
                                  Open ↗
                                </Button>
                              )}

                              <Button
                                size="xs"
                                variant="ghost"
                                colorScheme="red"
                                onClick={(e) => handleDeleteJob(j.id, e)}
                                title="Remove Opportunity"
                              >
                                ✕
                              </Button>
                            </HStack>
                          </Td>
                        </Tr>
                      )
                    })
                  ) : (
                    <Tr>
                      <Td colSpan={7} textAlign="center" py={12} color="#4B5563">
                        <Text fontSize="sm" color="#111827" fontWeight="600">
                          {safeJobs.length === 0 ? 'No jobs saved yet' : 'No jobs match your filters'}
                        </Text>
                        <Text fontSize="xs" color="#4B5563" mt={1}>
                          {safeJobs.length === 0
                            ? 'Open Autonomous Agent or Job Discovery from the left menu to find jobs.'
                            : 'Try changing the status, country, or search keywords.'}
                        </Text>
                      </Td>
                    </Tr>
                  )}
                </Tbody>
              </Table>
            </Box>

            {/* Clean Pagination Footer */}
            <Flex
              justify="space-between"
              align="center"
              px={4}
              py={2.5}
              bg="var(--surface-sub)"
              borderTop="1px solid"
              borderColor="var(--arcade-border-color)"
              flexWrap="wrap"
              gap={2}
            >
              <HStack spacing={2}>
                <Text fontSize="xs" color="#4B5563" fontWeight="500">
                  Showing {totalFiltered === 0 ? 0 : (validPage - 1) * numericPageSize + 1}–{Math.min(validPage * numericPageSize, totalFiltered)} of {totalFiltered} jobs
                </Text>
                {selectedIds.size > 0 && (
                  <Badge colorScheme="blue" fontSize="xs" px={2}>
                    {selectedIds.size} selected
                  </Badge>
                )}
              </HStack>

              <HStack spacing={3}>
                <HStack spacing={1.5}>
                  <Text fontSize="xs" color="#4B5563">Per page:</Text>
                  <Select
                    size="xs"
                    w="78px"
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(e.target.value === 'All' ? 'All' : Number(e.target.value))
                      setCurrentPage(1)
                    }}
                    bg="white"
                    borderColor="#E5E7EB"
                    fontSize="xs"
                  >
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                    <option value={100}>100</option>
                    <option value={250}>250</option>
                    <option value="All">All</option>
                  </Select>
                </HStack>

                {pageSize !== 'All' && totalPages > 1 && (
                  <HStack spacing={1}>
                    <Button
                      size="xs"
                      variant="outline"
                      isDisabled={validPage <= 1}
                      onClick={() => setCurrentPage(1)}
                      title="First Page"
                      fontSize="xs"
                      px={2}
                      fontFamily="pixel"
                    >
                      «
                    </Button>
                    <Button
                      size="xs"
                      variant="outline"
                      isDisabled={validPage <= 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      title="Previous Page"
                      fontSize="xs"
                      px={2}
                      fontFamily="pixel"
                    >
                      ‹
                    </Button>
                    <Text fontSize="xs" fontFamily="pixel" color="#374151" px={1.5}>
                      {validPage} / {totalPages}
                    </Text>
                    <Button
                      size="xs"
                      variant="outline"
                      isDisabled={validPage >= totalPages}
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      title="Next Page"
                      fontSize="xs"
                      px={2}
                      fontFamily="pixel"
                    >
                      ›
                    </Button>
                    <Button
                      size="xs"
                      variant="outline"
                      isDisabled={validPage >= totalPages}
                      onClick={() => setCurrentPage(totalPages)}
                      title="Last Page"
                      fontSize="xs"
                      px={2}
                      fontFamily="pixel"
                    >
                      »
                    </Button>
                  </HStack>
                )}
              </HStack>
            </Flex>
          </CardBody>
        </Card>
      )}

      {/* 4. Kanban Board View (Spacious, modern card columns) */}
      {viewMode === 'kanban' && (
        <Grid templateColumns={{ base: '1fr', md: 'repeat(2, 1fr)', lg: 'repeat(3, 1fr)', xl: 'repeat(5, 1fr)' }} gap={3.5} alignItems="start">
          {kanbanColumns.map((colName) => {
            const colJobs = sortedJobs.filter((j) => (j.status || 'Wishlist') === colName)
            return (
              <Box
                key={colName}
                bg={kanbanColBg}
                p={3.5}
                borderRadius="sm"
                border="2px solid"
                borderColor={
                  colName === 'Offer' ? 'rgba(16, 185, 129, 0.6)' :
                  colName === 'Interviewing' ? '#2563EB' :
                  colName === 'Applied' ? '#2563EB' : 'rgba(37, 99, 235, 0.08)'
                }
                boxShadow="xs"
                minH="350px"
              >
                <Flex justify="space-between" align="center" mb={3} pb={2} borderBottom="2px solid rgba(37, 99, 235, 0.08)">
                  <Heading size="xs" color={kanbanTextMain} fontSize="xs" letterSpacing="0.04em">
                    {colName === 'Wishlist' ? 'Saved Jobs' :
                     colName === 'Applied' ? 'Applied' :
                     colName === 'Interviewing' ? 'Interviewing' :
                     colName === 'Offer' ? 'Offer' : 'Rejected'}
                  </Heading>
                  <Badge bg="rgba(37, 99, 235, 0.08)" color="#374151" border="1px solid #374151" fontFamily="pixel" fontSize="xs" px={1.5}>
                    {colJobs.length}
                  </Badge>
                </Flex>

                <VStack spacing={3} align="stretch">
                  {colJobs.length === 0 ? (
                    <Box py={8} textAlign="center" color={kanbanTextSub} fontSize="xs" fontFamily="pixel">
                      NO Jobs IN {colName.toUpperCase()}
                    </Box>
                  ) : (
                    colJobs.map((j) => {
                      const score = j.match_score || 75
                      const countryName = detectCountry(j.location)
                      const countryFlag = getCountryFlag(countryName)
                      return (
                        <Card
                          key={j.id}
                          bg={kanbanCardBg}
                          borderColor="rgba(37, 99, 235, 0.08)"
                          borderWidth="2px"
                          borderRadius="sm"
                          boxShadow="xs"
                          cursor="pointer"
                          _hover={{ borderColor: '#374151', boxShadow: '3px 3px 0px #374151', transform: 'translateY(-2px)' }}
                          transition="all 0.12s steps(2, jump-none)"
                          onClick={() => openDrawerForJob(j)}
                        >
                          <CardBody p={3}>
                            <Flex justify="space-between" align="start" mb={1.5} gap={1}>
                              <Text fontWeight="700" color={kanbanTextMain} fontSize="xs" isTruncated w="full" title={j.title}>
                                {j.title}
                              </Text>
                              <Badge
                                bg="rgba(229, 231, 235, 0.6)"
                                color="#374151"
                                border="1px solid #374151"
                                fontSize="xs"
                                fontFamily="pixel"
                                flexShrink={0}
                              >
                                {score}% Match
                              </Badge>
                            </Flex>
                            <Text fontSize="xs" color="#374151" fontWeight="700">{j.company}</Text>
                            <Badge mt={1} fontSize="2xs" px={1.5} py={0.5} bg={getJobSourceInfo(j).bg} color={getJobSourceInfo(j).color} borderRadius="sm">
                              {getJobSourceInfo(j).label}
                            </Badge>
                            <HStack spacing={1} mt={1}>
                              <Text fontSize="xs">{countryFlag}</Text>
                              <Text fontSize="xs" color={kanbanTextSub} isTruncated maxW="180px">
                                {j.location || 'Remote'}
                              </Text>
                            </HStack>

                            {/* Match Meter */}
                            <Box w="full" bg="rgba(37, 99, 235, 0.08)" border="1px solid rgba(37, 99, 235, 0.08)" h="5px" mt={2} overflow="hidden">
                              <Box
                                h="full"
                                w={`${score}%`}
                                bg={score >= 80 ? '#10b981' : score >= 70 ? '#2563EB' : '#2563EB'}
                              />
                            </Box>

                            <Flex justify="space-between" align="center" mt={3} pt={2} borderTop="1px solid rgba(37, 99, 235, 0.08)">
                              <Text fontSize="xs" color={kanbanTextSub}>Inspect</Text>
                              {j.job_url && (
                                <Button
                                  as="a"
                                  href={j.job_url}
                                  target="_blank"
                                  size="xs"
                                  variant="solid"
                                  fontSize="xs"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  Apply ↗
                                </Button>
                              )}
                            </Flex>
                          </CardBody>
                        </Card>
                      )
                    })
                  )}
                </VStack>
              </Box>
            )
          })}
        </Grid>
      )}

      {/* 5. Job Detail Slide-over Drawer */}
      <JobDetailDrawer
        isOpen={isDrawerOpen}
        onClose={onCloseDrawer}
        job={activeJobForDrawer}
        onStatusChange={(id, newStatus) => {
          handleStatusChange(id, newStatus)
          if (activeJobForDrawer && activeJobForDrawer.id === id) {
            setActiveJobForDrawer({ ...activeJobForDrawer, status: newStatus })
          }
        }}
        onSelectCv={onSelectJobForCv}
        onSelectCoverLetter={onSelectJobForCoverLetter}
        onSelectPrep={onSelectJobForPrep}
        onFindHr={onFindHrForCompany}
      />
    </Box>
  )
}
