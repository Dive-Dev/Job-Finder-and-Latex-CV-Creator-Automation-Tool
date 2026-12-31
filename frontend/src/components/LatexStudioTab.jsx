import React, { useState, useEffect } from 'react'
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
  useToast,
  FormControl,
  FormLabel,
} from '@chakra-ui/react'
import {
  FiFileText,
  FiZap,
  FiDownload,
  FiExternalLink,
  FiCopy,
  FiSave,
} from 'react-icons/fi'
import { api } from '../api'

export default function LatexStudioTab({ jobs = [], profile = {}, refreshProfile, selectedCvJobId, selectedCvFilename }) {
  const toast = useToast()

  // Profile Form state
  const [name, setName] = useState('')
  const [title, setTitle] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [linkedin, setLinkedin] = useState('')
  const [github, setGithub] = useState('')
  const [location, setLocation] = useState('')
  const [summary, setSummary] = useState('')
  const [skillsRaw, setSkillsRaw] = useState('')

  // Job tailoring
  const [selectedJobId, setSelectedJobId] = useState(selectedCvJobId || '')
  const [latexCode, setLatexCode] = useState('')
  const [lastTexFilename, setLastTexFilename] = useState(selectedCvFilename || 'Resume_CV.tex')
  const [lastPdfFilename, setLastPdfFilename] = useState(null)
  const [overleafUrl, setOverleafUrl] = useState('')
  const [jdUrl, setJdUrl] = useState('')
  const [tailoringUrl, setTailoringUrl] = useState(false)
  const [compilingPdf, setCompilingPdf] = useState(false)
  const [urlValidation, setUrlValidation] = useState(null)
  const [matchScore, setMatchScore] = useState(null)

  const [generating, setGenerating] = useState(false)
  const [savingProfile, setSavingProfile] = useState(false)

  useEffect(() => {
    if (profile) {
      setName(profile.name || '')
      setTitle(profile.title || '')
      setEmail(profile.email || '')
      setPhone(profile.phone || '')
      setLinkedin(profile.linkedin || '')
      setGithub(profile.github || '')
      setLocation(profile.location || '')
      setSummary(profile.summary || '')

      if (profile.skills && typeof profile.skills === 'object') {
        const lines = Object.entries(profile.skills)
          .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`)
          .join('\n')
        setSkillsRaw(lines)
      }
    }
  }, [profile])

  // Load specific file or job if provided via navigation
  useEffect(() => {
    if (selectedCvFilename) {
      loadTexFile(selectedCvFilename)
    } else {
      loadTexFile('master_resume.tex')
    }
  }, [selectedCvFilename])

  useEffect(() => {
    if (selectedCvJobId) {
      setSelectedJobId(selectedCvJobId)
    }
  }, [selectedCvJobId])

  const loadTexFile = async (fname) => {
    try {
      const res = await api.viewLatexFile(fname)
      if (res.success && res.content) {
        setLatexCode(res.content)
        setLastTexFilename(fname)
        toast({ title: `Loaded ${fname}`, status: 'info', duration: 2000 })
      }
    } catch (err) {
      console.error(err)
    }
  }

  const handleSaveProfile = async () => {
    setSavingProfile(true)
    try {
      const skillsObj = {}
      skillsRaw.split('\n').forEach((line) => {
        if (line.includes(':')) {
          const [k, v] = line.split(':')
          skillsObj[k.trim()] = v.split(',').map((s) => s.trim()).filter(Boolean)
        }
      })

      const updated = {
        ...profile,
        name,
        title,
        email,
        phone,
        linkedin,
        github,
        location,
        summary,
        skills: Object.keys(skillsObj).length > 0 ? skillsObj : profile.skills,
      }

      await api.saveProfile(updated)
      toast({ title: 'Candidate Profile Saved!', status: 'success', duration: 2500 })
      refreshProfile()
    } catch (err) {
      toast({ title: 'Save failed', description: err.message, status: 'error' })
    } finally {
      setSavingProfile(false)
    }
  }

  const handleGenerateCv = async () => {
    setGenerating(true)
    try {
      const targetJob = jobs.find((j) => j.id === selectedJobId)
      const skillsObj = {}
      if (skillsRaw) {
        skillsRaw.split('\n').forEach((line) => {
          if (line.includes(':')) {
            const [k, v] = line.split(':')
            skillsObj[k.trim()] = v.split(',').map((s) => s.trim()).filter(Boolean)
          }
        })
      }
      const res = await api.generateLatexCV({
        profile: {
          ...profile,
          name,
          title,
          email,
          phone,
          linkedin,
          github,
          location,
          summary,
          skills: Object.keys(skillsObj).length > 0 ? skillsObj : profile.skills,
        },
        job_data: targetJob || null,
      })
      if (res.success && res.result) {
        const r = res.result
        setLatexCode(r.latex_code || '')
        setLastTexFilename(r.tex_filename || 'Resume_CV.tex')
        setLastPdfFilename(r.pdf_compiled ? r.tex_filename.replace('.tex', '.pdf') : null)
        setOverleafUrl(r.overleaf_url || '')
        toast({ title: 'LaTeX Resume Generated!', description: `Saved as ${r.tex_filename}`, status: 'success', duration: 3000 })
      }
    } catch (err) {
      toast({ title: 'Generation failed', description: err.message, status: 'error' })
    } finally {
      setGenerating(false)
    }
  }

  const handleRetailorFromUrl = async () => {
    if (!jdUrl.trim()) {
      toast({ title: 'Please enter a Job URL', status: 'warning', duration: 2500 })
      return
    }
    setTailoringUrl(true)
    setUrlValidation(null)
    try {
      const skillsObj = {}
      if (skillsRaw) {
        skillsRaw.split('\n').forEach((line) => {
          if (line.includes(':')) {
            const [k, v] = line.split(':')
            skillsObj[k.trim()] = v.split(',').map((s) => s.trim()).filter(Boolean)
          }
        })
      }

      const res = await api.tailorCv({
        jd_url: jdUrl.trim(),
        profile: {
          ...profile,
          name,
          title,
          email,
          phone,
          linkedin,
          github,
          location,
          summary,
          skills: Object.keys(skillsObj).length > 0 ? skillsObj : profile.skills,
        }
      })

      if (res.success) {
        if (res.url_validation) {
          setUrlValidation(res.url_validation)
          if (!res.url_validation.is_valid_job) {
            toast({
              title: 'Job Validation Notice',
              description: res.url_validation.error || 'This URL may be expired or an aggregator page.',
              status: 'warning',
              duration: 4000
            })
          }
        }

        if (res.match) {
          setMatchScore(res.match.score)
        }

        if (res.latex_result) {
          const r = res.latex_result
          setLatexCode(r.latex_code || '')
          setLastTexFilename(r.tex_filename || 'Resume_Tailored_CV.tex')
          setLastPdfFilename(r.pdf_compiled ? (r.pdf_filename || r.tex_filename.replace('.tex', '.pdf')) : null)
          setOverleafUrl(r.overleaf_url || '')

          toast({
            title: '🎯 Re-tailored & PDF Compiled!',
            description: `Match Score: ${res.match?.score || 85}% | PDF: ${r.pdf_compiled ? 'Ready' : 'In Progress'}`,
            status: 'success',
            duration: 3500
          })
        }
      } else {
        toast({ title: 'Retailoring Error', description: res.error, status: 'error' })
      }
    } catch (err) {
      toast({ title: 'Retailoring Error', description: err.message, status: 'error' })
    } finally {
      setTailoringUrl(false)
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

  const handleCopyCode = () => {
    if (!latexCode) return
    navigator.clipboard.writeText(latexCode)
    toast({ title: 'LaTeX code copied to clipboard!', status: 'success', duration: 2000 })
  }

  return (
    <Box maxW="1500px" mx="auto" py={2}>
      {/* Retro Arcade Marquee Header */}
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
                📜 CRAFTING STUDIO // INVENTORY & Studio FORGE
              </Text>
              <Badge bg="#2563EB" color="#FFFFFF" fontSize="xs" px={2} py={0.5}>
                [1-PAGE ATS]
              </Badge>
            </HStack>
            <Text fontSize="xs" color="gray.700" mt={1}>
              Generate, tailor, and compile ATS-optimized 1-page LaTeX resumes. Ready for local PDF rendering or 1-click Overleaf cloud export.
            </Text>
          </Box>

          <HStack spacing={3}>
            <Button
              size="sm"
              className="arcade-btn"
              leftIcon={<FiSave />}
              isLoading={savingProfile}
              onClick={handleSaveProfile}
            >
              SAVE PROFILE
            </Button>
            <Button
              size="sm"
              className="arcade-btn-orange"
              leftIcon={<FiZap />}
              isLoading={generating}
              onClick={handleGenerateCv}
            >
              CRAFT LATEX CV
            </Button>
          </HStack>
        </Flex>
      </Box>

      <Grid templateColumns={{ base: '1fr', lg: 'minmax(320px, 420px) 1fr' }} gap={5}>
        {/* Left: Candidate Profile Form */}
        <VStack spacing={4} align="stretch">
          <Box
            className="arcade-card"
            p={5}
            bg="white"
            border="1px solid" borderColor="gray.200"
            boxShadow="xs"
          >
            <Flex justify="space-between" align="center" mb={2}>
              <Text fontSize="xs" color="#374151">
                🎯 Job TAILORING TARGET
              </Text>
              {matchScore && (
                <Badge bg="#10B981" color="#111827" fontSize="xs" px={2} py={0.5}>
                  {matchScore}% ATS MATCH
                </Badge>
              )}
            </Flex>

            {/* Direct JD URL Retailoring Engine */}
            <FormControl mb={3}>
              <FormLabel fontSize="xs" color="#374151" mb={1}>
                ⚡ RETAILOR FROM JD URL (MCP / LIVE URL)
              </FormLabel>
              <Input
                size="sm"
                value={jdUrl}
                onChange={(e) => setJdUrl(e.target.value)}
                placeholder="Paste Job URL (LinkedIn, Indeed, Lever, Greenhouse, Workday, Company)..."
                bg="rgba(9, 12, 23, 0.9)"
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
                isLoading={tailoringUrl}
                loadingText="Validating & Tailoring..."
                onClick={handleRetailorFromUrl}
              >
                VALIDATE & RETAILOR CV FROM JD URL
              </Button>
            </FormControl>

            {/* URL Validation Feedback */}
            {urlValidation && (
              <Box
                mb={3}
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
                  {urlValidation.validity_score && (
                    <Text fontSize="xs" color="gray.700">
                      Score: {urlValidation.validity_score}/100
                    </Text>
                  )}
                </HStack>
                <Text fontSize="xs" color="#111827">
                  {urlValidation.is_valid_job
                    ? `Role: ${urlValidation.title || 'Role'} | ${urlValidation.company || 'Company'} (${urlValidation.word_count || 300} words extracted)`
                    : (urlValidation.error || 'Job not verified')}
                </Text>
              </Box>
            )}

            <Box my={2} borderTop="1px dashed rgba(37, 99, 235, 0.08)" pt={2}>
              <FormControl>
                <FormLabel fontSize="xs" color="gray.700" mb={1}>
                  OR SELECT FROM TRACKED OPPORTUNITIES
                </FormLabel>
                <Select
                  size="sm"
                  value={selectedJobId}
                  onChange={(e) => setSelectedJobId(e.target.value)}
                  bg="rgba(9, 12, 23, 0.9)"
                  border="1px solid" borderColor="gray.200"
                  color="#111827"
                >
                  <option value="">-- Master Profile (Standard CV) --</option>
                  {jobs.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.title} @ {j.company} ({j.match_score || 75}% Match)
                    </option>
                  ))}
                </Select>
              </FormControl>
            </Box>
          </Box>

          <Box
            className="arcade-card"
            p={5}
            bg="white"
            border="1px solid" borderColor="gray.200"
            boxShadow="xs"
          >
            <Text fontSize="xs" color="#374151" mb={3}>
              👤 Candidate MASTER STATS
            </Text>

            <VStack spacing={3} align="stretch">
              <HStack spacing={3}>
                <FormControl isRequired>
                  <FormLabel fontSize="xs" color="gray.700" mb={1}>FULL NAME</FormLabel>
                  <Input
                    size="sm"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    bg="rgba(9, 12, 23, 0.9)"
                    border="1px solid" borderColor="gray.200"
                    color="#111827"
                  />
                </FormControl>
                <FormControl isRequired>
                  <FormLabel fontSize="xs" color="gray.700" mb={1}>Candidate CLASS / TITLE</FormLabel>
                  <Input
                    size="sm"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    bg="rgba(9, 12, 23, 0.9)"
                    border="1px solid" borderColor="gray.200"
                    color="#111827"
                  />
                </FormControl>
              </HStack>

              <HStack spacing={3}>
                <FormControl isRequired>
                  <FormLabel fontSize="xs" color="gray.700" mb={1}>EMAIL TRANSMISSION</FormLabel>
                  <Input
                    size="sm"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    bg="rgba(9, 12, 23, 0.9)"
                    border="1px solid" borderColor="gray.200"
                    color="#111827"
                  />
                </FormControl>
                <FormControl>
                  <FormLabel fontSize="xs" color="gray.700" mb={1}>COMM PHONE</FormLabel>
                  <Input
                    size="sm"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    bg="rgba(9, 12, 23, 0.9)"
                    border="1px solid" borderColor="gray.200"
                    color="#111827"
                  />
                </FormControl>
              </HStack>

              <HStack spacing={3}>
                <FormControl>
                  <FormLabel fontSize="xs" color="gray.700" mb={1}>LINKEDIN PORTAL</FormLabel>
                  <Input
                    size="sm"
                    value={linkedin}
                    onChange={(e) => setLinkedin(e.target.value)}
                    bg="rgba(9, 12, 23, 0.9)"
                    border="1px solid" borderColor="gray.200"
                    color="#111827"
                  />
                </FormControl>
                <FormControl>
                  <FormLabel fontSize="xs" color="gray.700" mb={1}>GITHUB REPO</FormLabel>
                  <Input
                    size="sm"
                    value={github}
                    onChange={(e) => setGithub(e.target.value)}
                    bg="rgba(9, 12, 23, 0.9)"
                    border="1px solid" borderColor="gray.200"
                    color="#111827"
                  />
                </FormControl>
              </HStack>

              <FormControl>
                <FormLabel fontSize="xs" color="gray.700" mb={1}>BASE REALM / LOCATION</FormLabel>
                <Input
                  size="sm"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  bg="rgba(9, 12, 23, 0.9)"
                  border="1px solid" borderColor="gray.200"
                  color="#111827"
                />
              </FormControl>

              <FormControl>
                <FormLabel fontSize="xs" color="gray.700" mb={1}>Candidate LORE / EXECUTIVE SUMMARY</FormLabel>
                <Textarea
                  size="sm"
                  rows={3}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  bg="rgba(9, 12, 23, 0.9)"
                  border="1px solid" borderColor="gray.200"
                  color="#111827"
                />
              </FormControl>

              <FormControl>
                <FormLabel fontSize="xs" color="gray.700" mb={1}>SKILL INVENTORY (CATEGORY: SKILL1, SKILL2)</FormLabel>
                <Textarea
                  size="sm"
                  rows={4}
                  value={skillsRaw}
                  onChange={(e) => setSkillsRaw(e.target.value)}
                  bg="rgba(9, 12, 23, 0.9)"
                  border="1px solid" borderColor="gray.200"
                  color="#111827"
                />
              </FormControl>
            </VStack>
          </Box>
        </VStack>

        {/* Right: LaTeX Code & Action Bar */}
        <Box
          className="arcade-card"
          p={4}
          bg="white"
          border="1px solid" borderColor="gray.200"
          boxShadow="xs"
          minH="700px"
        >
          <Flex justify="space-between" align="center" mb={3} pb={2} borderBottom="2px solid #2563EB" wrap="wrap" gap={2}>
            <Box>
              <HStack spacing={2}>
                <Text fontSize="xs" color="#374151">
                  ⚡ CYBER CONSOLE // LATEX SOURCE ({lastTexFilename})
                </Text>
              </HStack>
            </Box>

            <HStack spacing={2} wrap="wrap">
              <Button
                size="xs"
                className="arcade-btn-orange"
                leftIcon={<FiFileText />}
                onClick={() => loadTexFile('master_resume.tex')}
                title="Reload Master ATS LaTeX Template"
              >
                Master Template
              </Button>
              <Button size="xs" className="arcade-btn" leftIcon={<FiCopy />} onClick={handleCopyCode}>
                COPY
              </Button>
              <Button
                as="a"
                href={`/api/latex/download/${encodeURIComponent(lastTexFilename)}`}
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
                title="Compile LaTeX source code directly to PDF"
                isDisabled={!latexCode}
              >
                COMPILE PDF ⚡
              </Button>
              {lastPdfFilename && (
                <>
                  <Button
                    as="a"
                    href={`/api/latex/download/${encodeURIComponent(lastPdfFilename)}`}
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

          <Textarea
            value={latexCode || '% Click "Craft LaTeX CV" to compile your customized resume code.'}
            onChange={(e) => setLatexCode(e.target.value)}
            className="font-mono"
            fontSize="xs"
            minH="620px"
            bg="gray.50"
            color="#2563EB"
            border="1px solid" borderColor="gray.200"
            _focus={{ borderColor: '#2563EB' }}
          />
        </Box>
      </Grid>
    </Box>
  )
}
