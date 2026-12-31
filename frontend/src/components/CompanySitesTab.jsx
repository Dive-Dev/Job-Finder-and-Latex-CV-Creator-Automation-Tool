import React, { useState } from 'react'
import {
  Box,
  Flex,
  Grid,
  Heading,
  Text,
  Button,
  Input,
  VStack,
  HStack,
  Badge,
  Table,
  Thead,
  Tbody,
  Tr,
  Th,
  Td,
  useToast,
  FormControl,
  FormLabel,
  Select,
} from '@chakra-ui/react'
import {
  FiBriefcase,
  FiSearch,
  FiExternalLink,
  FiUsers,
  FiFileText,
  FiMail,
} from 'react-icons/fi'
import { api } from '../api'
import { detectCountry, getCountryFlag, getUniqueCountries, filterAndSortJobs, MATCH_PERCENT_OPTIONS } from '../utils/locationHelper'

export default function CompanySitesTab({ refreshJobs, onSelectJobForCv, onSelectJobForCoverLetter, onFindHrForCompany }) {
  const toast = useToast()

  const [companyNames, setCompanyNames] = useState('Amazon, Walmart Global Tech, Visa')
  const [roleKeywords, setRoleKeywords] = useState('')
  const [location, setLocation] = useState('Bengaluru, Karnataka, India')
  const [loading, setLoading] = useState(false)
  const [scrapedJobs, setScrapedJobs] = useState([])
  const [countryFilter, setCountryFilter] = useState('All')
  const [matchFilter, setMatchFilter] = useState('all')
  const [sortBy, setSortBy] = useState('date_desc')

  const uniqueCountries = React.useMemo(() => getUniqueCountries(scrapedJobs), [scrapedJobs])
  const displayedJobs = React.useMemo(() => filterAndSortJobs(scrapedJobs, { countryFilter, minMatch: matchFilter, sortBy }), [scrapedJobs, countryFilter, matchFilter, sortBy])

  const handleScrapeCompanies = async (companiesToScrape) => {
    const targetComp = companiesToScrape || companyNames
    if (!targetComp.trim()) return
    setLoading(true)
    try {
      const res = await api.scrapeCompany({
        company: targetComp,
        role: roleKeywords,
        location: location,
        max_results: 15,
        auto_save: true,
      })
      if (res.success && res.jobs) {
        setScrapedJobs(res.jobs)
        toast({ title: `RECON COMPLETE: Scraped ${res.jobs.length} live openings!`, status: 'success', duration: 3000 })
        refreshJobs()
      } else {
        toast({ title: 'No Openings Found', description: res.error, status: 'warning' })
      }
    } catch (err) {
      toast({ title: 'Scrape Error', description: err.message, status: 'error' })
    } finally {
      setLoading(false)
    }
  }

  const topHubs = [
    { name: 'Amazon', tag: 'Amazon.jobs Portal', location: 'Bengaluru (Bagmane Constellation Business Park)', url: 'https://amazon.jobs/en/locations/bengaluru-india' },
    { name: 'Walmart Global Tech', tag: 'Walmart Careers', location: 'Bengaluru (Outer Ring Rd)', url: 'https://careers.walmart.com/' },
    { name: 'Google India', tag: 'Google Careers', location: 'Bengaluru (RMZ Infinity / Old Madras Rd)', url: 'https://careers.google.com/jobs/results/?location=Bengaluru' },
    { name: 'Flipkart', tag: 'E-Commerce Unicorn', location: 'Bengaluru (Bellandur / Cessna Tech Park)', url: 'https://www.flipkartcareers.com/' },
    { name: 'Swiggy', tag: 'Workday Portal', location: 'Bengaluru (Koramangala / Bellandur)', url: 'https://careers.swiggy.com/' },
    { name: 'PhonePe', tag: 'Direct Careers', location: 'Bengaluru (Bellandur)', url: 'https://www.phonepe.com/careers/' },
    { name: 'Razorpay', tag: 'Greenhouse ATS', location: 'Bengaluru (Koramangala 3rd Block)', url: 'https://razorpay.com/jobs/' },
    { name: 'CRED', tag: 'Direct Careers', location: 'Bengaluru (Indiranagar 100ft Road)', url: 'https://careers.cred.club/' },
    { name: 'Zepto', tag: 'Greenhouse ATS', location: 'Bengaluru (HSR Layout Sector 2)', url: 'https://www.zeptonow.com/careers' },
    { name: 'Nvidia', tag: 'Workday Careers', location: 'Bengaluru (Bagmane Tech Park)', url: 'https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite' },
    { name: 'Microsoft', tag: 'Microsoft Careers', location: 'Bengaluru (Bellandur / Outer Ring Rd)', url: 'https://careers.microsoft.com/' },
  ]

  const quickChips = [
    'Amazon', 'Walmart Global Tech', 'Visa', 'Swiggy', 'Flipkart', 'PhonePe', 'Razorpay', 'CRED', 'Zepto', 'Google'
  ]

  return (
    <Box maxW="1500px" mx="auto" py={2}>
      {/* Search Bar Card */}
      <Box
        className="arcade-card"
        mb={6}
        p={5}
        bg="white"
        border="1px solid" borderColor="gray.200"
        boxShadow="xs"
      >
        <Text fontSize="xs" color="#374151" mb={1}>
          🏢 TARGET Company SCOUT // LIVE VACANCY RECON
        </Text>
        <Text fontSize="xs" color="#4B5563" mb={4}>
          Extracts live openings, official apply links, and portal endpoints for any target company.
        </Text>

        <form onSubmit={(e) => { e.preventDefault(); handleScrapeCompanies() }}>
          <Grid templateColumns={{ base: '1fr', md: '2fr 1.5fr 1.5fr 1fr' }} gap={3} align="end">
            <FormControl isRequired>
              <FormLabel fontSize="xs" color="#374151" mb={1}>COMPANY NAME(S)</FormLabel>
              <Input
                size="sm"
                value={companyNames}
                onChange={(e) => setCompanyNames(e.target.value)}
                placeholder="e.g. Amazon, PhonePe, Razorpay, Swiggy"
                bg="gray.50"
                border="1px solid" borderColor="gray.200"
                color="#111827"
              />
            </FormControl>

            <FormControl>
              <FormLabel fontSize="xs" color="#374151" mb={1}>ROLE KEYWORDS (OPTIONAL)</FormLabel>
              <Input
                size="sm"
                value={roleKeywords}
                onChange={(e) => setRoleKeywords(e.target.value)}
                placeholder="e.g. SDE-1, Backend, Python"
                bg="gray.50"
                border="1px solid" borderColor="gray.200"
                color="#111827"
              />
            </FormControl>

            <FormControl>
              <FormLabel fontSize="xs" color="#374151" mb={1}>REALM / LOCATION</FormLabel>
              <Input
                size="sm"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Bengaluru, Karnataka, India"
                bg="gray.50"
                border="1px solid" borderColor="gray.200"
                color="#111827"
              />
            </FormControl>

            <Button
              type="submit"
              className="arcade-btn-orange"
              size="sm"
              isLoading={loading}
              leftIcon={<FiSearch />}
            >
              SCOUT PORTALS
            </Button>
          </Grid>
        </form>

        {/* Quick Lookup Chips */}
        <Box mt={4} pt={3} borderTop="2px dashed rgba(37, 99, 235, 0.08)">
          <Text fontSize="xs" color="#374151" mb={2}>
            ⚡ QUICK Company PRESETS:
          </Text>
          <HStack spacing={2} wrap="wrap">
            {quickChips.map((c) => (
              <Badge
                key={c}
                fontSize="xs"
                px={2}
                py={1}
                cursor="pointer"
                bg="rgba(37, 99, 235, 0.08)"
                color="#374151"
                border="1px solid #2563EB"
                boxShadow="xs"
                _hover={{
                  bg: '#2563EB',
                  color: '#111827',
                  borderColor: '#374151',
                  transform: 'translateY(-1px)',
                }}
                onClick={() => {
                  setCompanyNames(c)
                  handleScrapeCompanies(c)
                }}
              >
                🏢 {c}
              </Badge>
            ))}
          </HStack>
        </Box>
      </Box>

      {/* Scraped Results Table */}
      {scrapedJobs.length > 0 && (
        <Box
          className="arcade-card"
            mb={6}
            p={5}
            bg="white"
            border="1px solid" borderColor="gray.200"
            boxShadow="xs"
          >
            <Flex justify="space-between" align="center" mb={4} wrap="wrap" gap={3}>
              <Box>
                <Text fontSize="xs" color="#374151">
                  📊 SCOUTED OPENINGS ({displayedJobs.length} / {scrapedJobs.length} LIVE ITEMS)
                </Text>
                <Text fontSize="xs" color="#4B5563" mt={0.5}>
                  Sorted and filtered by Location and Country.
                </Text>
              </Box>

              <HStack spacing={2} wrap="wrap">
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
                  title="Sort Vacancies"
                >
                  <option value="location_asc">📍 LOC (A → Z)</option>
                  <option value="location_desc">📍 LOC (Z → A)</option>
                  <option value="country_asc">🌐 COUNTRY (A → Z)</option>
                  <option value="match_desc">⚡ Match % (HIGH)</option>
                  <option value="company_asc">🏢 Company (A → Z)</option>
                  <option value="title_asc">💼 ROLE (A → Z)</option>
                  <option value="date_desc">🕒 NEWEST</option>
                </Select>
              </HStack>
            </Flex>

            <Box overflowX="auto" border="1px solid" borderColor="gray.200" borderRadius="sm">
              <Table variant="simple" size="sm">
                <Thead bg="rgba(9, 12, 23, 0.95)">
                  <Tr>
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
                      Company {sortBy === 'company_asc' ? '▲' : '↕'}
                    </Th>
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
                  {displayedJobs.map((j) => {
                    const score = j.match_score || 75
                    const countryName = detectCountry(j.location)
                    const countryFlag = getCountryFlag(countryName)
                    return (
                      <Tr key={j.id} _hover={{ bg: 'rgba(37, 99, 235, 0.08)' }}>
                        <Td borderColor="rgba(37, 99, 235, 0.08)">
                          <Box w="90px">
                            <Text fontSize="xs" color="#374151" mb={0.5}>
                              {score}% Match
                            </Text>
                            <Box className="arcade-hp-bar" h="8px">
                              <Box className="arcade-hp-fill" w={`${score}%`} />
                            </Box>
                          </Box>
                        </Td>
                        <Td borderColor="rgba(37, 99, 235, 0.08)">
                          <Text fontWeight="700" color="#111827">{j.title}</Text>
                        </Td>
                        <Td borderColor="rgba(37, 99, 235, 0.08)">
                          <Text fontSize="xs" color="#374151">{j.company}</Text>
                        </Td>
                        <Td color="gray.700" fontSize="xs" borderColor="rgba(37, 99, 235, 0.08)">
                          <VStack align="start" spacing={1}>
                            <HStack spacing={1}>
                              <Text fontSize="xs">{countryFlag}</Text>
                              <Text isTruncated maxW="150px" title={j.location || 'Remote'}>
                                {j.location || 'Bengaluru, India'}
                              </Text>
                            </HStack>
                            <Badge fontSize="xs" bg="rgba(37, 99, 235, 0.08)" color="#2563EB">
                              {countryName}
                            </Badge>
                          </VStack>
                        </Td>
                      <Td textAlign="right" borderColor="rgba(37, 99, 235, 0.08)">
                        <HStack spacing={1.5} justify="flex-end">
                          <Button size="xs" className="arcade-btn" leftIcon={<FiFileText />} onClick={() => onSelectJobForCv(j.id)}>
                            CV
                          </Button>
                          <Button size="xs" className="arcade-btn-orange" leftIcon={<FiMail />} onClick={() => onSelectJobForCoverLetter(j)}>
                            LETTER
                          </Button>
                          {j.job_url && (
                            <Button as="a" href={j.job_url} target="_blank" size="xs" className="arcade-btn-yellow">
                              APPLY ↗
                            </Button>
                          )}
                          <Button size="xs" variant="outline" fontSize="xs" borderColor="#2563EB" color="#111827" onClick={() => onFindHrForCompany(j.company)}>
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

      {/* Curated Top Bengaluru Tech Hubs */}
      <Box mb={4}>
        <Flex align="center" gap={2} mb={3}>
          <Text fontSize="xs" color="#374151">
            🇮🇳 TOP BENGALURU TECH Companies & UNICORN PORTALS
          </Text>
          <Badge bg="#2563EB" color="#FFFFFF" fontSize="xs">
            DIRECT HUBS
          </Badge>
        </Flex>

        <Grid templateColumns={{ base: '1fr', md: 'repeat(2, 1fr)', lg: 'repeat(3, 1fr)' }} gap={4}>
          {topHubs.map((hub) => (
            <Box
              key={hub.name}
              className="arcade-card"
              p={4}
              bg="white"
              border="1px solid" borderColor="gray.200"
              boxShadow="xs"
            >
              <Flex justify="space-between" align="start">
                <Box>
                  <Text fontSize="xs" color="#111827">{hub.name}</Text>
                  <Text fontSize="xs" color="#4B5563" mt={0.5}>{hub.location}</Text>
                </Box>
                <Badge bg="#2563EB" color="#FFFFFF" fontSize="xs">{hub.tag}</Badge>
              </Flex>
              <HStack spacing={2} mt={3} justify="space-between">
                <Button as="a" href={hub.url} target="_blank" size="xs" className="arcade-btn" rightIcon={<FiExternalLink />}>
                  PORTAL ↗
                </Button>
                <Button size="xs" className="arcade-btn-yellow" leftIcon={<FiUsers />} onClick={() => onFindHrForCompany(hub.name.split(' ')[0])}>
                  SCOUT HR
                </Button>
              </HStack>
            </Box>
          ))}
        </Grid>
      </Box>
    </Box>
  )
}
