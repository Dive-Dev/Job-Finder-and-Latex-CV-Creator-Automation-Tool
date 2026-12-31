import React, { useState, useEffect } from 'react'
import {
  Box,
  Heading,
  Text,
  Button,
  Input,
  Textarea,
  VStack,
  HStack,
  Card,
  CardBody,
  useToast,
  FormControl,
  FormLabel,
  Divider,
  Badge,
  Flex,
  SimpleGrid,
  Tag,
  TagLabel,
  TagCloseButton,
  IconButton,
  Tabs,
  TabList,
  TabPanels,
  Tab,
  TabPanel,
  Accordion,
  AccordionItem,
  AccordionButton,
  AccordionPanel,
  AccordionIcon,
  Select,
} from '@chakra-ui/react'
import {
  FiSave,
  FiUser,
  FiMail,
  FiPhone,
  FiMapPin,
  FiLinkedin,
  FiGithub,
  FiBriefcase,
  FiPlus,
  FiTrash2,
  FiZap,
  FiFileText,
  FiRefreshCw,
  FiTarget,
} from 'react-icons/fi'
import { api } from '../api'

export default function ProfileTab({ onProfileUpdated, onNavigateDiscovery }) {
  const toast = useToast()
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [parsing, setParsing] = useState(false)
  const [resumeText, setResumeText] = useState('')

  // Candidate Profile State
  const [profile, setProfile] = useState({
    name: '',
    title: 'Software Engineer',
    email: '',
    phone: '',
    location: '',
    linkedin: '',
    github: '',
    portfolio: '',
    summary: '',
    target_roles: ['AI Engineer', 'Data Scientist', 'Python Developer', 'Machine Learning Engineer', 'Data Analyst'],
    target_locations: 'Bengaluru, India; Berlin, Germany; Remote',
    target_seniority: '',
    education: [],
    experience: [],
    projects: [],
    skills: {},
    certifications: [],
  })

  // New Skill input states per category
  const [newSkillInput, setNewSkillInput] = useState({
    Languages: '',
    'Frameworks & Libraries': '',
    'Cloud & DevOps': '',
    'Databases & Tools': '',
  })

  // Load Profile on mount
  useEffect(() => {
    loadProfile()
  }, [])

  const loadProfile = async () => {
    setLoading(true)
    try {
      const res = await api.getProfile()
      if (res && res.profile) {
        setProfile((prev) => ({
          ...prev,
          ...res.profile,
          skills: res.profile.skills || prev.skills,
        }))
      }
    } catch (err) {
      console.warn('Could not load profile:', err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleSaveProfile = async () => {
    setSaving(true)
    try {
      const res = await api.saveProfile(profile)
      if (res.success) {
        toast({
          title: 'Candidate STATS SAVED TO Config!',
          description: 'AI Persona & Job match algorithms updated.',
          status: 'success',
          duration: 3000,
          isClosable: true,
        })
        if (res.profile) setProfile(res.profile)
        if (onProfileUpdated) onProfileUpdated(res.profile || profile)
      } else {
        toast({ title: 'Save Note', description: res.error || 'Failed saving', status: 'error' })
      }
    } catch (err) {
      toast({ title: 'Error Saving Profile', description: err.message, status: 'error' })
    } finally {
      setSaving(false)
    }
  }

  const handleParseResume = async () => {
    if (!resumeText.trim()) {
      toast({ title: 'Please paste resume text first', status: 'warning' })
      return
    }
    setParsing(true)
    try {
      const res = await api.parseResume(resumeText)
      if (res.success && res.parsed_profile) {
        const p = res.parsed_profile
        setProfile((prev) => ({
          ...prev,
          name: p.name || prev.name,
          title: p.title || prev.title,
          email: p.email || prev.email,
          phone: p.phone || prev.phone,
          location: p.location || prev.location,
          linkedin: p.linkedin || prev.linkedin,
          github: p.github || prev.github,
          summary: p.summary || prev.summary,
          skills: {
            Languages: Array.from(new Set([...(prev.skills.Languages || []), ...(p.skills?.Languages || [])])),
            'Frameworks & Libraries': Array.from(new Set([...(prev.skills['Frameworks & Libraries'] || []), ...(p.skills?.['Frameworks & Libraries'] || [])])),
            'Cloud & DevOps': Array.from(new Set([...(prev.skills['Cloud & DevOps'] || []), ...(p.skills?.['Cloud & DevOps'] || [])])),
            'Databases & Tools': Array.from(new Set([...(prev.skills['Databases & Tools'] || []), ...(p.skills?.['Databases & Tools'] || [])])),
          },
        }))
        toast({
          title: 'Resume Parsed',
          description: `Extracted profile details and ${Object.values(p.skills || {}).flat().length} skills.`,
          status: 'success',
          duration: 3500,
        })
      }
    } catch (err) {
      toast({ title: 'Parser Error', description: err.message, status: 'error' })
    } finally {
      setParsing(false)
    }
  }

  // Skills tag helpers
  const handleAddSkill = (category) => {
    const val = (newSkillInput[category] || '').trim()
    if (!val) return
    const current = profile.skills?.[category] || []
    if (!current.includes(val)) {
      setProfile({
        ...profile,
        skills: {
          ...profile.skills,
          [category]: [...current, val],
        },
      })
    }
    setNewSkillInput({ ...newSkillInput, [category]: '' })
  }

  const handleRemoveSkill = (category, skillToRemove) => {
    const current = profile.skills?.[category] || []
    setProfile({
      ...profile,
      skills: {
        ...profile.skills,
        [category]: current.filter((s) => s !== skillToRemove),
      },
    })
  }

  // Experience helpers
  const handleAddExperience = () => {
    const newExp = {
      company: 'New Company / Company Inc.',
      role: 'Backend Engineer',
      location: 'Bengaluru / Remote',
      dates: '2023 - Present',
      bullets: ['Architected scalable API microservices improving throughput by 40%.'],
    }
    setProfile({
      ...profile,
      experience: [newExp, ...(profile.experience || [])],
    })
  }

  const handleUpdateExperience = (idx, field, value) => {
    const updated = [...(profile.experience || [])]
    updated[idx] = { ...updated[idx], [field]: value }
    setProfile({ ...profile, experience: updated })
  }

  const handleRemoveExperience = (idx) => {
    const updated = (profile.experience || []).filter((_, i) => i !== idx)
    setProfile({ ...profile, experience: updated })
  }

  const persona = profile.persona || {}

  return (
    <Box maxW="1500px" mx="auto" pb={12} py={2}>
      {/* Header Banner */}
      <Box
        className="arcade-card"
        mb={6}
        p={5}
        bg="white"
        border="1px solid" borderColor="gray.200"
        boxShadow="xs"
      >
        <Flex justify="space-between" align={{ base: 'flex-start', sm: 'center' }} direction={{ base: 'column', sm: 'row' }} gap={4}>
          <Box>
            <HStack spacing={2.5} align="center" mb={1} wrap="wrap">
              <Text fontSize="md" color="#111827">
                Candidate Profile {profile.name ? `— ${profile.name}` : ''}
              </Text>
              <Badge bg="#2563EB" color="#FFFFFF" fontSize="xs" px={2} py={0.5}>
                PROFILE
              </Badge>
            </HStack>
            <Text fontSize="xs" color="gray.700">
              Configure your core candidate attributes, target companies, and technical skills. All agents adapt ATS match scoring and LaTeX CV generation to your profile.
            </Text>
          </Box>

          <HStack spacing={3}>
            <Button
              size="sm"
              className="arcade-btn"
              leftIcon={<FiRefreshCw className={loading ? 'spin' : ''} />}
              onClick={loadProfile}
              isLoading={loading}
            >
              RELOAD
            </Button>

            <Button
              size="sm"
              className="arcade-btn-orange"
              leftIcon={<FiSave />}
              onClick={handleSaveProfile}
              isLoading={saving}
              px={5}
            >
              Save Profile
            </Button>
          </HStack>
        </Flex>
      </Box>

      {/* AI Persona HUD */}
      <Box
        className="arcade-card"
        mb={6}
        p={5}
        bg="white"
        border="1px solid" borderColor="gray.200"
        boxShadow="xs"
      >
        <SimpleGrid columns={{ base: 1, sm: 2, lg: 4 }} spacing={4} align="center">
          <Box borderRight={{ lg: '2px solid rgba(37, 99, 235, 0.08)' }} pr={{ lg: 4 }}>
            <Text fontSize="xs" color="#374151" mb={1}>
              Candidate Level / Seniority
            </Text>
            <Text fontSize="xs" color="#111827">
              {persona.seniority_bracket || 'Mid-Level / Software Engineer'}
            </Text>
            <Text fontSize="xs" color="#4B5563" mt={0.5}>
              {profile.title || 'Software Engineer'}
            </Text>
          </Box>

          <Box borderRight={{ lg: '2px solid rgba(37, 99, 235, 0.08)' }} pr={{ lg: 4 }}>
            <Text fontSize="xs" color="#374151" mb={1}>
              Target Role & Growth
            </Text>
            <Text fontSize="xs" color="#2563EB" isTruncated>
              {persona.target_growth_step || '₹9 LPA+ SWE / BACKEND'}
            </Text>
            <Box mt={1} maxW="160px" mx={{ base: 'auto', md: '0' }}>
              <Box className="arcade-hp-bar" h="8px">
                <Box className="arcade-hp-fill" w="94%" />
              </Box>
              <Text fontSize="xs" color="#374151" mt={0.5}>
                GROWTH READINESS: 94% Match
              </Text>
            </Box>
          </Box>

          <Box borderRight={{ lg: '2px solid rgba(37, 99, 235, 0.08)' }} pr={{ lg: 4 }}>
            <Text fontSize="xs" color="#374151" mb={1}>
              CORE ABILITY STACK
            </Text>
            <HStack spacing={1.5} wrap="wrap" justify={{ base: 'center', md: 'flex-start' }}>
              {['Python', 'Node.js', 'React.js', 'AWS', 'Postgres'].map((tech) => (
                <Badge key={tech} bg="#2563EB" color="#FFFFFF" fontSize="xs" px={1.5} py={0.5}>
                  {tech}
                </Badge>
              ))}
            </HStack>
          </Box>

          <Box>
            <Text fontSize="xs" color="#374151" mb={1}>
              Quick Job Search
            </Text>
            <Button
              size="xs"
              className="arcade-btn-yellow"
              leftIcon={<FiTarget />}
              w="full"
              onClick={() => onNavigateDiscovery && onNavigateDiscovery(persona.suggested_queries?.[0])}
            >
              Find Target Roles
            </Button>
          </Box>
        </SimpleGrid>

        {persona.persona_summary && (
          <Box mt={3} pt={3} borderTop="2px dashed rgba(37, 99, 235, 0.08)">
            <Text fontSize="xs" color="gray.700">
              <b style={{ color: '#374151' }}>Profile Summary:</b> {persona.persona_summary}
            </Text>
          </Box>
        )}
      </Box>

      {/* Accordion: Quick Resume / LinkedIn Text Import */}
      <Accordion allowToggle mb={6}>
        <AccordionItem
          className="arcade-card"
          bg="white"
          border="1px solid" borderColor="gray.200"
          boxShadow="xs"
        >
          <h2>
            <AccordionButton py={3} px={5} _hover={{ bg: 'rgba(37, 99, 235, 0.08)' }}>
              <Box as="span" flex="1" textAlign="left">
                <HStack spacing={2.5}>
                  <FiFileText color="#374151" />
                  <Text fontSize="xs" color="#111827">
                    Quick Resume / LinkedIn Text Importer
                  </Text>
                  <Badge bg="#2563EB" color="#FFFFFF" fontSize="xs">
                    INSTANT PARSE
                  </Badge>
                </HStack>
              </Box>
              <AccordionIcon color="#374151" />
            </AccordionButton>
          </h2>
          <AccordionPanel pb={4} px={5}>
            <Text fontSize="xs" color="gray.700" mb={2}>
              Paste your raw resume text or LinkedIn profile summary. The parser extracts identity, contact links, headline, and technical ability tags automatically.
            </Text>
            <Textarea
              placeholder="Paste raw resume text, education, skills, and past accomplishments here..."
              value={resumeText}
              onChange={(e) => setResumeText(e.target.value)}
              rows={4}
              fontSize="xs"
              bg="gray.50"
              border="1px solid" borderColor="gray.200"
              color="#111827"
              mb={3}
            />
            <Button
              size="sm"
              className="arcade-btn"
              leftIcon={<FiZap />}
              onClick={handleParseResume}
              isLoading={parsing}
            >
              Parse & Auto-Fill Profile
            </Button>
          </AccordionPanel>
        </AccordionItem>
      </Accordion>

      {/* Main Tabs for Profile Sections */}
      <Tabs variant="enclosed">
        <TabList borderColor="rgba(37, 99, 235, 0.08)" mb={4}>
          <Tab
            fontSize="xs"
            color="#4B5563"
            _selected={{ color: '#FFFFFF', bg: '#2563EB', borderColor: '#2563EB' }}
          >
            01. Identity & Goals
          </Tab>
          <Tab
            fontSize="xs"
            color="#4B5563"
            _selected={{ color: '#FFFFFF', bg: '#2563EB', borderColor: '#2563EB' }}
          >
            02. Skills Matrix
          </Tab>
          <Tab
            fontSize="xs"
            color="#4B5563"
            _selected={{ color: '#FFFFFF', bg: '#2563EB', borderColor: '#2563EB' }}
          >
            03. Work Experience
          </Tab>
        </TabList>

        <TabPanels>
          {/* TAB 1: Identity & Company Goals */}
          <TabPanel px={0}>
            <SimpleGrid columns={{ base: 1, md: 2 }} spacing={6}>
              <Box
                className="arcade-card"
                p={5}
                bg="white"
                border="1px solid" borderColor="gray.200"
                boxShadow="xs"
              >
                <Text fontSize="xs" color="#374151" mb={4}>
                  Candidate IDENTITY & COMMS
                </Text>
                <VStack spacing={3.5} align="stretch">
                  <FormControl>
                    <FormLabel fontSize="xs" color="gray.700" mb={1}>Candidate NAME</FormLabel>
                    <Input
                      size="sm"
                      value={profile.name || ''}
                      onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                      bg="gray.50"
                      border="1px solid" borderColor="gray.200"
                      color="#111827"
                    />
                  </FormControl>

                  <FormControl>
                    <FormLabel fontSize="xs" color="gray.700" mb={1}>CLASS / TITLE</FormLabel>
                    <Input
                      size="sm"
                      value={profile.title || ''}
                      onChange={(e) => setProfile({ ...profile, title: e.target.value })}
                      bg="gray.50"
                      border="1px solid" borderColor="gray.200"
                      color="#111827"
                    />
                  </FormControl>

                  <SimpleGrid columns={2} spacing={3}>
                    <FormControl>
                      <FormLabel fontSize="xs" color="gray.700" mb={1}>EMAIL ADDRESS</FormLabel>
                      <Input
                        size="sm"
                        value={profile.email || ''}
                        onChange={(e) => setProfile({ ...profile, email: e.target.value })}
                        bg="gray.50"
                        border="1px solid" borderColor="gray.200"
                        color="#111827"
                      />
                    </FormControl>
                    <FormControl>
                      <FormLabel fontSize="xs" color="gray.700" mb={1}>COMM PHONE</FormLabel>
                      <Input
                        size="sm"
                        value={profile.phone || ''}
                        onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
                        bg="gray.50"
                        border="1px solid" borderColor="gray.200"
                        color="#111827"
                      />
                    </FormControl>
                  </SimpleGrid>

                  <FormControl>
                    <FormLabel fontSize="xs" color="gray.700" mb={1}>BASE REALM (CITY, REGION)</FormLabel>
                    <Input
                      size="sm"
                      value={profile.location || ''}
                      onChange={(e) => setProfile({ ...profile, location: e.target.value })}
                      bg="gray.50"
                      border="1px solid" borderColor="gray.200"
                      color="#111827"
                    />
                  </FormControl>

                  <SimpleGrid columns={3} spacing={3}>
                    <FormControl>
                      <FormLabel fontSize="xs" color="gray.700" mb={1}>LINKEDIN</FormLabel>
                      <Input
                        size="sm"
                        value={profile.linkedin || ''}
                        onChange={(e) => setProfile({ ...profile, linkedin: e.target.value })}
                        bg="gray.50"
                        border="1px solid" borderColor="gray.200"
                        color="#111827"
                      />
                    </FormControl>
                    <FormControl>
                      <FormLabel fontSize="xs" color="gray.700" mb={1}>GITHUB</FormLabel>
                      <Input
                        size="sm"
                        value={profile.github || ''}
                        onChange={(e) => setProfile({ ...profile, github: e.target.value })}
                        bg="gray.50"
                        border="1px solid" borderColor="gray.200"
                        color="#111827"
                      />
                    </FormControl>
                    <FormControl>
                      <FormLabel fontSize="xs" color="gray.700" mb={1}>PORTFOLIO</FormLabel>
                      <Input
                        size="sm"
                        value={profile.portfolio || ''}
                        onChange={(e) => setProfile({ ...profile, portfolio: e.target.value })}
                        bg="gray.50"
                        border="1px solid" borderColor="gray.200"
                        color="#111827"
                      />
                    </FormControl>
                  </SimpleGrid>
                </VStack>
              </Box>

              {/* Career Goals & Executive Summary */}
              <Box
                className="arcade-card"
                p={5}
                bg="white"
                border="1px solid" borderColor="gray.200"
                boxShadow="xs"
              >
                <Text fontSize="xs" color="#374151" mb={4}>
                  TARGET Jobs & REALM BOUNDARIES
                </Text>
                <VStack spacing={3.5} align="stretch">
                  <FormControl>
                    <FormLabel fontSize="xs" color="gray.700" mb={1}>TARGET Job TITLES</FormLabel>
                    <Input
                      size="sm"
                      value={Array.isArray(profile.target_roles) ? profile.target_roles.join(', ') : profile.target_roles || ''}
                      onChange={(e) => setProfile({ ...profile, target_roles: e.target.value.split(',').map((s) => s.trim()) })}
                      bg="gray.50"
                      border="1px solid" borderColor="gray.200"
                      color="#111827"
                    />
                  </FormControl>

                  <SimpleGrid columns={2} spacing={3}>
                    <FormControl>
                      <FormLabel fontSize="xs" color="gray.700" mb={1}>TARGET REALMS / CITIES</FormLabel>
                      <Input
                        size="sm"
                        value={profile.target_locations || ''}
                        onChange={(e) => setProfile({ ...profile, target_locations: e.target.value })}
                        bg="gray.50"
                        border="1px solid" borderColor="gray.200"
                        color="#111827"
                      />
                    </FormControl>

                    <FormControl>
                      <FormLabel fontSize="xs" color="gray.700" mb={1}>TARGET SENIORITY LEVEL</FormLabel>
                      <Select
                        size="sm"
                        value={profile.target_seniority || 'SDE-1 / 0-3 Years / Mid-Level (₹9 LPA+)'}
                        onChange={(e) => setProfile({ ...profile, target_seniority: e.target.value })}
                        bg="gray.50"
                        border="1px solid" borderColor="gray.200"
                        color="#111827"
                      >
                        <option value="Associate / Junior">Junior (0-2 YOE)</option>
                        <option value="SDE-1 / 0-3 Years / Mid-Level (₹9 LPA+)">SDE-1 / Mid-Level (₹9 LPA+)</option>
                        <option value="Senior / Staff">Senior / Staff (5-10 YOE)</option>
                        <option value="Principal / Architect">Principal / Architect (10+ YOE)</option>
                      </Select>
                    </FormControl>
                  </SimpleGrid>

                  <FormControl>
                    <FormLabel fontSize="xs" color="gray.700" mb={1}>EXECUTIVE BIO / LORE</FormLabel>
                    <Textarea
                      rows={4}
                      fontSize="xs"
                      value={profile.summary || ''}
                      onChange={(e) => setProfile({ ...profile, summary: e.target.value })}
                      bg="gray.50"
                      border="1px solid" borderColor="gray.200"
                      color="#111827"
                    />
                  </FormControl>
                </VStack>
              </Box>
            </SimpleGrid>

            {/* Optional Verified Declarations for Browser Auto-Fill */}
            <Box
              className="arcade-card"
              mt={6}
              p={5}
              bg="white"
              border="1px solid" borderColor="gray.200"
              boxShadow="xs"
            >
              <Text fontSize="xs" fontWeight="600" color="#111827" mb={1}>
                Application Declarations (Used by Browser Auto-Fill)
              </Text>
              <Text fontSize="xs" color="#4B5563" mb={4}>
                Only answers you explicitly save here will be used for work authorization, sponsorship, notice period, and screening questions. Blank fields are never fabricated.
              </Text>
              <SimpleGrid columns={{ base: 1, md: 3 }} spacing={4}>
                <FormControl>
                  <FormLabel fontSize="xs" color="gray.700" mb={1}>Authorized to Work in Target Country?</FormLabel>
                  <Select
                    size="sm"
                    value={profile.work_authorization?.authorized || ''}
                    onChange={(e) => setProfile({
                      ...profile,
                      work_authorization: { ...(profile.work_authorization || {}), authorized: e.target.value },
                    })}
                    bg="white"
                    border="1px solid" borderColor="gray.200"
                  >
                    <option value="">Ask me on form</option>
                    <option value="Yes">Yes</option>
                    <option value="No">No</option>
                  </Select>
                </FormControl>
                <FormControl>
                  <FormLabel fontSize="xs" color="gray.700" mb={1}>Require Visa Sponsorship?</FormLabel>
                  <Select
                    size="sm"
                    value={profile.work_authorization?.sponsorship || ''}
                    onChange={(e) => setProfile({
                      ...profile,
                      work_authorization: { ...(profile.work_authorization || {}), sponsorship: e.target.value },
                    })}
                    bg="white"
                    border="1px solid" borderColor="gray.200"
                  >
                    <option value="">Ask me on form</option>
                    <option value="No">No</option>
                    <option value="Yes">Yes</option>
                  </Select>
                </FormControl>
                <FormControl>
                  <FormLabel fontSize="xs" color="gray.700" mb={1}>Notice Period</FormLabel>
                  <Input
                    size="sm"
                    placeholder="e.g. Immediate / 30 days"
                    value={profile.work_authorization?.notice_period || ''}
                    onChange={(e) => setProfile({
                      ...profile,
                      work_authorization: { ...(profile.work_authorization || {}), notice_period: e.target.value },
                    })}
                    bg="white"
                    border="1px solid" borderColor="gray.200"
                  />
                </FormControl>
                <FormControl>
                  <FormLabel fontSize="xs" color="gray.700" mb={1}>Relocation</FormLabel>
                  <Input
                    size="sm"
                    placeholder="e.g. Open to relocate (Bengaluru / Germany)"
                    value={profile.relocation || ''}
                    onChange={(e) => setProfile({ ...profile, relocation: e.target.value })}
                    bg="white"
                    border="1px solid" borderColor="gray.200"
                  />
                </FormControl>
                <FormControl>
                  <FormLabel fontSize="xs" color="gray.700" mb={1}>Salary Expectation (Exact)</FormLabel>
                  <Input
                    size="sm"
                    placeholder="e.g. 9 LPA (leave blank to ask on form)"
                    value={profile.salary_expectation || ''}
                    onChange={(e) => setProfile({ ...profile, salary_expectation: e.target.value })}
                    bg="white"
                    border="1px solid" borderColor="gray.200"
                  />
                </FormControl>
                <FormControl>
                  <FormLabel fontSize="xs" color="gray.700" mb={1}>Open to Shift Flexibility?</FormLabel>
                  <Select
                    size="sm"
                    value={profile.work_authorization?.shift_flexibility || ''}
                    onChange={(e) => setProfile({
                      ...profile,
                      work_authorization: { ...(profile.work_authorization || {}), shift_flexibility: e.target.value },
                    })}
                    bg="white"
                    border="1px solid" borderColor="gray.200"
                  >
                    <option value="">Ask me on form</option>
                    <option value="Yes">Yes</option>
                    <option value="No">No</option>
                  </Select>
                </FormControl>
              </SimpleGrid>
            </Box>
          </TabPanel>

          {/* TAB 2: Categorized Skills Matrix */}
          <TabPanel px={0}>
            <SimpleGrid columns={{ base: 1, md: 2 }} spacing={6}>
              {['Languages', 'Frameworks & Libraries', 'Cloud & DevOps', 'Databases & Tools'].map((category) => {
                const skillsList = profile.skills?.[category] || []
                return (
                  <Box
                    key={category}
                    className="arcade-card"
                    p={5}
                    bg="white"
                    border="1px solid" borderColor="gray.200"
                    boxShadow="xs"
                  >
                    <Flex justify="space-between" align="center" mb={3}>
                      <Text fontSize="xs" color="#374151">
                        {category}
                      </Text>
                      <Badge bg="#2563EB" color="#FFFFFF" fontSize="xs" px={2}>
                        {skillsList.length} ABILITIES
                      </Badge>
                    </Flex>

                    {/* Add new skill inline */}
                    <HStack mb={3}>
                      <Input
                        size="xs"
                        placeholder={`Add ${category}...`}
                        value={newSkillInput[category] || ''}
                        onChange={(e) => setNewSkillInput({ ...newSkillInput, [category]: e.target.value })}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault()
                            handleAddSkill(category)
                          }
                        }}
                        bg="gray.50"
                        border="1px solid" borderColor="gray.200"
                        color="#111827"
                      />
                      <Button
                        size="xs"
                        className="arcade-btn"
                        onClick={() => handleAddSkill(category)}
                        px={3}
                      >
                        + ADD
                      </Button>
                    </HStack>

                    {/* Skill tags */}
                    <Flex wrap="wrap" gap={2}>
                      {skillsList.map((skill, sIdx) => (
                        <Badge
                          key={sIdx}
                          fontSize="xs"
                          px={2}
                          py={1}
                          bg="rgba(37, 99, 235, 0.08)"
                          color="#111827"
                          border="1px solid #2563EB"
                          boxShadow="xs"
                        >
                          {skill}{' '}
                          <span
                            style={{ cursor: 'pointer', color: '#2563EB', marginLeft: '4px' }}
                            onClick={() => handleRemoveSkill(category, skill)}
                          >
                            ×
                          </span>
                        </Badge>
                      ))}
                      {skillsList.length === 0 && (
                        <Text fontSize="xs" color="#4B5563" fontStyle="italic">
                          No skills in this category.
                        </Text>
                      )}
                    </Flex>
                  </Box>
                )
              })}
            </SimpleGrid>
          </TabPanel>

          {/* TAB 3: Work Experience & Projects */}
          <TabPanel px={0}>
            <Box mb={4} textAlign="right">
              <Button
                size="xs"
                className="arcade-btn-orange"
                leftIcon={<FiPlus />}
                onClick={handleAddExperience}
              >
                + Add Experience
              </Button>
            </Box>

            <VStack spacing={4} align="stretch">
              {(profile.experience || []).map((exp, expIdx) => (
                <Box
                  key={expIdx}
                  className="arcade-card"
                  p={4}
                  bg="white"
                  border="1px solid" borderColor="gray.200"
                  boxShadow="xs"
                >
                  <Flex justify="space-between" align="center" mb={3}>
                    <HStack spacing={2}>
                      <FiBriefcase color="#374151" />
                      <Text fontSize="xs" color="#111827">
                        {exp.role || 'Role'} @ {exp.company || 'Company'}
                      </Text>
                    </HStack>
                    <IconButton
                      size="xs"
                      bg="transparent"
                      color="#2563EB"
                      _hover={{ bg: 'rgba(37, 99, 235, 0.08)' }}
                      icon={<FiTrash2 />}
                      onClick={() => handleRemoveExperience(expIdx)}
                      aria-label="Remove role"
                    />
                  </Flex>

                  <SimpleGrid columns={{ base: 1, md: 4 }} spacing={3} mb={3}>
                    <FormControl>
                      <FormLabel fontSize="xs" color="gray.700" mb={1}>Company / COMPANY</FormLabel>
                      <Input
                        size="xs"
                        value={exp.company || ''}
                        onChange={(e) => handleUpdateExperience(expIdx, 'company', e.target.value)}
                        bg="gray.50"
                        border="1px solid rgba(37, 99, 235, 0.08)"
                        color="#111827"
                      />
                    </FormControl>
                    <FormControl>
                      <FormLabel fontSize="xs" color="gray.700" mb={1}>ROLE TITLE</FormLabel>
                      <Input
                        size="xs"
                        value={exp.role || ''}
                        onChange={(e) => handleUpdateExperience(expIdx, 'role', e.target.value)}
                        bg="gray.50"
                        border="1px solid rgba(37, 99, 235, 0.08)"
                        color="#111827"
                      />
                    </FormControl>
                    <FormControl>
                      <FormLabel fontSize="xs" color="gray.700" mb={1}>DATES</FormLabel>
                      <Input
                        size="xs"
                        value={exp.dates || ''}
                        onChange={(e) => handleUpdateExperience(expIdx, 'dates', e.target.value)}
                        bg="gray.50"
                        border="1px solid rgba(37, 99, 235, 0.08)"
                        color="#111827"
                      />
                    </FormControl>
                    <FormControl>
                      <FormLabel fontSize="xs" color="gray.700" mb={1}>REALM / LOCATION</FormLabel>
                      <Input
                        size="xs"
                        value={exp.location || ''}
                        onChange={(e) => handleUpdateExperience(expIdx, 'location', e.target.value)}
                        bg="gray.50"
                        border="1px solid rgba(37, 99, 235, 0.08)"
                        color="#111827"
                      />
                    </FormControl>
                  </SimpleGrid>

                  <FormControl>
                    <FormLabel fontSize="xs" color="gray.700" mb={1}>Job HIGHLIGHTS (STAR FORMULA)</FormLabel>
                    <Textarea
                      size="xs"
                      rows={3}
                      value={(exp.bullets || []).join('\n')}
                      onChange={(e) => handleUpdateExperience(expIdx, 'bullets', e.target.value.split('\n'))}
                      bg="gray.50"
                      border="1px solid rgba(37, 99, 235, 0.08)"
                      color="#111827"
                    />
                  </FormControl>
                </Box>
              ))}

              {(profile.experience || []).length === 0 && (
                <Box className="arcade-card" textAlign="center" py={8} p={4} border="2px dashed rgba(37, 99, 235, 0.08)">
                  <Text fontSize="xs" color="#4B5563">No work experience listed yet.</Text>
                  <Button size="xs" className="arcade-btn" mt={2} onClick={handleAddExperience}>Add your first role</Button>
                </Box>
              )}
            </VStack>
          </TabPanel>
        </TabPanels>
      </Tabs>
    </Box>
  )
}
