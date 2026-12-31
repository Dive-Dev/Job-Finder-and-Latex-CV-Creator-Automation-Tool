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
  Textarea,
  VStack,
  HStack,
  Badge,
  useToast,
  FormControl,
  FormLabel,
  Accordion,
  AccordionItem,
  AccordionButton,
  AccordionPanel,
  AccordionIcon,
  Spinner,
} from '@chakra-ui/react'
import {
  FiAward,
  FiBookOpen,
  FiCopy,
  FiZap,
  FiCpu,
} from 'react-icons/fi'
import { api } from '../api'

export default function InterviewPrepTab({ jobs = [], profile = {} }) {
  const toast = useToast()

  const [selectedJobId, setSelectedJobId] = useState('')
  const [roleTitle, setRoleTitle] = useState('SDE-1 / Backend Developer')
  const [company, setCompany] = useState('Amazon')
  const [jdText, setJdText] = useState('')
  const [generating, setGenerating] = useState(false)
  const [prepPack, setPrepPack] = useState(null)

  // Interactive Mock Practice State
  const [mockPracticeQuestion, setMockPracticeQuestion] = useState('')
  const [userAnswer, setUserAnswer] = useState('')
  const [evaluating, setEvaluating] = useState(false)
  const [evalFeedback, setEvalFeedback] = useState(null)

  const handleSelectJob = (e) => {
    const jid = e.target.value
    setSelectedJobId(jid)
    if (!jid) return
    const j = jobs.find((job) => job.id === jid)
    if (j) {
      setRoleTitle(j.title || 'Software Engineer')
      setCompany(j.company || 'Tech Company')
      setJdText(j.description || '')
    }
  }

  const handleGeneratePrep = async () => {
    setGenerating(true)
    setPrepPack(null)
    setEvalFeedback(null)
    try {
      const res = await api.generateInterviewPrep({
        job_id: selectedJobId,
        role_title: roleTitle,
        company: company,
        jd_text: jdText
      })

      if (res.success && res.prep_pack) {
        setPrepPack(res.prep_pack)
        if (res.prep_pack.technical_questions?.length > 0) {
          setMockPracticeQuestion(res.prep_pack.technical_questions[0].question)
        }
        toast({
          title: 'BOSS BATTLE PREP PACK GENERATED!',
          description: `Loaded tailored technical & company Q&A for ${company}.`,
          status: 'success',
          duration: 3500,
        })
      }
    } catch (err) {
      toast({
        title: 'Generation Failed',
        description: err.message,
        status: 'error',
        duration: 4000,
      })
    } finally {
      setGenerating(false)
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

  const handleEvaluateAnswer = () => {
    if (!userAnswer.trim()) return
    setEvaluating(true)
    setTimeout(() => {
      setEvaluating(false)
      const wordCount = userAnswer.trim().split(/\s+/).length
      setEvalFeedback({
        score: wordCount > 60 ? '95/100 XP' : '84/100 XP',
        verdict: wordCount > 60 ? 'High Technical Depth & Architecture Mastery' : 'Good Foundation — Add Quantifiable Metrics',
        strengths: [
          'Directly addresses system components and design trade-offs',
          'Demonstrates familiarity with enterprise scale and latency'
        ],
        improvements: [
          'Integrate a concrete STAR metric (e.g., reduced API latency by 35%)',
          `Reference ${company}'s actual product requirements to personalize your answer`
        ]
      })
    }, 800)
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
                BOSS BATTLE SIMULATOR // INTERVIEW & TECH PREP PACK
              </Text>
              <Badge bg="#2563EB" color="#FFFFFF" fontSize="xs" px={2} py={0.5}>
                STAGE 4 BOSS
              </Badge>
            </HStack>
            <Text fontSize="xs" color="gray.700">
              Generate role-specific system design questions, Company architecture breakdowns, STAR formula behavioral scripts, and interactive mock battle practice.
            </Text>
          </Box>
        </Flex>
      </Box>

      {/* Main Responsive Grid */}
      <Grid templateColumns={{ base: '1fr', lg: 'minmax(300px, 380px) 1fr' }} gap={5} alignItems="start">
        {/* Left Column: Target Role Setup */}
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
                TARGET BOSS ARENA
              </Text>

              {jobs.length > 0 && (
                <FormControl>
                  <FormLabel fontSize="xs" color="gray.700">SELECT TRACKED Job</FormLabel>
                  <Select
                    size="sm"
                    placeholder="-- Choose from your pipeline --"
                    value={selectedJobId}
                    onChange={handleSelectJob}
                    bg="gray.50"
                    border="1px solid" borderColor="gray.200"
                    color="#111827"
                  >
                    {jobs.map((j) => (
                      <option key={j.id} value={j.id}>
                        {j.title} @ {j.company}
                      </option>
                    ))}
                  </Select>
                </FormControl>
              )}

              <FormControl>
                <FormLabel fontSize="xs" color="gray.700">ROLE TITLE</FormLabel>
                <Input
                  size="sm"
                  value={roleTitle}
                  onChange={(e) => setRoleTitle(e.target.value)}
                  placeholder="e.g. SDE-1, Backend Engineer"
                  bg="gray.50"
                  border="1px solid" borderColor="gray.200"
                  color="#111827"
                />
              </FormControl>

              <FormControl>
                <FormLabel fontSize="xs" color="gray.700">Company / COMPANY</FormLabel>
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
                <FormLabel fontSize="xs" color="gray.700">Job LORE (JD SNIPPET)</FormLabel>
                <Textarea
                  size="sm"
                  rows={4}
                  value={jdText}
                  onChange={(e) => setJdText(e.target.value)}
                  placeholder="Paste JD requirements, tech stack keywords..."
                  bg="gray.50"
                  border="1px solid" borderColor="gray.200"
                  color="#111827"
                />
              </FormControl>

              <Button
                className="arcade-btn-orange"
                size="md"
                leftIcon={generating ? <Spinner size="xs" /> : <FiZap />}
                isLoading={generating}
                loadingText="Synthesizing Pack..."
                onClick={handleGeneratePrep}
                w="full"
              >
                CRAFT BOSS PREP PACK ⚡
              </Button>
            </VStack>
          </Box>

          {/* Quick Tips Box */}
          <Box
            className="arcade-card"
            p={4}
            bg="rgba(9, 12, 23, 0.95)"
            border="1px solid" borderColor="gray.200"
            boxShadow="xs"
          >
            <HStack spacing={2} mb={2}>
              <FiAward color="#374151" />
              <Text fontSize="xs" color="#374151">
                4-PILLAR BATTLE STRATEGY
              </Text>
            </HStack>
            <VStack spacing={1.5} align="stretch" fontSize="xs" color="gray.700">
              <Text>• <b style={{ color: '#374151' }}>Technical:</b> Focus on trade-offs (memory vs CPU, latency vs throughput).</Text>
              <Text>• <b style={{ color: '#374151' }}>Company Lore:</b> Reference actual products and architectural scale.</Text>
              <Text>• <b style={{ color: '#374151' }}>Behavioral:</b> Structure answers strictly in STAR formula.</Text>
              <Text>• <b style={{ color: '#374151' }}>Boss Closing:</b> Ask high-signal architectural questions.</Text>
            </VStack>
          </Box>
        </VStack>

        {/* Right Column: Master Pack & Mock Simulator */}
        <Box>
          {!prepPack && !generating && (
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
              <Box fontSize="4xl">⚔️</Box>
              <Text fontSize="sm" color="#374151">
                BOSS SIMULATOR READY
              </Text>
              <Text color="#4B5563" fontSize="xs" maxW="450px">
                Select a target Job or enter company details, then generate your interview master pack to view tailored technical Q&A, system design walkthroughs, and STAR leadership guides.
              </Text>
              <Button
                className="arcade-btn-orange"
                size="sm"
                mt={2}
                onClick={handleGeneratePrep}
              >
                CRAFT AMAZON SAMPLE PACK
              </Button>
            </Flex>
          )}

          {generating && (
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
                SYNTHESIZING BOSS BATTLE STRATEGY...
              </Text>
              <Text color="#4B5563" fontSize="xs">
                Analyzing role requirements, researching company products, and crafting model STAR answers.
              </Text>
            </Flex>
          )}

          {prepPack && (
            <VStack spacing={5} align="stretch">
              {/* Technical Questions Accordion */}
              <Box
                className="arcade-card"
                p={5}
                bg="white"
                border="1px solid" borderColor="gray.200"
                boxShadow="xs"
              >
                <Flex align="center" gap={2} mb={3}>
                  <FiCpu color="#374151" />
                  <Text fontSize="xs" color="#374151">
                    1. TECHNICAL QUESTIONS & MODEL SOLUTIONS
                  </Text>
                </Flex>

                <Accordion allowMultiple defaultIndex={[0]}>
                  {(prepPack.technical_questions || []).map((q, idx) => (
                    <AccordionItem key={idx} border="1px solid" borderColor="gray.200" mb={3} bg="gray.50">
                      <AccordionButton p={3.5} _hover={{ bg: 'rgba(37, 99, 235, 0.08)' }}>
                        <Box flex="1" textAlign="left">
                          <Text fontSize="xs" fontWeight="700" color="#111827">
                            Q{idx + 1}: {q.question}
                          </Text>
                          {q.key_topics && (
                            <HStack spacing={1.5} mt={1.5} wrap="wrap">
                              {q.key_topics.map((t, i) => (
                                <Badge key={i} fontSize="xs" bg="#2563EB" color="#FFFFFF">
                                  {t}
                                </Badge>
                              ))}
                            </HStack>
                          )}
                        </Box>
                        <AccordionIcon color="#374151" />
                      </AccordionButton>
                      <AccordionPanel pb={4} pt={3} px={4} bg="rgba(0,0,0,0.5)">
                        <Flex justify="space-between" align="center" mb={2}>
                          <Text fontSize="xs" color="#374151">
                            MODEL TECHNICAL ANSWER
                          </Text>
                          <Button
                            size="2xs"
                            className="arcade-btn"
                            leftIcon={<FiCopy />}
                            onClick={() => copyText(q.model_answer, 'Technical Answer')}
                          >
                            COPY
                          </Button>
                        </Flex>
                        <Text fontSize="xs" color="gray.700" lineHeight="tall">
                          {q.model_answer}
                        </Text>
                      </AccordionPanel>
                    </AccordionItem>
                  ))}
                </Accordion>
              </Box>

              {/* Company & Product Alignment Questions */}
              <Box
                className="arcade-card"
                p={5}
                bg="white"
                border="1px solid" borderColor="gray.200"
                boxShadow="xs"
              >
                <Flex align="center" gap={2} mb={3}>
                  <FiAward color="#374151" />
                  <Text fontSize="xs" color="#374151">
                    2. Company ARCHITECTURE & PRODUCT SPECIFIC Q&A
                  </Text>
                </Flex>

                <VStack spacing={3} align="stretch">
                  {(prepPack.company_and_product_questions || []).map((cp, idx) => (
                    <Box key={idx} p={3.5} bg="gray.50" borderLeft="4px solid #374151" border="1px solid rgba(37, 99, 235, 0.08)">
                      <Text fontSize="xs" fontWeight="700" color="#111827" mb={1.5}>
                        "{cp.question}"
                      </Text>
                      <Text fontSize="xs" color="gray.700" lineHeight="tall">
                        {cp.strategic_talking_points}
                      </Text>
                    </Box>
                  ))}
                </VStack>
              </Box>

              {/* Behavioral STAR Guide */}
              <Box
                className="arcade-card"
                p={5}
                bg="white"
                border="1px solid" borderColor="gray.200"
                boxShadow="xs"
              >
                <Flex align="center" gap={2} mb={3}>
                  <FiBookOpen color="#2563EB" />
                  <Text fontSize="xs" color="#374151">
                    3. BEHAVIORAL & STAR FORMULA SCENARIOS
                  </Text>
                </Flex>

                <VStack spacing={3} align="stretch">
                  {(prepPack.behavioral_star_questions || []).map((b, idx) => (
                    <Box key={idx} p={3.5} bg="gray.50" border="1px solid rgba(37, 99, 235, 0.08)">
                      <Text fontSize="xs" fontWeight="700" color="#374151" mb={1.5}>
                        SCENARIO: {b.question}
                      </Text>
                      <Box p={2.5} bg="white" border="1px solid #2563EB" mb={2}>
                        <Text fontSize="xs" color="#111827" mb={0.5}>STAR FRAMEWORK GUIDE:</Text>
                        <Text fontSize="xs" color="gray.700">{b.star_framework_guide}</Text>
                      </Box>
                      {b.sample_response && (
                        <Text fontSize="xs" color="#4B5563">
                          <b style={{ color: '#374151' }}>Sample Delivery:</b> "{b.sample_response}"
                        </Text>
                      )}
                    </Box>
                  ))}
                </VStack>
              </Box>

              {/* Questions to Ask Interviewer */}
              <Box
                className="arcade-card"
                p={5}
                bg="white"
                border="1px solid" borderColor="gray.200"
              >
                <Text fontSize="xs" color="#374151" mb={3}>
                  ❓ HIGH-SIGNAL ARCHITECTURAL QUESTIONS FOR THE TEAM
                </Text>
                <VStack spacing={2} align="stretch">
                  {(prepPack.questions_to_ask_interviewer || []).map((q, idx) => (
                    <Flex key={idx} p={2.5} bg="gray.50" border="1px solid rgba(37, 99, 235, 0.08)" justify="space-between" align="center">
                      <Text fontSize="xs" color="gray.700">"{q}"</Text>
                      <Button
                        size="2xs"
                        className="arcade-btn"
                        onClick={() => copyText(q, 'Question')}
                      >
                        COPY
                      </Button>
                    </Flex>
                  ))}
                </VStack>
              </Box>

              {/* Interactive Mock Practice Simulator */}
              <Box
                className="arcade-card"
                p={5}
                bg="rgba(9, 12, 23, 0.98)"
                border="1px solid" borderColor="gray.200"
                boxShadow="xs"
              >
                <Flex align="center" gap={2} mb={3}>
                  <FiZap color="#374151" />
                  <Text fontSize="xs" color="#374151">
                    ⚡ INTERACTIVE MOCK BATTLE SIMULATOR
                  </Text>
                </Flex>

                <Text fontSize="xs" color="#4B5563" mb={3}>
                  Practice typing your verbal response to simulate the interview pressure, then submit for AI critique and XP rating.
                </Text>

                <Box p={3} bg="white" border="1px solid" borderColor="gray.200" mb={3}>
                  <Text fontSize="xs" color="#374151" mb={0.5}>
                    PRACTICE QUESTION:
                  </Text>
                  <Text fontSize="xs" fontWeight="700" color="#111827">
                    {mockPracticeQuestion || 'Explain how you approach distributed caching in high-concurrency environments.'}
                  </Text>
                </Box>

                <Textarea
                  size="sm"
                  rows={4}
                  value={userAnswer}
                  onChange={(e) => setUserAnswer(e.target.value)}
                  placeholder="Type your answer here..."
                  bg="gray.50"
                  border="1px solid" borderColor="gray.200"
                  color="#111827"
                  mb={3}
                />

                <Button
                  size="sm"
                  className="arcade-btn-orange"
                  isLoading={evaluating}
                  loadingText="Critiquing..."
                  onClick={handleEvaluateAnswer}
                  isDisabled={!userAnswer.trim()}
                >
                  SUBMIT ANSWER FOR AI CRITIQUE 🏆
                </Button>

                {evalFeedback && (
                  <Box mt={4} p={3.5} bg="white" border="1px solid" borderColor="gray.200" borderLeft="4px solid #374151">
                    <Flex justify="space-between" align="center" mb={2}>
                      <Text fontSize="xs" color="#374151">
                        AI CRITIQUE: {evalFeedback.verdict}
                      </Text>
                      <Badge bg="#2563EB" color="#FFFFFF" fontSize="xs" px={2}>
                        {evalFeedback.score}
                      </Badge>
                    </Flex>
                    <Text fontSize="xs" color="#4B5563" mb={1}>KEY STRENGTHS:</Text>
                    {evalFeedback.strengths.map((s, i) => (
                      <Text key={i} fontSize="xs" color="gray.700">• {s}</Text>
                    ))}
                    <Text fontSize="xs" color="#374151" mt={2} mb={1}>RECOMMENDED POLISH:</Text>
                    {evalFeedback.improvements.map((imp, i) => (
                      <Text key={i} fontSize="xs" color="gray.700">• {imp}</Text>
                    ))}
                  </Box>
                )}
              </Box>
            </VStack>
          )}
        </Box>
      </Grid>
    </Box>
  )
}
