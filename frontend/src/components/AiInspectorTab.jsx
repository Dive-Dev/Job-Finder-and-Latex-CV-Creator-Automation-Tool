import React, { useState } from 'react'
import {
  Box,
  Flex,
  Grid,
  Heading,
  Text,
  Button,
  Textarea,
  Input,
  Select,
  VStack,
  HStack,
  Badge,
  useToast,
  FormControl,
  FormLabel,
  Tabs,
  TabList,
  TabPanels,
  Tab,
  TabPanel,
} from '@chakra-ui/react'
import {
  FiZap,
  FiCode,
  FiBriefcase,
  FiTerminal,
} from 'react-icons/fi'
import { api } from '../api'

export default function AiInspectorTab({ jobs = [] }) {
  const toast = useToast()

  // --- ATS INSPECTOR STATE ---
  const [selectedJobId, setSelectedJobId] = useState('')
  const [jdText, setJdText] = useState('')
  const [analyzing, setAnalyzing] = useState(false)
  const [analysisResult, setAnalysisResult] = useState(null)
  const [matchResult, setMatchResult] = useState(null)

  // --- CODER SKILL STATE ---
  const [coderAction, setCoderAction] = useState('solve_challenge')
  const [challengeInput, setChallengeInput] = useState('')
  const [codeLanguage, setCodeLanguage] = useState('python')
  const [codeSnippet, setCodeSnippet] = useState('')
  const [latexCodeInput, setLatexCodeInput] = useState('')
  const [latexErrorInput, setLatexErrorInput] = useState('')
  const [requiredStackInput, setRequiredStackInput] = useState('React, Node.js, PostgreSQL, Docker, AWS')
  const [techRoleInput, setTechRoleInput] = useState('SDE-1 / Backend Engineer')
  const [coderLoading, setCoderLoading] = useState(false)
  const [coderResult, setCoderResult] = useState(null)

  // --- JOB SKILL STATE ---
  const [jobSkillAction, setJobSkillAction] = useState('star_bullets')
  const [rawBulletInput, setRawBulletInput] = useState('Engineered backend REST APIs with Python & Flask, optimizing query latency by 35% with Redis caching.')
  const [targetRoleInput, setTargetRoleInput] = useState('Software Engineer / Backend Developer')
  const [targetSkillsInput, setTargetSkillsInput] = useState('Python, FastAPI, Redis, PostgreSQL, AWS')
  const [recruiterPitchStyle, setRecruiterPitchStyle] = useState('balanced')
  const [jobSkillLoading, setJobSkillLoading] = useState(false)
  const [jobSkillResult, setJobSkillResult] = useState(null)

  // --- ATS INSPECTOR HANDLERS ---
  const handleSelectJob = (e) => {
    const jid = e.target.value
    setSelectedJobId(jid)
    if (!jid) return
    const j = jobs.find((job) => job.id === jid)
    if (j && j.description) {
      setJdText(j.description)
    }
  }

  const handleAnalyze = async () => {
    if (!jdText.trim() && !selectedJobId) {
      toast({ title: 'Please provide JD text or select a Job', status: 'warning' })
      return
    }
    setAnalyzing(true)
    try {
      const res = await api.analyzeJd({
        jd_text: jdText,
        job_id: selectedJobId || undefined,
      })
      if (res.success) {
        setAnalysisResult(res.analysis)
        setMatchResult(res.match)
        toast({ title: 'ATS INSPECTION COMPLETE!', status: 'success', duration: 3000 })
      }
    } catch (err) {
      toast({ title: 'Analysis failed', description: err.message, status: 'error' })
    } finally {
      setAnalyzing(false)
    }
  }

  // --- CODER SKILL HANDLER ---
  const handleRunCoderSkill = async () => {
    setCoderLoading(true)
    setCoderResult(null)
    try {
      let payload = { action: coderAction }

      if (coderAction === 'solve_challenge') {
        if (!challengeInput.trim()) {
          toast({ title: 'Enter a coding challenge or problem prompt', status: 'warning' })
          setCoderLoading(false)
          return
        }
        payload.challenge = challengeInput
        payload.language = codeLanguage
      } else if (coderAction === 'review_code') {
        if (!codeSnippet.trim()) {
          toast({ title: 'Paste code snippet to review', status: 'warning' })
          setCoderLoading(false)
          return
        }
        payload.code = codeSnippet
        payload.language = codeLanguage
      } else if (coderAction === 'fix_latex') {
        if (!latexCodeInput.trim()) {
          toast({ title: 'Paste LaTeX CV code to repair', status: 'warning' })
          setCoderLoading(false)
          return
        }
        payload.latex_code = latexCodeInput
        payload.error_log = latexErrorInput
      } else if (coderAction === 'assess_stack') {
        const stackList = requiredStackInput.split(',').map((s) => s.trim()).filter(Boolean)
        payload.required_stack = stackList
      } else if (coderAction === 'tech_questions') {
        const stackList = requiredStackInput.split(',').map((s) => s.trim()).filter(Boolean)
        payload.role_title = techRoleInput
        payload.tech_stack = stackList
        payload.seniority = 'Mid-Level'
      }

      const res = await api.runCoderSkill(payload)
      if (res.success) {
        setCoderResult(res.result)
        toast({ title: 'CODER SKILL EXECUTED!', status: 'success', duration: 3000 })
      } else {
        toast({ title: 'Execution note', description: res.error || 'Failed to execute coder skill', status: 'error' })
      }
    } catch (err) {
      toast({ title: 'Coder Skill Error', description: err.message, status: 'error' })
    } finally {
      setCoderLoading(false)
    }
  }

  // --- JOB SKILL HANDLER ---
  const handleRunJobSkill = async () => {
    setJobSkillLoading(true)
    setJobSkillResult(null)
    try {
      let payload = { action: jobSkillAction }

      if (jobSkillAction === 'star_bullets') {
        payload.experience = {
          role: targetRoleInput,
          company: 'Current/Previous Role',
          bullets: rawBulletInput.split('\n').filter((b) => b.trim()),
          description: rawBulletInput,
        }
        payload.target_role = targetRoleInput
        payload.key_skills = targetSkillsInput.split(',').map((s) => s.trim()).filter(Boolean)
      } else if (jobSkillAction === 'deep_jd') {
        if (!jdText.trim()) {
          toast({ title: 'Please paste a job description first', status: 'warning' })
          setJobSkillLoading(false)
          return
        }
        payload.jd_text = jdText
      } else if (jobSkillAction === 'recruiter_pitch') {
        payload.pitch_style = recruiterPitchStyle
        payload.job_data = {
          title: targetRoleInput,
          company: 'Target Company',
          description: jdText,
        }
      } else if (jobSkillAction === 'prep_pack' || jobSkillAction === 'growth_eval') {
        payload.job_data = {
          title: targetRoleInput,
          company: 'Target Company',
          description: jdText,
        }
      }

      const res = await api.runJobSkill(payload)
      if (res.success) {
        setJobSkillResult(res.result)
        toast({ title: 'JOB SKILL EXECUTED!', status: 'success', duration: 3000 })
      } else {
        toast({ title: 'Execution error', description: res.error || 'Failed to execute job skill', status: 'error' })
      }
    } catch (err) {
      toast({ title: 'Job Skill Error', description: err.message, status: 'error' })
    } finally {
      setJobSkillLoading(false)
    }
  }

  const score = matchResult?.score || 0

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
        <Flex justify="space-between" align="center" wrap="wrap" gap={3}>
          <Box>
            <HStack spacing={2} mb={1}>
              <Text fontSize="md" color="#111827">
                🧠 LLM CODER & JOB SKILL SUITE // CYBER INTELLIGENCE
              </Text>
              <Badge bg="#2563EB" color="#FFFFFF" fontSize="xs">
                MULTI-SKILL LLM
              </Badge>
            </HStack>
            <Text fontSize="xs" color="gray.700">
              Equipped with specialized <b>Coder Skill</b> (code challenges, reviews, LaTeX fixes, tech stacks) and <b>Job Skill</b> (Google XYZ STAR bullets, recruiter pitches, deep JD analysis).
            </Text>
          </Box>
          <HStack spacing={2}>
            <Badge bg="#2563EB" color="#FFFFFF" fontSize="xs" px={2} py={1}>
              CODER SKILL: READY
            </Badge>
            <Badge bg="#374151" color="#090C17" fontSize="xs" px={2} py={1}>
              JOB SKILL: READY
            </Badge>
          </HStack>
        </Flex>
      </Box>

      {/* Main Multi-Skill Tabs */}
      <Tabs variant="enclosed" isLazy>
        <TabList mb={5} borderColor="rgba(37, 99, 235, 0.08)">
          <Tab
            fontSize="xs"
            color="#4B5563"
            _selected={{ color: '#111827', bg: '#2563EB', borderColor: '#374151', boxShadow: '2px 2px 0px #2563EB' }}
          >
            <HStack spacing={2}>
              <FiCode />
              <Text>01. CODER SKILL</Text>
            </HStack>
          </Tab>
          <Tab
            fontSize="xs"
            color="#4B5563"
            _selected={{ color: '#111827', bg: '#2563EB', borderColor: '#374151', boxShadow: '2px 2px 0px #2563EB' }}
          >
            <HStack spacing={2}>
              <FiBriefcase />
              <Text>02. JOB SKILL</Text>
            </HStack>
          </Tab>
          <Tab
            fontSize="xs"
            color="#4B5563"
            _selected={{ color: '#111827', bg: '#2563EB', borderColor: '#374151', boxShadow: '2px 2px 0px #2563EB' }}
          >
            <HStack spacing={2}>
              <FiZap />
              <Text>03. ATS JD INSPECTOR</Text>
            </HStack>
          </Tab>
        </TabList>

        <TabPanels>
          {/* TAB 1: CODER SKILL */}
          <TabPanel px={0}>
            <Grid templateColumns={{ base: '1fr', lg: '1fr 1.2fr' }} gap={6}>
              {/* Form Input */}
              <Box
                className="arcade-card"
                p={5}
                bg="white"
                border="1px solid" borderColor="gray.200"
                boxShadow="xs"
              >
                <Flex align="center" justify="space-between" mb={4}>
                  <Text fontSize="xs" color="#374151">
                    ⚡ CODER SKILL WORKSPACE
                  </Text>
                  <Badge bg="#2563EB" color="#FFFFFF" fontSize="xs">
                    ALGORITHMIC & SYSTEMS
                  </Badge>
                </Flex>

                <VStack spacing={4} align="stretch">
                  <FormControl>
                    <FormLabel fontSize="xs" color="gray.700" mb={1}>SELECT CODER ACTION</FormLabel>
                    <Select
                      size="sm"
                      value={coderAction}
                      onChange={(e) => setCoderAction(e.target.value)}
                      bg="gray.50"
                      border="1px solid" borderColor="gray.200"
                      color="#111827"
                    >
                      <option value="solve_challenge">💡 Solve Coding Challenge / LeetCode Problem</option>
                      <option value="review_code">🔍 Senior Code Review (Security & Perf)</option>
                      <option value="fix_latex">🛠️ Fix LaTeX CV Syntax & Unescaped Errors</option>
                      <option value="assess_stack">📊 Audit Tech Stack Alignment against Profile</option>
                      <option value="tech_questions">🎯 Generate Technical Interview Questions</option>
                    </Select>
                  </FormControl>

                  {coderAction === 'solve_challenge' && (
                    <>
                      <FormControl>
                        <FormLabel fontSize="xs" color="gray.700" mb={1}>TARGET PROGRAMMING LANGUAGE</FormLabel>
                        <Select size="sm" value={codeLanguage} onChange={(e) => setCodeLanguage(e.target.value)} bg="gray.50" border="1px solid" borderColor="gray.200" color="#111827">
                          <option value="python">Python</option>
                          <option value="javascript">JavaScript / TypeScript</option>
                          <option value="cpp">C++</option>
                          <option value="golang">Golang</option>
                        </Select>
                      </FormControl>

                      <FormControl isRequired>
                        <FormLabel fontSize="xs" color="gray.700" mb={1}>CHALLENGE PROBLEM STATEMENT</FormLabel>
                        <Textarea
                          size="sm"
                          rows={8}
                          value={challengeInput}
                          onChange={(e) => setChallengeInput(e.target.value)}
                          placeholder="e.g. Design an LRU Cache with O(1) get and put operations..."
                          bg="gray.50"
                          border="1px solid" borderColor="gray.200"
                          color="#111827"
                        />
                      </FormControl>
                    </>
                  )}

                  {coderAction === 'review_code' && (
                    <>
                      <FormControl>
                        <FormLabel fontSize="xs" color="gray.700" mb={1}>LANGUAGE</FormLabel>
                        <Select size="sm" value={codeLanguage} onChange={(e) => setCodeLanguage(e.target.value)} bg="gray.50" border="1px solid" borderColor="gray.200" color="#111827">
                          <option value="python">Python</option>
                          <option value="javascript">JavaScript / TypeScript</option>
                          <option value="sql">SQL / Postgres</option>
                        </Select>
                      </FormControl>

                      <FormControl isRequired>
                        <FormLabel fontSize="xs" color="gray.700" mb={1}>CODE SNIPPET</FormLabel>
                        <Textarea
                          size="sm"
                          rows={9}
                          value={codeSnippet}
                          onChange={(e) => setCodeSnippet(e.target.value)}
                          placeholder="Paste function code here..."
                          bg="gray.50"
                          border="1px solid" borderColor="gray.200"
                          color="#111827"
                        />
                      </FormControl>
                    </>
                  )}

                  {coderAction === 'fix_latex' && (
                    <>
                      <FormControl isRequired>
                        <FormLabel fontSize="xs" color="gray.700" mb={1}>LATEX CV CODE</FormLabel>
                        <Textarea
                          size="sm"
                          rows={7}
                          value={latexCodeInput}
                          onChange={(e) => setLatexCodeInput(e.target.value)}
                          placeholder="Paste LaTeX snippet..."
                          bg="gray.50"
                          border="1px solid" borderColor="gray.200"
                          color="#111827"
                        />
                      </FormControl>

                      <FormControl>
                        <FormLabel fontSize="xs" color="gray.700" mb={1}>ERROR LOG (OPTIONAL)</FormLabel>
                        <Input
                          size="sm"
                          value={latexErrorInput}
                          onChange={(e) => setLatexErrorInput(e.target.value)}
                          placeholder="e.g. Misplaced alignment tab character &"
                          bg="gray.50"
                          border="1px solid" borderColor="gray.200"
                          color="#111827"
                        />
                      </FormControl>
                    </>
                  )}

                  <Button
                    className="arcade-btn-orange"
                    size="md"
                    leftIcon={<FiTerminal />}
                    isLoading={coderLoading}
                    onClick={handleRunCoderSkill}
                  >
                    EXECUTE CODER SKILL 🚀
                  </Button>
                </VStack>
              </Box>

              {/* Result Viewer */}
              <Box
                className="arcade-card"
                p={5}
                bg="white"
                border="1px solid" borderColor="gray.200"
                boxShadow="xs"
              >
                <Flex align="center" justify="space-between" mb={3}>
                  <Text fontSize="xs" color="#374151">
                    💻 CODER SKILL OUTPUT
                  </Text>
                  {coderResult && <Badge bg="#2563EB" color="#FFFFFF" fontSize="xs">SUCCESS</Badge>}
                </Flex>

                {coderResult ? (
                  <Box
                    p={4}
                    bg="gray.50"
                    border="1px solid" borderColor="gray.200"
                    maxH="600px"
                    overflowY="auto"
                  >
                    {coderAction === 'solve_challenge' && (
                      <VStack align="stretch" spacing={3}>
                        <Box>
                          <Text fontSize="xs" color="#374151">APPROACH & ARCHITECTURE:</Text>
                          <Text fontSize="xs" color="gray.700">{coderResult.approach}</Text>
                        </Box>
                        <HStack spacing={3}>
                          <Badge bg="#2563EB" color="#FFFFFF" fontSize="xs">TIME: {coderResult.time_complexity}</Badge>
                          <Badge bg="#2563EB" color="#FFFFFF" fontSize="xs">SPACE: {coderResult.space_complexity}</Badge>
                        </HStack>
                        <Box>
                          <Text fontSize="xs" color="#374151" mb={1}>OPTIMAL CODE:</Text>
                          <Box as="pre" p={3} bg="#05070a" border="1px solid #2563EB" className="font-mono" fontSize="xs" color="#2563EB" overflowX="auto">
                            {coderResult.solution_code}
                          </Box>
                        </Box>
                      </VStack>
                    )}

                    {coderAction === 'review_code' && (
                      <VStack align="stretch" spacing={3}>
                        <Flex justify="space-between">
                          <Text fontSize="xs" color="#374151">QUALITY SCORE:</Text>
                          <Badge bg="#2563EB" color="#FFFFFF">{coderResult.quality_score}/100 XP</Badge>
                        </Flex>
                        <Text fontSize="xs" color="gray.200"><b>Summary:</b> {coderResult.summary}</Text>
                        {coderResult.suggested_refactor && (
                          <Box>
                            <Text fontSize="xs" color="#374151" mb={1}>SUGGESTED REFACTORING:</Text>
                            <Box as="pre" p={3} bg="#05070a" border="1px solid #2563EB" className="font-mono" fontSize="xs" color="#2563EB" overflowX="auto">
                              {coderResult.suggested_refactor}
                            </Box>
                          </Box>
                        )}
                      </VStack>
                    )}

                    {coderAction === 'fix_latex' && (
                      <VStack align="stretch" spacing={3}>
                        <Text fontSize="xs" color="#374151">REPAIRED LATEX SYNTAX:</Text>
                        <Box as="pre" p={3} bg="#05070a" border="1px solid #2563EB" className="font-mono" fontSize="xs" color="#2563EB" overflowX="auto">
                          {coderResult.fixed_latex || coderResult.clean_latex}
                        </Box>
                      </VStack>
                    )}
                  </Box>
                ) : (
                  <Flex minH="380px" align="center" justify="center" direction="column" color="#4B5563" textAlign="center">
                    <FiCode size={36} color="#374151" />
                    <Text fontSize="xs" color="#4B5563" mt={2}>CHOOSE AN ACTION AND EXECUTE CODER SKILL.</Text>
                  </Flex>
                )}
              </Box>
            </Grid>
          </TabPanel>

          {/* TAB 2: JOB SKILL */}
          <TabPanel px={0}>
            <Grid templateColumns={{ base: '1fr', lg: '1fr 1.2fr' }} gap={6}>
              <Box
                className="arcade-card"
                p={5}
                bg="white"
                border="1px solid" borderColor="gray.200"
                boxShadow="xs"
              >
                <Flex align="center" justify="space-between" mb={4}>
                  <Text fontSize="xs" color="#374151">
                    💼 JOB SKILL WORKSPACE
                  </Text>
                  <Badge bg="#2563EB" color="#FFFFFF" fontSize="xs">
                    EXECUTIVE CAREER & ATS
                  </Badge>
                </Flex>

                <VStack spacing={4} align="stretch">
                  <FormControl>
                    <FormLabel fontSize="xs" color="gray.700" mb={1}>SELECT JOB ACTION</FormLabel>
                    <Select
                      size="sm"
                      value={jobSkillAction}
                      onChange={(e) => setJobSkillAction(e.target.value)}
                      bg="gray.50"
                      border="1px solid" borderColor="gray.200"
                      color="#111827"
                    >
                      <option value="star_bullets">🌟 Google XYZ STAR Bullet Point Tailoring</option>
                      <option value="recruiter_pitch">💌 Craft High-Converting Recruiter Outreach Pitch</option>
                      <option value="deep_jd">📑 Deep JD Analysis & Hidden Keywords Breakdown</option>
                    </Select>
                  </FormControl>

                  {jobSkillAction === 'star_bullets' && (
                    <>
                      <FormControl isRequired>
                        <FormLabel fontSize="xs" color="gray.700" mb={1}>TARGET JOB ROLE</FormLabel>
                        <Input
                          size="sm"
                          value={targetRoleInput}
                          onChange={(e) => setTargetRoleInput(e.target.value)}
                          bg="gray.50"
                          border="1px solid" borderColor="gray.200"
                          color="#111827"
                        />
                      </FormControl>

                      <FormControl isRequired>
                        <FormLabel fontSize="xs" color="gray.700" mb={1}>RAW BULLET POINTS / WORK DONE</FormLabel>
                        <Textarea
                          size="sm"
                          rows={6}
                          value={rawBulletInput}
                          onChange={(e) => setRawBulletInput(e.target.value)}
                          bg="gray.50"
                          border="1px solid" borderColor="gray.200"
                          color="#111827"
                        />
                      </FormControl>
                    </>
                  )}

                  {jobSkillAction === 'recruiter_pitch' && (
                    <>
                      <FormControl>
                        <FormLabel fontSize="xs" color="gray.700" mb={1}>PITCH STYLE</FormLabel>
                        <Select size="sm" value={recruiterPitchStyle} onChange={(e) => setRecruiterPitchStyle(e.target.value)} bg="gray.50" border="1px solid" borderColor="gray.200" color="#111827">
                          <option value="balanced">Balanced & Professional</option>
                          <option value="direct">Direct & High Impact (Executive)</option>
                          <option value="friendly">Warm & Networking Friendly</option>
                        </Select>
                      </FormControl>

                      <FormControl>
                        <FormLabel fontSize="xs" color="gray.700" mb={1}>TARGET ROLE</FormLabel>
                        <Input size="sm" value={targetRoleInput} onChange={(e) => setTargetRoleInput(e.target.value)} bg="gray.50" border="1px solid" borderColor="gray.200" color="#111827" />
                      </FormControl>
                    </>
                  )}

                  <Button
                    className="arcade-btn-orange"
                    size="md"
                    leftIcon={<FiBriefcase />}
                    isLoading={jobSkillLoading}
                    onClick={handleRunJobSkill}
                  >
                    EXECUTE JOB SKILL 🌟
                  </Button>
                </VStack>
              </Box>

              {/* Job Skill Results */}
              <Box
                className="arcade-card"
                p={5}
                bg="white"
                border="1px solid" borderColor="gray.200"
                boxShadow="xs"
              >
                <Flex align="center" justify="space-between" mb={3}>
                  <Text fontSize="xs" color="#374151">
                    📊 JOB SKILL OUTPUT
                  </Text>
                  {jobSkillResult && <Badge bg="#2563EB" color="#FFFFFF" fontSize="xs">ENGINEERED</Badge>}
                </Flex>

                {jobSkillResult ? (
                  <Box
                    p={4}
                    bg="gray.50"
                    border="1px solid" borderColor="gray.200"
                    maxH="600px"
                    overflowY="auto"
                  >
                    {jobSkillAction === 'star_bullets' && (
                      <VStack align="stretch" spacing={3}>
                        <Text fontSize="xs" color="#374151">
                          GOOGLE XYZ FORMATTED STAR BULLETS:
                        </Text>
                        {(Array.isArray(jobSkillResult.tailored_bullets) ? jobSkillResult.tailored_bullets : []).map((b, i) => (
                          <Box key={i} p={2.5} bg="white" borderLeft="4px solid #374151" border="1px solid rgba(37, 99, 235, 0.08)">
                            <Text fontSize="xs" color="#111827">{b}</Text>
                          </Box>
                        ))}
                      </VStack>
                    )}

                    {jobSkillAction === 'recruiter_pitch' && (
                      <VStack align="stretch" spacing={3}>
                        <Box>
                          <Text fontSize="xs" color="#374151">SUBJECT LINE:</Text>
                          <Text fontSize="xs" color="#111827" fontWeight="600">{jobSkillResult.subject}</Text>
                        </Box>
                        <Box>
                          <Text fontSize="xs" color="#374151">COLD TRANSMISSION BODY:</Text>
                          <Text fontSize="xs" color="gray.200" whiteSpace="pre-wrap">{jobSkillResult.body}</Text>
                        </Box>
                      </VStack>
                    )}
                  </Box>
                ) : (
                  <Flex minH="380px" align="center" justify="center" direction="column" color="#4B5563" textAlign="center">
                    <FiBriefcase size={36} color="#374151" />
                    <Text fontSize="xs" color="#4B5563" mt={2}>CHOOSE AN ACTION AND EXECUTE JOB SKILL.</Text>
                  </Flex>
                )}
              </Box>
            </Grid>
          </TabPanel>

          {/* TAB 3: ATS JD INSPECTOR */}
          <TabPanel px={0}>
            <Grid templateColumns={{ base: '1fr', lg: '1fr 1fr' }} gap={6}>
              <Box
                className="arcade-card"
                p={5}
                bg="white"
                border="1px solid" borderColor="gray.200"
                boxShadow="xs"
              >
                <Text fontSize="xs" color="#374151" mb={3}>
                  📄 JOB DESCRIPTION INPUT
                </Text>

                <VStack spacing={4} align="stretch">
                  <FormControl>
                    <FormLabel fontSize="xs" color="gray.700" mb={1}>SELECT FROM TRACKED Jobs</FormLabel>
                    <Select size="sm" value={selectedJobId} onChange={handleSelectJob} bg="gray.50" border="1px solid" borderColor="gray.200" color="#111827">
                      <option value="">-- Or Paste Custom Job Description Below --</option>
                      {jobs.map((j) => (
                        <option key={j.id} value={j.id}>
                          {j.title} @ {j.company}
                        </option>
                      ))}
                    </Select>
                  </FormControl>

                  <FormControl isRequired>
                    <FormLabel fontSize="xs" color="gray.700" mb={1}>JOB DESCRIPTION TEXT</FormLabel>
                    <Textarea
                      size="sm"
                      rows={14}
                      value={jdText}
                      onChange={(e) => setJdText(e.target.value)}
                      placeholder="Paste full job description..."
                      bg="gray.50"
                      border="1px solid" borderColor="gray.200"
                      color="#111827"
                    />
                  </FormControl>

                  <Button className="arcade-btn-orange" size="md" leftIcon={<FiZap />} isLoading={analyzing} onClick={handleAnalyze}>
                    RUN DEEP ATS INSPECTION 🔍
                  </Button>
                </VStack>
              </Box>

              {/* Right: Results */}
              <Box
                className="arcade-card"
                p={5}
                bg="white"
                border="1px solid" borderColor="gray.200"
                boxShadow="xs"
              >
                <Text fontSize="xs" color="#374151" mb={3}>
                  📊 ATS MATCH COMPATIBILITY
                </Text>

                {matchResult ? (
                  <VStack spacing={5} align="stretch">
                    <Box p={4} bg="gray.50" border="1px solid" borderColor="gray.200">
                      <Flex justify="space-between" align="center">
                        <Box>
                          <Text fontSize="xs" color="#374151">ATS COMPATIBILITY SCORE:</Text>
                          <Text fontSize="lg" color="#111827">
                            {score}% Match
                          </Text>
                        </Box>
                        <Box w="140px">
                          <Box className="arcade-hp-bar" h="12px">
                            <Box className="arcade-hp-fill" w={`${score}%`} />
                          </Box>
                        </Box>
                      </Flex>
                    </Box>

                    {/* Matched Skills */}
                    <Box>
                      <Text fontSize="xs" color="#374151" mb={2}>
                        ✅ MATCHED TECHNICAL SKILLS ({matchResult.matched_skills?.length || 0}):
                      </Text>
                      <HStack spacing={1.5} wrap="wrap">
                        {matchResult.matched_skills && matchResult.matched_skills.length > 0 ? (
                          matchResult.matched_skills.map((s) => (
                            <Badge key={s} fontSize="xs" bg="#2563EB" color="#FFFFFF">
                              {s}
                            </Badge>
                          ))
                        ) : (
                          <Text fontSize="xs" color="#4B5563">None detected</Text>
                        )}
                      </HStack>
                    </Box>

                    {/* Missing Skills */}
                    <Box>
                      <Text fontSize="xs" color="#2563EB" mb={2}>
                        ⚠️ MISSING TARGET SKILLS ({matchResult.missing_skills?.length || 0}):
                      </Text>
                      <HStack spacing={1.5} wrap="wrap">
                        {matchResult.missing_skills && matchResult.missing_skills.length > 0 ? (
                          matchResult.missing_skills.map((s) => (
                            <Badge key={s} fontSize="xs" bg="#2563EB" color="#FFFFFF">
                              {s}
                            </Badge>
                          ))
                        ) : (
                          <Text fontSize="xs" color="#374151">All target skills matched!</Text>
                        )}
                      </HStack>
                    </Box>
                  </VStack>
                ) : (
                  <Flex minH="400px" align="center" justify="center" direction="column" color="#4B5563" textAlign="center">
                    <Text fontSize="2xl" mb={2}>🔍</Text>
                    <Text fontSize="xs" color="#4B5563">PASTE A JOB DESCRIPTION AND CLICK "RUN DEEP ATS INSPECTION".</Text>
                  </Flex>
                )}
              </Box>
            </Grid>
          </TabPanel>
        </TabPanels>
      </Tabs>
    </Box>
  )
}
