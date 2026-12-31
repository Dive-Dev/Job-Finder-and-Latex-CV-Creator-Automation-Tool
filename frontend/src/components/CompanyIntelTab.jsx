import React, { useState, useEffect } from 'react'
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
  useToast,
  FormControl,
  FormLabel,
  Switch,
  Spinner,
  SimpleGrid,
} from '@chakra-ui/react'
import {
  FiCompass,
  FiSearch,
  FiRefreshCw,
  FiCopy,
  FiExternalLink,
  FiUsers,
  FiMail,
  FiTerminal,
  FiCpu,
  FiLayers,
  FiAward
} from 'react-icons/fi'
import { api } from '../api'

export default function CompanyIntelTab({ onNavigateToCoverLetter, onFindHrForCompany }) {
  const toast = useToast()

  const [companyName, setCompanyName] = useState('Amazon')
  const [websiteUrl, setWebsiteUrl] = useState('')
  const [humanPacing, setHumanPacing] = useState(true)
  const [crawling, setCrawling] = useState(false)
  const [dossier, setDossier] = useState(null)
  const [crawlLogs, setCrawlLogs] = useState([])
  const [recentCompanies, setRecentCompanies] = useState([])

  const sampleCompanies = ['Amazon', 'Walmart Global Tech', 'Visa', 'PhonePe', 'Razorpay', 'Swiggy', 'Flipkart']

  useEffect(() => {
    loadRecentResearched()
  }, [])

  const loadRecentResearched = async () => {
    try {
      const res = await api.listCompanyResearch()
      if (res.success && Array.isArray(res.companies)) {
        setRecentCompanies(res.companies)
      }
    } catch (e) {
      console.warn('Failed to load recent research:', e)
    }
  }

  const handleCrawl = async (targetCompany = companyName) => {
    if (!targetCompany.trim()) return
    setCrawling(true)
    setCrawlLogs([
      `[Init] 👤 Human-like Web Crawler initialized for '${targetCompany}'...`,
      `[Init] 🛡️ Persona: Desktop Chrome 128 / Windows with human jitter pacing (${humanPacing ? 'Enabled 1.5s' : 'Fast Mode'})...`
    ])
    setDossier(null)

    try {
      const res = await api.researchCompany({
        company: targetCompany.trim(),
        website: websiteUrl.trim(),
        human_pacing: humanPacing,
        force_refresh: true
      })

      if (res.success && res.dossier) {
        setDossier(res.dossier)
        setCrawlLogs(res.crawl_logs || [])
        toast({
          title: 'Company INTEL DOSSIER COMPILED!',
          description: `Extracted products, clients, and talking points for ${targetCompany}.`,
          status: 'success',
          duration: 3500,
          isClosable: true,
        })
        loadRecentResearched()
      } else {
        toast({
          title: 'Research Note',
          description: res.message || 'Could not complete full crawl.',
          status: 'warning',
          duration: 4000,
        })
      }
    } catch (err) {
      toast({
        title: 'Crawl Error',
        description: err.message,
        status: 'error',
        duration: 4000,
      })
    } finally {
      setCrawling(false)
    }
  }

  const handleSelectRecent = async (cName) => {
    setCompanyName(cName)
    try {
      const res = await api.getCompanyResearch(cName)
      if (res.success && res.dossier) {
        setDossier(res.dossier)
        setCrawlLogs([`Loaded cached intelligence dossier for ${cName}.`])
      }
    } catch (err) {
      console.warn(err)
    }
  }

  const copyText = (txt, label) => {
    navigator.clipboard.writeText(txt)
    toast({
      title: `${label} Copied!`,
      status: 'success',
      duration: 2000,
    })
  }

  return (
    <Box maxW="1500px" mx="auto" py={2}>
      {/* Header */}
      <Box
        className="arcade-card"
        mb={6}
        p={5}
        bg="white"
        border="1px solid" borderColor="gray.200"
        boxShadow="xs"
      >
        <Flex justify="space-between" align={{ base: 'flex-start', md: 'center' }} direction={{ base: 'column', md: 'row' }} gap={4}>
          <Box>
            <HStack spacing={2.5} mb={1}>
              <Text fontSize="md" color="#111827">
                Company INTEL & RECON DOSSIER // HUMAN CRAWLER BOT
              </Text>
              <Badge bg="#374151" color="#090C17" fontSize="xs" px={2} py={0.5}>
                BOT v2.5
              </Badge>
            </HStack>
            <Text fontSize="xs" color="gray.700">
              Agent navigates company domains with human browsing behaviors to extract flagship products, enterprise clients, tech stack, and interview talking points.
            </Text>
          </Box>
        </Flex>
      </Box>

      {/* Main Responsive Grid */}
      <Grid templateColumns={{ base: '1fr', lg: '380px 1fr' }} gap={6} alignItems="start">
        {/* Left Column: Crawler Controls & Realtime Telemetry */}
        <VStack spacing={5} align="stretch">
          <Box
            className="arcade-card"
            p={5}
            bg="white"
            border="1px solid" borderColor="gray.200"
            boxShadow="xs"
          >
            <VStack spacing={4} align="stretch">
              <Text fontSize="xs" color="#374151">
                TARGET Company DOMAIN
              </Text>

              <FormControl>
                <FormLabel fontSize="xs" color="gray.700">COMPANY / Company NAME</FormLabel>
                <Input
                  size="sm"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="e.g. Amazon, PhonePe, Walmart"
                  bg="gray.50"
                  border="1px solid" borderColor="gray.200"
                  color="#111827"
                />
              </FormControl>

              <FormControl>
                <FormLabel fontSize="xs" color="gray.700">OFFICIAL URL (OPTIONAL)</FormLabel>
                <Input
                  size="sm"
                  value={websiteUrl}
                  onChange={(e) => setWebsiteUrl(e.target.value)}
                  placeholder="e.g. https://www.amazon.jobs"
                  bg="gray.50"
                  border="1px solid" borderColor="gray.200"
                  color="#111827"
                />
              </FormControl>

              <Flex justify="space-between" align="center" pt={1}>
                <Box>
                  <Text fontSize="xs" color="#374151">HUMAN-PACING DELAYS</Text>
                  <Text fontSize="xs" color="#4B5563">Randomized 1.2s - 2.5s jittered eye-reading</Text>
                </Box>
                <Switch
                  isChecked={humanPacing}
                  onChange={(e) => setHumanPacing(e.target.checked)}
                  colorScheme="purple"
                  size="sm"
                />
              </Flex>

              <Button
                className="arcade-btn-orange"
                size="md"
                leftIcon={crawling ? <Spinner size="xs" /> : <FiSearch />}
                isLoading={crawling}
                loadingText="Crawling Like a Human..."
                onClick={() => handleCrawl(companyName)}
                w="full"
              >
                START HUMAN RECON
              </Button>

              {/* Popular Presets */}
              <Box pt={2}>
                <Text fontSize="xs" color="#374151" mb={2}>
                  QUICK Companies:
                </Text>
                <Flex wrap="wrap" gap={1.5}>
                  {sampleCompanies.map((c) => (
                    <Badge
                      key={c}
                      fontSize="xs"
                      px={2}
                      py={1}
                      cursor="pointer"
                      bg={companyName.toLowerCase() === c.toLowerCase() ? '#2563EB' : 'rgba(37, 99, 235, 0.08)'}
                      color={companyName.toLowerCase() === c.toLowerCase() ? '#111827' : '#374151'}
                      border="1px solid #2563EB"
                      onClick={() => {
                        setCompanyName(c)
                        handleCrawl(c)
                      }}
                    >
                      {c}
                    </Badge>
                  ))}
                </Flex>
              </Box>
            </VStack>
          </Box>

          {/* Realtime Crawler Terminal Stream */}
          <Box
            className="arcade-card"
            p={4}
            bg="rgba(9, 12, 23, 0.98)"
            border="1px solid" borderColor="gray.200"
            boxShadow="xs"
          >
            <Flex justify="space-between" align="center" mb={2}>
              <HStack spacing={2}>
                <FiTerminal color="#374151" />
                <Text fontSize="xs" color="#374151">LIVE CRAWLER TELEMETRY</Text>
              </HStack>
              {crawling && <Badge className="blink" bg="#2563EB" color="#FFFFFF" fontSize="xs">ACTIVE</Badge>}
            </Flex>
            <Box
              bg="#05070a"
              p={3}
              border="1px solid rgba(37, 99, 235, 0.08)"
              minH="200px"
              maxH="300px"
              overflowY="auto"
              className="font-mono"
              fontSize="xs"
              color="#2563EB"
            >
              {crawlLogs.length === 0 ? (
                <Text color="gray.600">Crawler idle. Launch an investigation to see live human navigation telemetry...</Text>
              ) : (
                crawlLogs.map((log, idx) => (
                  <Box key={idx} mb={1} whiteSpace="pre-wrap" wordBreak="break-word">
                    {log}
                  </Box>
                ))
              )}
            </Box>
          </Box>

          {/* Researched Registry History */}
          {recentCompanies.length > 0 && (
            <Box
              className="arcade-card"
              p={4}
              bg="white"
              border="1px solid" borderColor="gray.200"
            >
              <Text fontSize="xs" color="#374151" mb={3}>
                RESEARCHED DOSSIERS ({recentCompanies.length})
              </Text>
              <VStack spacing={2} align="stretch" maxH="180px" overflowY="auto">
                {recentCompanies.map((item, i) => (
                  <Flex
                    key={i}
                    justify="space-between"
                    align="center"
                    p={2}
                    bg="gray.50"
                    border="1px solid rgba(37, 99, 235, 0.08)"
                    cursor="pointer"
                    onClick={() => handleSelectRecent(item.company_name)}
                  >
                    <Box>
                      <Text fontSize="xs" fontWeight="700" color="#111827">{item.company_name}</Text>
                      <Text fontSize="xs" color="#4B5563">{item.industry || 'Technology'}</Text>
                    </Box>
                    <Badge bg="#2563EB" color="#FFFFFF" fontSize="xs">
                      {item.products_count || 1} PRODUCTS
                    </Badge>
                  </Flex>
                ))}
              </VStack>
            </Box>
          )}
        </VStack>

        {/* Right Column: Dossier Display */}
        <Box>
          {!dossier && !crawling && (
            <Flex
              minH="450px"
              align="center"
              justify="center"
              direction="column"
              gap={3}
              className="arcade-card"
              bg="white"
              border="2px dashed #2563EB"
              p={8}
              textAlign="center"
            >
              <Box fontSize="4xl">🏢</Box>
              <Text fontSize="sm" color="#374151">
                NO Company RECON INITIATED
              </Text>
              <Text color="#4B5563" fontSize="xs" maxW="450px">
                Enter a target company name and click "Start Human Recon". The crawler will scan their official portals, about pages, product lines, and client showcases to synthesize an executive intelligence report.
              </Text>
              <Button
                className="arcade-btn-orange"
                size="sm"
                mt={2}
                onClick={() => handleCrawl('Amazon')}
              >
                INSPECT SAMPLE Company: AMAZON
              </Button>
            </Flex>
          )}

          {crawling && !dossier && (
            <Flex
              minH="450px"
              align="center"
              justify="center"
              direction="column"
              gap={4}
              className="arcade-card"
              bg="white"
              border="1px solid" borderColor="gray.200"
              p={8}
            >
              <Spinner size="xl" color="#374151" thickness="3px" speed="0.8s" />
              <Text fontSize="xs" color="#374151">
                HUMAN-LIKE EXPLORATION IN PROGRESS...
              </Text>
              <Text color="#4B5563" fontSize="xs" maxW="400px" textAlign="center">
                Scanning homepages, following internal links to product docs, reading case studies, and extracting partner logos with randomized human delays.
              </Text>
            </Flex>
          )}

          {dossier && (
            <VStack spacing={5} align="stretch">
              {/* Executive Summary Card */}
              <Box
                className="arcade-card"
                p={5}
                bg="white"
                border="1px solid" borderColor="gray.200"
                boxShadow="xs"
              >
                <Flex justify="space-between" align={{ base: 'flex-start', sm: 'center' }} direction={{ base: 'column', sm: 'row' }} gap={2} mb={2}>
                  <HStack spacing={2.5}>
                    <Text fontSize="md" color="#111827">
                      {dossier.company_name}
                    </Text>
                    {dossier.official_url && (
                      <Button
                        as="a"
                        href={dossier.official_url}
                        target="_blank"
                        size="xs"
                        className="arcade-btn-yellow"
                        rightIcon={<FiExternalLink />}
                      >
                        PORTAL ↗
                      </Button>
                    )}
                  </HStack>
                  <HStack spacing={2}>
                    <Badge bg="#2563EB" color="#FFFFFF" fontSize="xs">
                      {dossier.industry || 'Technology'}
                    </Badge>
                  </HStack>
                </Flex>

                {dossier.tagline && (
                  <Text fontSize="xs" color="#374151" mb={3}>
                    "{dossier.tagline}"
                  </Text>
                )}

                <Text fontSize="xs" color="gray.700" lineHeight="tall" mb={4}>
                  {dossier.overview}
                </Text>

                {dossier.mission_and_values && (
                  <Box p={3} bg="gray.50" border="1px solid rgba(37, 99, 235, 0.08)" borderLeft="4px solid #374151" mb={4}>
                    <Text fontSize="xs" color="#374151" mb={0.5}>
                      MISSION & CORE VALUES:
                    </Text>
                    <Text fontSize="xs" color="gray.700">
                      {dossier.mission_and_values}
                    </Text>
                  </Box>
                )}

                {/* Action Buttons */}
                <Flex wrap="wrap" gap={2} pt={2}>
                  <Button
                    size="sm"
                    className="arcade-btn-orange"
                    leftIcon={<FiMail />}
                    onClick={() => onNavigateToCoverLetter && onNavigateToCoverLetter({ company: dossier.company_name })}
                  >
                    USE IN COVER LETTER
                  </Button>
                  <Button
                    size="sm"
                    className="arcade-btn"
                    leftIcon={<FiUsers />}
                    onClick={() => onFindHrForCompany && onFindHrForCompany(dossier.company_name)}
                  >
                    SCOUT RECRUITERS
                  </Button>
                </Flex>
              </Box>

              {/* Products & Offerings Grid */}
              <Box
                className="arcade-card"
                p={5}
                bg="white"
                border="1px solid" borderColor="gray.200"
                boxShadow="xs"
              >
                <Flex align="center" gap={2} mb={4}>
                  <FiLayers color="#374151" />
                  <Text fontSize="xs" color="#374151">FLAGSHIP PRODUCTS & ARCHITECTURE</Text>
                  <Badge bg="#2563EB" color="#FFFFFF" fontSize="xs">
                    {(dossier.products || []).length} IDENTIFIED
                  </Badge>
                </Flex>

                <SimpleGrid columns={{ base: 1, md: 2 }} spacing={3}>
                  {(dossier.products || []).map((prod, idx) => (
                    <Box
                      key={idx}
                      p={3.5}
                      bg="gray.50"
                      border="1px solid rgba(37, 99, 235, 0.08)"
                    >
                      <Text fontSize="xs" fontWeight="700" color="#111827" mb={1}>
                        📦 {prod.name}
                      </Text>
                      <Text fontSize="xs" color="#4B5563" lineHeight="base" mb={2}>
                        {prod.description}
                      </Text>
                      {prod.target_users && (
                        <Badge fontSize="xs" bg="rgba(37, 99, 235, 0.08)" color="#374151">
                          Audience: {prod.target_users}
                        </Badge>
                      )}
                    </Box>
                  ))}
                </SimpleGrid>
              </Box>

              {/* Interview & Outreach Cheat Sheet */}
              {dossier.interview_cheat_sheet && (
                <Box
                  className="arcade-card"
                  p={5}
                  bg="white"
                  border="1px solid" borderColor="gray.200"
                  boxShadow="xs"
                >
                  <Text fontSize="xs" color="#374151" mb={4}>
                    🎯 HIGH-CONVERSION INTERVIEW CHEAT SHEET
                  </Text>

                  <VStack spacing={4} align="stretch">
                    {/* Why Us Hook */}
                    {dossier.interview_cheat_sheet.why_work_here_hook && (
                      <Box p={3.5} bg="gray.50" borderLeft="4px solid #374151" border="1px solid rgba(37, 99, 235, 0.08)">
                        <Flex justify="space-between" align="center" mb={1}>
                          <Text fontSize="xs" color="#374151">
                            "WHY WORK HERE?" MODEL ANSWER HOOK
                          </Text>
                          <Button
                            size="2xs"
                            className="arcade-btn"
                            leftIcon={<FiCopy />}
                            onClick={() => copyText(dossier.interview_cheat_sheet.why_work_here_hook, 'Why Us Hook')}
                          >
                            COPY
                          </Button>
                        </Flex>
                        <Text fontSize="xs" color="gray.700">
                          {dossier.interview_cheat_sheet.why_work_here_hook}
                        </Text>
                      </Box>
                    )}

                    {/* Cover Letter Alignment Snippet */}
                    {dossier.interview_cheat_sheet.cover_letter_alignment_snippet && (
                      <Box p={3.5} bg="gray.50" borderLeft="4px solid #2563EB" border="1px solid rgba(37, 99, 235, 0.08)">
                        <Flex justify="space-between" align="center" mb={1}>
                          <Text fontSize="xs" color="#2563EB">
                            COVER LETTER ALIGNMENT ANGLE
                          </Text>
                          <Button
                            size="2xs"
                            className="arcade-btn"
                            leftIcon={<FiCopy />}
                            onClick={() => copyText(dossier.interview_cheat_sheet.cover_letter_alignment_snippet, 'Cover Letter Hook')}
                          >
                            COPY
                          </Button>
                        </Flex>
                        <Text fontSize="xs" color="gray.700">
                          {dossier.interview_cheat_sheet.cover_letter_alignment_snippet}
                        </Text>
                      </Box>
                    )}
                  </VStack>
                </Box>
              )}
            </VStack>
          )}
        </Box>
      </Grid>
    </Box>
  )
}
