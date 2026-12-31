import React, { useState } from 'react'
import {
  Box,
  Flex,
  Grid,
  Heading,
  Text,
  Button,
  Input,
  Textarea,
  Select,
  VStack,
  HStack,
  Badge,
  Tabs,
  TabList,
  TabPanels,
  Tab,
  TabPanel,
  useToast,
  FormControl,
  FormLabel,
} from '@chakra-ui/react'
import {
  FiMail,
  FiZap,
  FiDownload,
  FiExternalLink,
  FiCopy,
} from 'react-icons/fi'
import { api } from '../api'

export default function CoverLetterStudio({ jobs = [], profile = {}, initialJob = null }) {
  const toast = useToast()
  
  // Selection & Inputs
  const [selectedJobId, setSelectedJobId] = useState(initialJob?.id || '')
  const [company, setCompany] = useState(initialJob?.company || 'Amazon')
  const [role, setRole] = useState(initialJob?.title || 'SDE-1, Software Development Engineer')
  const [location, setLocation] = useState(initialJob?.location || 'Bengaluru, Karnataka, India')
  const [recipientName, setRecipientName] = useState('Engineering Hiring Team')
  const [recipientTitle, setRecipientTitle] = useState('Technical Talent Acquisition & Engineering Leadership')
  const [jobDescription, setJobDescription] = useState(initialJob?.description || '')

  React.useEffect(() => {
    if (initialJob) {
      if (initialJob.id) setSelectedJobId(initialJob.id)
      if (initialJob.company) setCompany(initialJob.company)
      if (initialJob.title) setRole(initialJob.title)
      if (initialJob.location) setLocation(initialJob.location)
      if (initialJob.description) setJobDescription(initialJob.description)
    }
  }, [initialJob])

  // Paragraphs
  const [opening, setOpening] = useState('')
  const [coreExperience, setCoreExperience] = useState('')
  const [valuesAndImpact, setValuesAndImpact] = useState('')
  const [closing, setClosing] = useState('')

  // Outputs
  const [latexCode, setLatexCode] = useState('')
  const [lastTexFilename, setLastTexFilename] = useState('CoverLetter_Tailored.tex')
  const [lastPdfFilename, setLastPdfFilename] = useState(null)
  const [overleafUrl, setOverleafUrl] = useState('')
  const [plainText, setPlainText] = useState('')

  // JD URL & Validation State
  const [jdUrl, setJdUrl] = useState('')
  const [loadingJdUrl, setLoadingJdUrl] = useState(false)
  const [urlValidation, setUrlValidation] = useState(null)
  const [compilingPdf, setCompilingPdf] = useState(false)

  // State
  const [generating, setGenerating] = useState(false)

  const handleFetchJdUrl = async () => {
    if (!jdUrl.trim()) {
      toast({ title: 'Please enter a Job URL', status: 'warning', duration: 2500 })
      return
    }
    setLoadingJdUrl(true)
    setUrlValidation(null)
    try {
      const res = await api.validateJobUrl(jdUrl.trim())
      setUrlValidation(res)
      if (res.success && res.is_valid_job) {
        if (res.company) setCompany(res.company)
        if (res.title) setRole(res.title)
        if (res.description) setJobDescription(res.description)
        toast({
          title: '✓ Active Job Posting Verified!',
          description: `Loaded structured JD for ${res.title || 'Role'} at ${res.company || 'Company'}.`,
          status: 'success',
          duration: 3500
        })
      } else {
        toast({
          title: 'Job Validation Notice',
          description: res.error || 'This URL may be expired, closed, or a search page.',
          status: 'warning',
          duration: 4500
        })
      }
    } catch (err) {
      toast({ title: 'Fetch Error', description: err.message, status: 'error' })
    } finally {
      setLoadingJdUrl(false)
    }
  }

  const handleCompilePdf = async () => {
    if (!latexCode) return
    setCompilingPdf(true)
    try {
      const targetPdf = lastTexFilename.replace('.tex', '.pdf')
      const res = await api.compileLatex({
        latex_code: latexCode,
        filename: targetPdf
      })
      if (res.success && res.result?.pdf_compiled) {
        setLastPdfFilename(res.result.pdf_filename || targetPdf)
        toast({
          title: 'PDF Compiled Successfully! 📄',
          description: `Generated via ${res.result.compiler_source || 'LaTeX Engine'}.`,
          status: 'success',
          duration: 3000
        })
      } else {
        toast({
          title: 'PDF Compilation Notice',
          description: res.result?.error || 'LaTeX compiler timed out. You can open in Overleaf.',
          status: 'warning',
          duration: 4000
        })
      }
    } catch (err) {
      toast({ title: 'Compilation failed', description: err.message, status: 'error' })
    } finally {
      setCompilingPdf(false)
    }
  }

  // Populate when job selector changes
  const handleJobSelect = (e) => {
    const jid = e.target.value
    setSelectedJobId(jid)
    if (!jid) return
    const j = jobs.find((job) => job.id === jid)
    if (j) {
      setCompany(j.company || '')
      setRole(j.title || '')
      setLocation(j.location || 'Bengaluru, Karnataka, India')
      setJobDescription(j.description || '')
    }
  }

  // Generate / Tailor with AI
  const handleGenerateCoverLetter = async () => {
    setGenerating(true)
    try {
      const payload = {
        job_data: {
          company,
          title: role,
          location,
          description: jobDescription,
        },
        recipient_info: {
          name: recipientName,
          title: recipientTitle,
        },
        paragraphs: opening ? {
          opening,
          core_experience: coreExperience,
          values_and_impact: valuesAndImpact,
          closing,
        } : null,
      }

      const res = await api.generateCoverLetter(payload)
      if (res.success && res.result) {
        const r = res.result
        setLatexCode(r.latex_code || '')
        setLastTexFilename(r.tex_filename || 'CoverLetter_Tailored.tex')
        setLastPdfFilename(r.pdf_compiled ? r.tex_filename.replace('.tex', '.pdf') : null)
        setOverleafUrl(r.overleaf_url || '')
        setPlainText(r.plain_text || '')

        if (r.paragraphs) {
          setOpening(r.paragraphs.opening || '')
          setCoreExperience(r.paragraphs.core_experience || '')
          setValuesAndImpact(r.paragraphs.values_and_impact || '')
          setClosing(r.paragraphs.closing || '')
        }

        toast({
          title: 'TRANSMISSION SCROLL CRAFTED!',
          description: `Ready in LaTeX format (${r.tex_filename}).`,
          status: 'success',
          duration: 3500,
          isClosable: true,
        })
      } else {
        toast({
          title: 'Generation Failed',
          description: res.error || 'Failed to generate cover letter.',
          status: 'error',
          duration: 4000,
        })
      }
    } catch (err) {
      toast({
        title: 'Error',
        description: err.message,
        status: 'error',
        duration: 4000,
      })
    } finally {
      setGenerating(false)
    }
  }

  const handleCopyText = (text, label) => {
    if (!text) return
    navigator.clipboard.writeText(text)
    toast({
      title: `${label} Copied!`,
      status: 'success',
      duration: 2000,
    })
  }

  return (
    <Box maxW="1500px" mx="auto" py={2}>
      {/* Header Banner */}
      <Box
        className="arcade-card"
        mb={6}
        p={5}
        bg="white"
        border="1px solid" borderColor="gray.200"
        boxShadow="xs"
      >
        <Flex justify="space-between" align={{ base: 'start', md: 'center' }} wrap="wrap" gap={4}>
          <Box>
            <HStack spacing={2.5}>
              <Text fontSize="md" color="#111827">
                ✉️ TRANSMISSION CRAFTER // 4-PARAGRAPH COVER LETTER FORGE
              </Text>
              <Badge bg="#2563EB" color="#FFFFFF" fontSize="xs" px={2} py={0.5}>
                STAR FORMULA
              </Badge>
            </HStack>
            <Text fontSize="xs" color="gray.700" mt={1}>
              Synthesize high-impact, non-cliché engineering cover letters in pure LaTeX matching the target company's culture and architectural scope.
            </Text>
          </Box>

          <HStack spacing={3}>
            <Button
              className="arcade-btn-orange"
              size="md"
              leftIcon={<FiZap />}
              isLoading={generating}
              loadingText="Tailoring with Qwen..."
              onClick={handleGenerateCoverLetter}
            >
              CRAFT TRANSMISSION 🚀
            </Button>
          </HStack>
        </Flex>
      </Box>

      {/* 2 Column Studio Layout */}
      <Grid templateColumns={{ base: '1fr', lg: 'minmax(320px, 420px) 1fr' }} gap={5}>
        {/* Left: Configuration & Paragraph Tuning */}
        <VStack spacing={5} align="stretch">
          {/* Target Opportunity */}
          <Box
            className="arcade-card"
            p={5}
            bg="white"
            border="1px solid" borderColor="gray.200"
            boxShadow="xs"
          >
            <Text fontSize="xs" color="#374151" mb={3}>
              🎯 TARGET Job TARGET
            </Text>
            
            <VStack spacing={3} align="stretch">
              {/* Direct JD URL Fetcher */}
              <FormControl>
                <FormLabel fontSize="xs" color="#374151" mb={1}>
                  ⚡ LOAD DIRECT FROM JD URL (MCP / LIVE VACANCY)
                </FormLabel>
                <Input
                  size="sm"
                  value={jdUrl}
                  onChange={(e) => setJdUrl(e.target.value)}
                  placeholder="Paste Job URL (LinkedIn, Indeed, Lever, Greenhouse, Workday, Company)..."
                  bg="gray.50"
                  border="2px solid rgba(37, 99, 235, 0.08)"
                  _focus={{ borderColor: '#2563EB', boxShadow: '2px 2px 0px #374151' }}
                  color="#111827"
                />
                <Button
                  mt={2}
                  w="full"
                  size="xs"
                  className="arcade-btn-orange"
                  leftIcon={<FiZap />}
                  isLoading={loadingJdUrl}
                  loadingText="Validating & Extracting JD..."
                  onClick={handleFetchJdUrl}
                >
                  VALIDATE & LOAD JD URL
                </Button>
              </FormControl>

              {/* Validation Status Banner */}
              {urlValidation && (
                <Box
                  p={2.5}
                  bg={urlValidation.is_valid_job ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)'}
                  border={`1px solid ${urlValidation.is_valid_job ? '#10B981' : '#EF4444'}`}
                  borderRadius="sm"
                >
                  <HStack spacing={2} mb={1}>
                    <Badge
                      fontSize="xs"
                      bg={urlValidation.is_valid_job ? '#10B981' : '#EF4444'}
                      color="#111827"
                    >
                      {urlValidation.is_valid_job ? '✓ VERIFIED ACTIVE VACANCY' : '⚠️ INVALID / CLOSED'}
                    </Badge>
                  </HStack>
                  <Text fontSize="xs" color="#111827">
                    {urlValidation.is_valid_job
                      ? `Role: ${urlValidation.title || 'Role'} @ ${urlValidation.company || 'Company'} (${urlValidation.word_count || 300} words extracted)`
                      : (urlValidation.error || 'Job not verified')}
                  </Text>
                </Box>
              )}

              <Box my={1} borderTop="1px dashed rgba(37, 99, 235, 0.08)" pt={2}>
                <FormControl>
                  <FormLabel fontSize="xs" color="gray.700" mb={1}>OR SELECT TRACKED Job (AUTO-FILL)</FormLabel>
                  <Select
                    size="sm"
                    value={selectedJobId}
                    onChange={handleJobSelect}
                    bg="gray.50"
                    border="1px solid" borderColor="gray.200"
                    color="#111827"
                  >
                    <option value="">-- Choose from Tracked Pipeline --</option>
                    {jobs.map((j) => (
                      <option key={j.id} value={j.id}>
                        {j.title} @ {j.company} ({j.match_score || 75}% Match)
                      </option>
                    ))}
                  </Select>
                </FormControl>
              </Box>

              <HStack spacing={3}>
                <FormControl isRequired>
                  <FormLabel fontSize="xs" color="gray.700" mb={1}>Company NAME</FormLabel>
                  <Input
                    size="sm"
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    placeholder="e.g. Amazon, PhonePe"
                    bg="gray.50"
                    border="1px solid" borderColor="gray.200"
                    color="#111827"
                  />
                </FormControl>
                <FormControl isRequired>
                  <FormLabel fontSize="xs" color="gray.700" mb={1}>ROLE TITLE</FormLabel>
                  <Input
                    size="sm"
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    placeholder="e.g. SDE-1, Backend"
                    bg="gray.50"
                    border="1px solid" borderColor="gray.200"
                    color="#111827"
                  />
                </FormControl>
              </HStack>

              <FormControl>
                <FormLabel fontSize="xs" color="gray.700" mb={1}>REALM / LOCATION</FormLabel>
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

              <FormControl>
                <FormLabel fontSize="xs" color="gray.700" mb={1}>JD SNIPPET CONTEXT</FormLabel>
                <Textarea
                  size="sm"
                  rows={3}
                  value={jobDescription}
                  onChange={(e) => setJobDescription(e.target.value)}
                  placeholder="Paste key responsibilities or tech stack..."
                  bg="gray.50"
                  border="1px solid" borderColor="gray.200"
                  color="#111827"
                />
              </FormControl>
            </VStack>
          </Box>

          {/* Addressee Info */}
          <Box
            className="arcade-card"
            p={5}
            bg="white"
            border="1px solid" borderColor="gray.200"
            boxShadow="xs"
          >
            <Text fontSize="xs" color="#374151" mb={3}>
              👤 ADDRESSEE & Company LEADERSHIP
            </Text>
            
            <VStack spacing={3} align="stretch">
              <FormControl>
                <FormLabel fontSize="xs" color="gray.700" mb={1}>RECIPIENT NAME / SALUTATION</FormLabel>
                <Input
                  size="sm"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder="e.g. Engineering Leadership, Hiring Team"
                  bg="gray.50"
                  border="1px solid" borderColor="gray.200"
                  color="#111827"
                />
              </FormControl>

              <FormControl>
                <FormLabel fontSize="xs" color="gray.700" mb={1}>RECIPIENT TITLE / DEPT</FormLabel>
                <Input
                  size="sm"
                  value={recipientTitle}
                  onChange={(e) => setRecipientTitle(e.target.value)}
                  placeholder="e.g. Engineering Leadership & Talent Team"
                  bg="gray.50"
                  border="1px solid" borderColor="gray.200"
                  color="#111827"
                />
              </FormControl>
            </VStack>
          </Box>

          {/* Paragraph Tune */}
          <Box
            className="arcade-card"
            p={5}
            bg="white"
            border="1px solid" borderColor="gray.200"
            boxShadow="xs"
          >
            <Text fontSize="xs" color="#374151" mb={3}>
              ✍️ 4-PARAGRAPH BLUEPRINT
            </Text>

            <VStack spacing={3} align="stretch">
              <Box>
                <Text fontSize="xs" color="#374151" mb={1}>1. OPENING HOOK & MOTIVATION</Text>
                <Textarea size="xs" rows={3} value={opening} onChange={(e) => setOpening(e.target.value)} bg="gray.50" border="1px solid rgba(37, 99, 235, 0.08)" color="#111827" />
              </Box>
              <Box>
                <Text fontSize="xs" color="#374151" mb={1}>2. TECHNICAL ACCOMPLISHMENTS (STAR)</Text>
                <Textarea size="xs" rows={3} value={coreExperience} onChange={(e) => setCoreExperience(e.target.value)} bg="gray.50" border="1px solid rgba(37, 99, 235, 0.08)" color="#111827" />
              </Box>
              <Box>
                <Text fontSize="xs" color="#374151" mb={1}>3. CULTURAL FIT & PROBLEM SOLVING</Text>
                <Textarea size="xs" rows={3} value={valuesAndImpact} onChange={(e) => setValuesAndImpact(e.target.value)} bg="gray.50" border="1px solid rgba(37, 99, 235, 0.08)" color="#111827" />
              </Box>
              <Box>
                <Text fontSize="xs" color="#374151" mb={1}>4. CLOSING & CALL TO ACTION</Text>
                <Textarea size="xs" rows={2} value={closing} onChange={(e) => setClosing(e.target.value)} bg="gray.50" border="1px solid rgba(37, 99, 235, 0.08)" color="#111827" />
              </Box>
            </VStack>
          </Box>
        </VStack>

        {/* Right: Live Preview & LaTeX Studio Tabs */}
        <Box>
          <Box
            className="arcade-card"
            p={0}
            bg="white"
            border="1px solid" borderColor="gray.200"
            boxShadow="xs"
            minH="700px"
          >
            <Tabs variant="enclosed">
              <Flex justify="space-between" align="center" px={4} pt={3} borderBottom="2px solid #2563EB" wrap="wrap" gap={2}>
                <TabList borderBottom="none">
                  <Tab fontSize="xs" _selected={{ color: '#111827', bg: '#2563EB' }}>📄 PREVIEW</Tab>
                  <Tab fontSize="xs" _selected={{ color: '#111827', bg: '#2563EB' }}>⚡ LATEX (.TEX)</Tab>
                  <Tab fontSize="xs" _selected={{ color: '#111827', bg: '#2563EB' }}>📋 PLAIN TEXT</Tab>
                </TabList>

                <HStack spacing={2} pb={2} wrap="wrap">
                  <Button
                    size="xs"
                    className="arcade-btn"
                    leftIcon={<FiCopy />}
                    onClick={() => handleCopyText(latexCode || plainText, 'Content')}
                  >
                    COPY
                  </Button>
                  <Button
                    as="a"
                    href={`/api/cover-letter/download/${encodeURIComponent(lastTexFilename)}`}
                    download
                    size="xs"
                    className="arcade-btn-yellow"
                    leftIcon={<FiDownload />}
                    isDisabled={!latexCode}
                  >
                    .TEX 💾
                  </Button>
                  <Button
                    size="xs"
                    className="arcade-btn-orange"
                    leftIcon={<FiZap />}
                    isLoading={compilingPdf}
                    loadingText="Compiling..."
                    onClick={handleCompilePdf}
                    title="Compile cover letter directly to PDF"
                    isDisabled={!latexCode}
                  >
                    COMPILE PDF ⚡
                  </Button>
                  {lastPdfFilename && (
                    <>
                      <Button
                        as="a"
                        href={`/api/cover-letter/download/${encodeURIComponent(lastPdfFilename)}`}
                        download
                        size="xs"
                        bg="#10B981"
                        color="#111827"
                        border="1px solid" borderColor="gray.200"
                        boxShadow="xs"
                        leftIcon={<FiDownload />}
                      >
                        DOWNLOAD PDF 📄
                      </Button>
                      <Button
                        as="a"
                        href={`/api/pdf/view/${encodeURIComponent(lastPdfFilename)}`}
                        target="_blank"
                        size="xs"
                        className="arcade-btn"
                        leftIcon={<FiExternalLink />}
                      >
                        VIEW PDF 👁️
                      </Button>
                    </>
                  )}
                  {overleafUrl && (
                    <Button
                      as="a"
                      href={overleafUrl}
                      target="_blank"
                      size="xs"
                      className="arcade-btn-orange"
                      leftIcon={<FiExternalLink />}
                    >
                      OVERLEAF ↗
                    </Button>
                  )}
                </HStack>
              </Flex>

              <TabPanels>
                {/* Formatted Letter Preview */}
                <TabPanel p={6}>
                  <Box
                    bg="gray.50"
                    color="#111827"
                    p={{ base: 6, md: 8 }}
                    border="1px solid" borderColor="gray.200"
                    fontSize="13.5px"
                    lineHeight="1.7"
                    minH="600px"
                  >
                    {/* Letterhead Header */}
                    <Box textAlign="center" borderBottom="2px dashed rgba(37, 99, 235, 0.08)" pb={4} mb={5}>
                      <Text fontSize="lg" color="#374151">
                        {profile?.name || 'Candidate Name'}
                      </Text>
                      <Text fontSize="xs" color="#4B5563" mt={1}>
                        {[profile?.phone, profile?.email, profile?.location].filter(Boolean).join(' • ') || 'Add contact details in Candidate Profile'}
                      </Text>
                      <Text fontSize="xs" color="#2563EB" mt={0.5}>
                        {[profile?.linkedin, profile?.github].filter(Boolean).join(' • ')}
                      </Text>
                    </Box>

                    {/* Recipient & Date */}
                    <Box mb={5} fontSize="xs" color="gray.700">
                      <Text fontWeight="600">Date: {new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}</Text>
                      <Text fontWeight="700" mt={2} color="#374151">To: {recipientName || 'Hiring Team'}</Text>
                      <Text>{recipientTitle || 'Technical Talent Acquisition & Engineering Leadership'}</Text>
                      <Text fontWeight="700">{company}</Text>
                      <Text>{location}</Text>
                    </Box>

                    {/* Salutation */}
                    <Text fontWeight="700" mb={3} color="#111827">
                      Dear {recipientName || `Hiring Team at ${company}`},
                    </Text>

                    {/* Body */}
                    <VStack spacing={4} align="stretch" textAlign="justify">
                      <Text>
                        {opening || (
                          <Text as="span" color="#4B5563" fontStyle="italic">
                            [Opening hook will appear here. Click 'Craft Transmission' above to generate with Qwen local model.]
                          </Text>
                        )}
                      </Text>
                      <Text>
                        {coreExperience || (
                          <Text as="span" color="#4B5563" fontStyle="italic">
                            [Core technical achievements and project metrics matching {company}'s tech stack...]
                          </Text>
                        )}
                      </Text>
                      <Text>
                        {valuesAndImpact || (
                          <Text as="span" color="#4B5563" fontStyle="italic">
                            [Culture, collaborative engineering problem solving, and enthusiasm for {company}...]
                          </Text>
                        )}
                      </Text>
                      <Text>
                        {closing || (
                          <Text as="span" color="#4B5563" fontStyle="italic">
                            [Professional closing call-to-action requesting an interview...]
                          </Text>
                        )}
                      </Text>
                    </VStack>

                    {/* Sign-off */}
                    <Box mt={6}>
                      <Text>Sincerely,</Text>
                      <Text fontSize="sm" color="#374151" mt={2}>{profile?.name || 'Candidate Name'}</Text>
                      <Text fontSize="xs" color="#4B5563">{profile?.title || 'Software Engineer'}</Text>
                    </Box>
                  </Box>
                </TabPanel>

                {/* LaTeX Source Tab */}
                <TabPanel p={4}>
                  <Textarea
                    value={latexCode || '% Click "Craft Transmission" above to compile ATS LaTeX code.'}
                    onChange={(e) => setLatexCode(e.target.value)}
                    className="font-mono"
                    fontSize="xs"
                    minH="580px"
                    bg="gray.50"
                    color="#2563EB"
                    border="1px solid" borderColor="gray.200"
                  />
                </TabPanel>

                {/* Plain Text Tab */}
                <TabPanel p={4}>
                  <Textarea
                    value={plainText || 'Plain text transmission will appear here.'}
                    onChange={(e) => setPlainText(e.target.value)}
                    fontSize="xs"
                    minH="580px"
                    bg="gray.50"
                    color="gray.200"
                    border="1px solid" borderColor="gray.200"
                  />
                </TabPanel>
              </TabPanels>
            </Tabs>
          </Box>
        </Box>
      </Grid>
    </Box>
  )
}
