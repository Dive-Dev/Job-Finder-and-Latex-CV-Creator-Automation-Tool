import React, { useState, useEffect } from 'react'
import {
  Box,
  Flex,
  Grid,
  Heading,
  Text,
  Button,
  Input,
  Select,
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
  Code,
  Spinner,
} from '@chakra-ui/react'
import {
  FiUsers,
  FiSearch,
  FiExternalLink,
  FiMail,
  FiCopy,
  FiTrash2,
  FiSave,
  FiSend,
  FiCheckCircle,
  FiAward
} from 'react-icons/fi'
import { api } from '../api'

export default function ContactsTab({ onOpenOutreachForContact, initialCompany = '' }) {
  const toast = useToast()

  const [company, setCompany] = useState(initialCompany || 'Amazon')
  const [department, setDepartment] = useState('all')
  const [location, setLocation] = useState('Bengaluru, Karnataka, India')
  const [searching, setSearching] = useState(false)
  const [contacts, setContacts] = useState([])
  const [patternMeta, setPatternMeta] = useState(null)

  // Saved contacts
  const [savedContacts, setSavedContacts] = useState([])

  useEffect(() => {
    loadSavedContacts()
  }, [])

  useEffect(() => {
    if (initialCompany) {
      setCompany(initialCompany)
      handleSearch(initialCompany)
    }
  }, [initialCompany])

  const loadSavedContacts = async () => {
    try {
      const res = await api.getContacts()
      if (res && res.contacts) {
        setSavedContacts(res.contacts)
      }
    } catch (e) {
      console.warn('Failed to load contacts:', e)
    }
  }

  const handleSearch = async (cName = company) => {
    if (!cName.trim()) return
    setSearching(true)
    setContacts([])
    setPatternMeta(null)

    try {
      const res = await api.searchPeople({
        company: cName.trim(),
        department: department,
        location: location,
        limit: 15
      })

      if (res.success) {
        setContacts(res.contacts || [])
        setPatternMeta({
          pattern: res.email_pattern,
          pattern_name: res.pattern_name,
          confidence: res.confidence,
          domain: res.domain,
          mx_status: res.mx_status
        })

        toast({
          title: `ALLY RECON COMPLETE!`,
          description: `Discovered ${res.contacts?.length || 0} contacts for ${cName}.`,
          status: 'success',
          duration: 3500,
        })
      }
    } catch (err) {
      toast({
        title: 'Search Error',
        description: err.message,
        status: 'error',
        duration: 4000,
      })
    } finally {
      setSearching(false)
    }
  }

  const handleSaveContact = async (contact) => {
    try {
      const res = await api.saveContact({
        name: contact.name,
        headline: contact.title,
        role_category: contact.department || contact.badge,
        company: contact.company || company,
        profile_url: contact.linkedin_url,
        predicted_email: contact.predicted_email,
        notes: `Confidence: ${contact.email_confidence || 'High'}`
      })

      if (res.success) {
        toast({
          title: 'ALLY SAVED TO Company BOOK!',
          description: `${contact.name} added to your tracker.`,
          status: 'success',
          duration: 2500,
        })
        loadSavedContacts()
      }
    } catch (err) {
      toast({
        title: 'Save Failed',
        description: err.message,
        status: 'error',
      })
    }
  }

  const handleDeleteSaved = async (id) => {
    try {
      await api.deleteContact(id)
      toast({
        title: 'Ally Removed',
        status: 'info',
        duration: 2000,
      })
      loadSavedContacts()
    } catch (e) {
      console.warn(e)
    }
  }

  const copyText = (txt, label) => {
    navigator.clipboard.writeText(txt)
    toast({
      title: `${label} Copied!`,
      status: 'success',
      duration: 1500,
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
                Company CONTACTS & ALLIES // RECON & OUTREACH
              </Text>
              <Badge bg="#374151" color="#090C17" fontSize="xs" px={2} py={0.5}>
                HUNTER INTEL
              </Badge>
            </HStack>
            <Text fontSize="xs" color="gray.700">
              Discover verified technical recruiters, hiring managers, and senior engineering allies with corporate email patterns and direct SMTP transmission.
            </Text>
          </Box>
        </Flex>
      </Box>

      {/* Main Responsive Grid */}
      <Grid templateColumns={{ base: '1fr', lg: '360px 1fr' }} gap={6} alignItems="start">
        {/* Left Column: People Intelligence Filters */}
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
                TARGET Company SCOUT
              </Text>

              <FormControl>
                <FormLabel fontSize="xs" color="gray.700">COMPANY / Company NAME</FormLabel>
                <Input
                  size="sm"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  placeholder="e.g. Amazon, PhonePe, Walmart"
                  bg="gray.50"
                  border="1px solid" borderColor="gray.200"
                  color="#111827"
                />
              </FormControl>

              <FormControl>
                <FormLabel fontSize="xs" color="gray.700">FUNCTION / REALM</FormLabel>
                <Select
                  size="sm"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  bg="gray.50"
                  border="1px solid" borderColor="gray.200"
                  color="#111827"
                >
                  <option value="all">All Functions & Teams</option>
                  <option value="recruiting">Talent Scouts & Recruiters</option>
                  <option value="engineering">Engineering Managers & Peers</option>
                  <option value="leadership">Company Leaders (CTO, VP, Director)</option>
                </Select>
              </FormControl>

              <FormControl>
                <FormLabel fontSize="xs" color="gray.700">LOCATION FOCUS</FormLabel>
                <Input
                  size="sm"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g. Bengaluru, Karnataka, India"
                  bg="gray.50"
                  border="1px solid" borderColor="gray.200"
                  color="#111827"
                />
              </FormControl>

              <Button
                className="arcade-btn-orange"
                size="md"
                leftIcon={searching ? <Spinner size="xs" /> : <FiSearch />}
                isLoading={searching}
                loadingText="Scouting Allies..."
                onClick={() => handleSearch(company)}
                w="full"
              >
                SCOUT ALLIES & EMAILS
              </Button>
            </VStack>
          </Box>

          {/* Email Pattern Formula Card */}
          {patternMeta && (
            <Box
              className="arcade-card"
              p={4}
              bg="rgba(9, 12, 23, 0.95)"
              border="1px solid" borderColor="gray.200"
              boxShadow="xs"
            >
              <Flex justify="space-between" align="center" mb={2}>
                <HStack spacing={1.5}>
                  <FiAward color="#374151" />
                  <Text fontSize="xs" color="#374151">
                    EMAIL FORMULA CIPHER
                  </Text>
                </HStack>
                <Badge bg="#2563EB" color="#FFFFFF" fontSize="xs">
                  {patternMeta.confidence}
                </Badge>
              </Flex>

              <Box p={2.5} bg="white" border="1px solid #2563EB" mb={2}>
                <Text fontSize="xs" color="#4B5563">DOMAIN CIPHER:</Text>
                <Code className="font-mono" colorScheme="orange" fontSize="xs" fontWeight="700" mt={0.5}>
                  {patternMeta.pattern}
                </Code>
                <Text fontSize="xs" color="#4B5563" mt={0.5}>
                  {patternMeta.pattern_name}
                </Text>
              </Box>

              <Text fontSize="xs" color="#374151">
                ✓ {patternMeta.mx_status}
              </Text>
            </Box>
          )}

          {/* Saved Contacts Quick List */}
          {savedContacts.length > 0 && (
            <Box
              className="arcade-card"
              p={4}
              bg="white"
              border="1px solid" borderColor="gray.200"
              boxShadow="xs"
            >
              <Text fontSize="xs" color="#374151" mb={3}>
                SAVED Company ALLIES ({savedContacts.length})
              </Text>
              <VStack spacing={2} align="stretch" maxH="220px" overflowY="auto">
                {savedContacts.map((sc) => (
                  <Flex
                    key={sc.id}
                    justify="space-between"
                    align="center"
                    p={2}
                    bg="gray.50"
                    border="1px solid rgba(37, 99, 235, 0.08)"
                  >
                    <Box minW="0" flex="1">
                      <Text fontSize="xs" fontWeight="700" color="#111827" isTruncated>{sc.name}</Text>
                      <Text fontSize="xs" color="#374151" isTruncated>{sc.company} • {sc.role_category}</Text>
                    </Box>
                    <HStack spacing={1}>
                      <Button
                        size="2xs"
                        className="arcade-btn-orange"
                        leftIcon={<FiSend />}
                        onClick={() => onOpenOutreachForContact(sc)}
                      >
                        EMAIL
                      </Button>
                      <Button
                        size="2xs"
                        variant="ghost"
                        color="#d9534f"
                        onClick={() => handleDeleteSaved(sc.id)}
                      >
                        <FiTrash2 />
                      </Button>
                    </HStack>
                  </Flex>
                ))}
              </VStack>
            </Box>
          )}
        </VStack>

        {/* Right Column: People Results */}
        <Box>
          {contacts.length === 0 && !searching && (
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
              <Box fontSize="4xl">👥</Box>
              <Text fontSize="sm" color="#374151">
                PEOPLE RECON Config READY
              </Text>
              <Text color="#4B5563" fontSize="xs" maxW="450px">
                Search for technical talent scouts, engineering managers, and referral allies for high-impact application routing.
              </Text>
              <Button
                className="arcade-btn-orange"
                size="sm"
                mt={2}
                onClick={() => handleSearch('Amazon')}
              >
                SCOUT ALLIES AT AMAZON
              </Button>
            </Flex>
          )}

          {searching && (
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
                SCRAPING Company PROFILES & ALLY INTEL...
              </Text>
              <Text color="#4B5563" fontSize="xs">
                Extracting LinkedIn titles, predicting corporate emails, and verifying deliverability ciphers for {company}.
              </Text>
            </Flex>
          )}

          {contacts.length > 0 && (
            <Box
              className="arcade-card"
              p={5}
              bg="white"
              border="1px solid" borderColor="gray.200"
              boxShadow="xs"
            >
              <Flex justify="space-between" align={{ base: 'flex-start', sm: 'center' }} direction={{ base: 'column', sm: 'row' }} gap={2} mb={4}>
                <HStack spacing={2}>
                  <Text fontSize="xs" color="#374151">
                    ENRICHED Company ALLIES
                  </Text>
                  <Badge bg="#2563EB" color="#FFFFFF" fontSize="xs">{contacts.length} FOUND</Badge>
                </HStack>
                <Text fontSize="xs" color="gray.700">
                  TARGET: <b style={{ color: '#374151' }}>{company}</b>
                </Text>
              </Flex>

              <Box overflowX="auto" border="1px solid" borderColor="gray.200" borderRadius="sm">
                <Table variant="simple" size="sm">
                  <Thead bg="rgba(9, 12, 23, 0.95)">
                    <Tr>
                      <Th color="#374151" fontSize="xs" borderColor="rgba(37, 99, 235, 0.08)">PROFESSIONAL</Th>
                      <Th color="#374151" fontSize="xs" borderColor="rgba(37, 99, 235, 0.08)">ROLE & DEPT</Th>
                      <Th color="#374151" fontSize="xs" borderColor="rgba(37, 99, 235, 0.08)">EMAIL CIPHER</Th>
                      <Th color="#374151" fontSize="xs" textAlign="right" borderColor="rgba(37, 99, 235, 0.08)">ACTIONS</Th>
                    </Tr>
                  </Thead>
                  <Tbody>
                    {contacts.map((c) => (
                      <Tr key={c.id} _hover={{ bg: 'rgba(37, 99, 235, 0.08)' }}>
                        <Td py={3} borderColor="rgba(37, 99, 235, 0.08)">
                          <VStack align="start" spacing={0.5}>
                            <Text fontSize="xs" fontWeight="700" color="#111827">
                              {c.name}
                            </Text>
                            <Text fontSize="xs" color="#4B5563" maxW="200px" isTruncated>
                              {c.location}
                            </Text>
                            {c.linkedin_url && (
                              <Button
                                as="a"
                                href={c.linkedin_url}
                                target="_blank"
                                size="3xs"
                                variant="link"
                                color="#374151"
                                leftIcon={<FiExternalLink />}
                              >
                                LinkedIn Profile
                              </Button>
                            )}
                          </VStack>
                        </Td>

                        <Td py={3} borderColor="rgba(37, 99, 235, 0.08)">
                          <VStack align="start" spacing={1}>
                            <Text fontSize="xs" color="gray.700" fontWeight="600" maxW="240px">
                              {c.title}
                            </Text>
                            <Badge
                              fontSize="xs"
                              bg={
                                c.badge === 'Recruiter' ? '#2563EB' :
                                c.badge === 'Hiring Manager' ? '#374151' : '#2563EB'
                              }
                              color={c.badge === 'Hiring Manager' ? '#090C17' : '#111827'}
                            >
                              {c.badge || c.department}
                            </Badge>
                          </VStack>
                        </Td>

                        <Td py={3} borderColor="rgba(37, 99, 235, 0.08)">
                          <VStack align="start" spacing={1}>
                            <HStack spacing={1}>
                              <Code className="font-mono" fontSize="xs" bg="gray.50" color="#111827" border="1px solid #2563EB">
                                {c.predicted_email}
                              </Code>
                              <Button
                                size="3xs"
                                variant="ghost"
                                color="#374151"
                                onClick={() => copyText(c.predicted_email, 'Email')}
                              >
                                <FiCopy />
                              </Button>
                            </HStack>
                            <Badge bg="#2563EB" color="#FFFFFF" fontSize="xs">
                              {c.email_confidence || '94%'} DELIVERABILITY
                            </Badge>
                          </VStack>
                        </Td>

                        <Td py={3} textAlign="right" borderColor="rgba(37, 99, 235, 0.08)">
                          <HStack spacing={1.5} justify="flex-end">
                            <Button
                              size="xs"
                              className="arcade-btn-orange"
                              leftIcon={<FiSend />}
                              onClick={() => onOpenOutreachForContact && onOpenOutreachForContact(c)}
                            >
                              OUTREACH
                            </Button>
                            <Button
                              size="xs"
                              className="arcade-btn"
                              leftIcon={<FiSave />}
                              onClick={() => handleSaveContact(c)}
                            >
                              SAVE
                            </Button>
                          </HStack>
                        </Td>
                      </Tr>
                    ))}
                  </Tbody>
                </Table>
              </Box>
            </Box>
          )}
        </Box>
      </Grid>
    </Box>
  )
}
