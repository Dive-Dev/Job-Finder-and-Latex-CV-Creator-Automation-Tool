import React, { useState, useEffect, useRef } from 'react'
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
  Progress,
  useToast,
  FormControl,
  FormLabel,
  Table,
  Thead,
  Tbody,
  Tr,
  Th,
  Td,
  Code,
  Tag,
} from '@chakra-ui/react'
import {
  FiCpu,
  FiPlay,
  FiSquare,
  FiRefreshCw,
  FiExternalLink,
  FiFileText,
  FiMail,
} from 'react-icons/fi'
import { api } from '../api'
import { detectCountry, getCountryFlag, getUniqueCountries, filterAndSortJobs, MATCH_PERCENT_OPTIONS } from '../utils/locationHelper'

import DiscoveryTab from './DiscoveryTab'

export default function AgentTab({ initialMode = 'agent', userProfile, onNavigateTab, refreshJobs, onSelectJobForCv, onSelectJobForCoverLetter, onOpenOutreachForContact, onFindHrForCompany }) {
  const toast = useToast()
  const terminalBottomRef = useRef(null)
  const [workspaceMode, setWorkspaceMode] = useState(initialMode)

  useEffect(() => {
    setWorkspaceMode(initialMode)
  }, [initialMode])

  // Mission Config
  const [targetRoles, setTargetRoles] = useState('Junior Full-Stack Developer, SDE 1, Associate Software Engineer, Junior Backend Developer, Associate AI Engineer, GenAI Developer, Solutions Analyst, Junior Data Analyst')
  const [targetCompanies, setTargetCompanies] = useState('Amazon, Walmart Global Tech, Visa, PhonePe, Razorpay, Swiggy')
  const [targetLocation, setTargetLocation] = useState('Bengaluru, Karnataka, India')
  const [minThreshold, setMinThreshold] = useState('75')
  const [maxJobs, setMaxJobs] = useState('50')
  const [autoTailor, setAutoTailor] = useState(true)
  const [autoHr, setAutoHr] = useState(true)
  const [autoPipeline, setAutoPipeline] = useState(true)
  const [countryFilter, setCountryFilter] = useState('All')
  const [matchFilter, setMatchFilter] = useState('all')
  const [sortBy, setSortBy] = useState('date_desc')

  // LLM Config
  const [llmProvider, setLlmProvider] = useState('ollama')
  const [llmUrl, setLlmUrl] = useState('http://localhost:11434')
  const [llmModel, setLlmModel] = useState('qwen2.5:0.5b')
  const [testingModel, setTestingModel] = useState(false)
  const [savingConfig, setSavingConfig] = useState(false)
  const [modelStatus, setModelStatus] = useState(null)
  const [detectedModels, setDetectedModels] = useState([])

  // Agent State & Polling
  const [agentStatus, setAgentStatus] = useState({
    state: 'idle',
    progress_pct: 0,
    phase_num: 1,
    current_phase: 'Phase 1/6',
    current_step: 'Ready to start',
    logs: [],
    deliverables: [],
    hr_leads: [],
    stats: { vacancies_crawled: 0, evaluated_count: 0, high_match_count: 0, tailored_count: 0 },
  })

  const deliverables = agentStatus?.deliverables || []
  const uniqueCountries = React.useMemo(() => getUniqueCountries(deliverables), [deliverables])
  const displayedDeliverables = React.useMemo(() => filterAndSortJobs(deliverables, { countryFilter, minMatch: matchFilter, sortBy }), [deliverables, countryFilter, matchFilter, sortBy])

  // Load Initial Status and Config
  useEffect(() => {
    loadInitialConfig()
    loadInitialStatus()
  }, [])

  // Auto-scroll terminal
  useEffect(() => {
    terminalBottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [agentStatus?.logs?.length])

  // Polling loop when running
  useEffect(() => {
    let interval = null
    if (agentStatus.state === 'running') {
      interval = setInterval(async () => {
        try {
          const res = await api.getAgentStatus()
          if (res) {
            setAgentStatus(res)
            if (res.state === 'completed') {
              if (refreshJobs) refreshJobs()
              toast({
                title: 'Job Search Complete',
                description: `Discovered ${res.stats?.high_match_count || 0} high-match jobs.`,
                status: 'success',
                duration: 5000,
              })
            } else if (res.state === 'failed') {
              toast({
                title: 'Agent Error',
                description: res.error || 'Agent encountered an error',
                status: 'error',
                duration: 5000,
              })
            }
          }
        } catch (e) {
          console.warn('Poll error:', e)
        }
      }, 1500)
    }
    return () => clearInterval(interval)
  }, [agentStatus.state])

  const loadInitialConfig = async () => {
    try {
      const res = await api.getAgentConfig()
      if (res && res.config) {
        const c = res.config
        setTargetRoles(c.target_roles || 'Software Engineer, Backend Developer, SDE-1')
        setTargetCompanies(c.target_companies || 'Amazon, Walmart Global Tech, Visa, PhonePe')
        setTargetLocation(c.target_location || 'Bengaluru, Karnataka, India')
        setMinThreshold(String(c.min_match_threshold || 75))
        setAutoTailor(c.auto_tailor_resumes !== false)
        setAutoHr(c.auto_scout_hr !== false)
        setAutoPipeline(c.auto_sync_pipeline !== false)
        setLlmProvider(c.llm_provider || 'ollama')
        setLlmUrl(c.llm_base_url || 'http://localhost:11434')
        setLlmModel(c.llm_model || 'qwen2.5:0.5b')
      }
    } catch (e) {
      console.warn('Failed to load agent config:', e)
    }
  }

  const loadInitialStatus = async () => {
    try {
      const res = await api.getAgentStatus()
      if (res) setAgentStatus(res)
    } catch (e) {
      console.warn('Failed to load agent status:', e)
    }
  }

  const handleTestLocalModel = async () => {
    setTestingModel(true)
    setModelStatus(null)
    setDetectedModels([])
    try {
      const res = await api.testAgentLlm({
        provider: llmProvider,
        base_url: llmUrl,
        model: llmModel
      })
      if (res.connected) {
        setModelStatus({ connected: true, msg: `Online! Response latency: ${res.latency_ms}ms` })
        setDetectedModels(res.available_models || [])
        toast({ title: 'Local Model Online!', description: `Connected to ${llmModel} (${res.latency_ms}ms)`, status: 'success', duration: 2500 })
      } else {
        setModelStatus({ connected: false, msg: res.error || 'Connection failed' })
        toast({ title: 'Local Model Offline', description: res.error, status: 'warning', duration: 4000 })
      }
    } catch (err) {
      setModelStatus({ connected: false, msg: err.message })
      toast({ title: 'Connection Probe Error', description: err.message, status: 'error', duration: 4000 })
    } finally {
      setTestingModel(false)
    }
  }

  const handleSaveLlmConfig = async () => {
    setSavingConfig(true)
    try {
      await api.saveAgentConfig({
        llm_provider: llmProvider,
        llm_base_url: llmUrl,
        llm_model: llmModel,
      })
      toast({ title: 'Configuration Saved to Config!', status: 'success', duration: 2000 })
    } catch (err) {
      toast({ title: 'Save Failed', description: err.message, status: 'error' })
    } finally {
      setSavingConfig(false)
    }
  }

  const handleLaunchMission = async () => {
    try {
      const payload = {
        target_roles: targetRoles,
        target_companies: targetCompanies,
        target_location: targetLocation,
        min_match_threshold: parseInt(minThreshold),
        max_jobs: parseInt(maxJobs),
        auto_tailor_resumes: autoTailor,
        auto_scout_hr: autoHr,
        auto_sync_pipeline: autoPipeline,
        llm_provider: llmProvider,
        llm_base_url: llmUrl,
        llm_model: llmModel,
      }
      const res = await api.startAgent(payload)
      if (res.success) {
        setAgentStatus(prev => ({ ...prev, state: 'running', progress_pct: 5, current_step: 'Initializing Agent...' }))
        toast({ title: 'AUTONOMOUS Agent LAUNCHED!', description: 'Running multi-phase pipeline in background.', status: 'success', duration: 3500 })
      } else {
        toast({ title: 'Launch Failed', description: res.error, status: 'error' })
      }
    } catch (err) {
      toast({ title: 'Error launching Agent', description: err.message, status: 'error' })
    }
  }

  const handleStopMission = async () => {
    try {
      await api.stopAgent()
      toast({ title: 'Abort Signal Sent', status: 'info', duration: 3000 })
    } catch (err) {
      toast({ title: 'Failed to stop Agent', description: err.message, status: 'error' })
    }
  }

  const applyPreset = (preset) => {
    if (preset === 'full_hunt') {
      setTargetRoles('Software Engineer, Backend Developer, SDE-1, Python Developer')
      setTargetCompanies('Amazon, Walmart Global Tech, Visa, PhonePe, Razorpay, Swiggy, Flipkart')
      setMinThreshold('75')
      setAutoTailor(true)
      setAutoHr(true)
      setAutoPipeline(true)
    } else if (preset === 'target_companies') {
      setTargetRoles('SDE-1, Backend Developer, Software Engineer')
      setTargetCompanies('Amazon, Walmart Global Tech, Visa, PhonePe')
      setMinThreshold('70')
      setAutoTailor(true)
      setAutoHr(true)
      setAutoPipeline(true)
    } else if (preset === 'fast_tailor') {
      setTargetRoles('Software Engineer')
      setTargetCompanies('Amazon, PhonePe')
      setMinThreshold('65')
      setAutoTailor(true)
      setAutoHr(false)
      setAutoPipeline(true)
    } else if (preset === 'india_tech') {
      setTargetRoles('Software Engineer, Backend Developer, SDE-1, Full Stack Developer, Python Developer')
      setTargetCompanies('Amazon, Razorpay, Zepto, Swiggy, PhonePe, Flipkart, Freshworks, Postman')
      setTargetLocation('Bengaluru, Karnataka, India')
      setMinThreshold('75')
      setMaxJobs('100')
      setAutoTailor(true)
      setAutoHr(true)
      setAutoPipeline(true)
    } else if (preset === 'germany_tech') {
      setTargetRoles('Software Engineer, Backend Engineer, Python Developer, Full Stack Developer, Entwickler')
      setTargetCompanies('SAP, Zalando, N26, Personio, Celonis, Delivery Candidate, SumUp, GetYourGuide, DeepL')
      setTargetLocation('Berlin, Munich, Germany')
      setMinThreshold('70')
      setMaxJobs('100')
      setAutoTailor(true)
      setAutoHr(true)
      setAutoPipeline(true)
    } else if (preset === 'dual_market') {
      setTargetRoles('Software Engineer, Backend Developer, Python Developer, Full Stack Developer')
      setTargetCompanies('Razorpay, Zepto, Swiggy, Amazon, SAP, Zalando, N26, Personio, Celonis')
      setTargetLocation('Bengaluru, India, Berlin, Munich, Germany')
      setMinThreshold('72')
      setMaxJobs('100')
      setAutoTailor(true)
      setAutoHr(true)
      setAutoPipeline(true)
    }
    toast({ title: 'Preset Config Loaded', status: 'info', duration: 2000 })
  }

  const phaseNames = [
    '1. Init & Local LLM',
    '2. Portal Crawl',
    '3. Local Model Eval',
    '4. LaTeX CV Tailor',
    '5. HR & Referral Scout',
    '6. Pipeline Sync'
  ]

  const isRunning = agentStatus.state === 'running'

  return (
    <Box maxW="1500px" mx="auto" py={2}>
      {/* Unified Mode Switcher: Autonomous Agent + Live ATS & LinkedIn Discovery */}
      <HStack spacing={2} mb={4} wrap="wrap">
        <Button
          size="sm"
          bg={workspaceMode === 'agent' ? '#2563EB' : 'transparent'}
          color={workspaceMode === 'agent' ? '#FFFFFF' : 'var(--arcade-text-main, #111827)'}
          variant={workspaceMode === 'agent' ? 'solid' : 'outline'}
          _hover={{ bg: workspaceMode === 'agent' ? '#1D4ED8' : undefined }}
          onClick={() => setWorkspaceMode('agent')}
        >
          Autonomous Job Agent
        </Button>
        <Button
          size="sm"
          bg={workspaceMode === 'discovery' ? '#2563EB' : 'transparent'}
          color={workspaceMode === 'discovery' ? '#FFFFFF' : 'var(--arcade-text-main, #111827)'}
          variant={workspaceMode === 'discovery' ? 'solid' : 'outline'}
          _hover={{ bg: workspaceMode === 'discovery' ? '#1D4ED8' : undefined }}
          onClick={() => setWorkspaceMode('discovery')}
        >
          Live ATS &amp; LinkedIn Discovery
        </Button>
      </HStack>

      {workspaceMode === 'discovery' ? (
        <DiscoveryTab
          userProfile={userProfile}
          refreshJobs={refreshJobs}
          onSelectJobForCv={onSelectJobForCv}
          onSelectJobForCoverLetter={onSelectJobForCoverLetter}
          onFindHrForCompany={onFindHrForCompany}
        />
      ) : (
      <>
      {/* Candidate Agent Banner */}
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
              <Text fontSize="lg" fontWeight="700" color="gray.900">
                Autonomous Job Agent
              </Text>
              <Badge
                bg={isRunning ? '#2563EB' : agentStatus.state === 'completed' ? '#374151' : '#2563EB'}
                color="#FFFFFF"
                fontSize="xs"
                px={2}
                py={0.5}
              >
                {isRunning ? 'Running' : agentStatus.state === 'completed' ? 'Complete' : 'Ready'}
              </Badge>
            </HStack>
            <Text fontSize="xs" color="gray.600" mt={1}>
              Autonomous end-to-end Job Agent: Crawls target portals, executes deep evaluation with your <b>Local CPU Model</b> (Qwen 0.5b / Ollama), crafts tailored ATS LaTeX resumes, and scouts verified recruiter leads into your pipeline tracker.
            </Text>
          </Box>

          <HStack spacing={2}>
            <Badge
              bg="rgba(229, 231, 235, 0.6)"
              color="#374151"
              border="1px solid #374151"
              p={2}
              fontSize="xs"
            >
              CPU ENGINE: {llmProvider.toUpperCase()} ({llmModel})
            </Badge>
          </HStack>
        </Flex>
      </Box>

      {/* Grid: Directives (Left) & Local Model Settings (Right) */}
      <Grid templateColumns={{ base: '1fr', lg: '1fr 1fr' }} gap={6} mb={6}>
        {/* Left: Mission Directives */}
        <Box
          className="arcade-card"
          p={5}
          bg="white"
          border="1px solid" borderColor="gray.200"
          boxShadow="xs"
        >
          <Text fontSize="sm" fontWeight="600" color="#2563EB" mb={3}>
            Target Configuration
          </Text>

          {/* Presets */}
          <HStack spacing={2} mb={4} wrap="wrap">
            <Text fontSize="xs" fontWeight="600" color="#4B5563">Presets:</Text>
            <Button size="xs" className="arcade-btn" onClick={() => applyPreset('india_tech')}>🇮🇳 India Tech</Button>
            <Button size="xs" className="arcade-btn" onClick={() => applyPreset('germany_tech')}>🇩🇪 Germany Tech</Button>
            <Button size="xs" className="arcade-btn" onClick={() => applyPreset('dual_market')}>🇮🇳+🇩🇪 Dual Market</Button>
            <Button size="xs" className="arcade-btn" onClick={() => applyPreset('full_hunt')}>Full Auto</Button>
            <Button size="xs" className="arcade-btn" onClick={() => applyPreset('target_companies')}>Top Companies</Button>
            <Button size="xs" className="arcade-btn" onClick={() => applyPreset('fast_tailor')}>Fast Tailor</Button>
          </HStack>

          <VStack spacing={3} align="stretch">
            <FormControl isRequired>
              <FormLabel fontSize="xs" color="gray.700" mb={1}>TARGET ROLES</FormLabel>
              <Input
                size="sm"
                value={targetRoles}
                onChange={(e) => setTargetRoles(e.target.value)}
                isDisabled={isRunning}
                bg="gray.50"
                border="1px solid" borderColor="gray.200"
                color="#111827"
              />
            </FormControl>

            <FormControl>
              <FormLabel fontSize="xs" color="gray.700" mb={1}>TARGET Companies (COMPANIES)</FormLabel>
              <Input
                size="sm"
                value={targetCompanies}
                onChange={(e) => setTargetCompanies(e.target.value)}
                isDisabled={isRunning}
                bg="gray.50"
                border="1px solid" borderColor="gray.200"
                color="#111827"
              />
            </FormControl>

            <HStack spacing={3}>
              <FormControl flex={1.3}>
                <FormLabel fontSize="xs" color="gray.700" mb={1}>LOCATION SCOPE</FormLabel>
                <Select
                  size="sm"
                  value={targetLocation.trim().toLowerCase() === 'india' ? 'country' : 'city'}
                  onChange={(e) => {
                    if (e.target.value === 'country') setTargetLocation('India')
                    else if (targetLocation.trim().toLowerCase() === 'india' || !targetLocation.trim()) setTargetLocation('Bengaluru, Karnataka, India')
                  }}
                  isDisabled={isRunning}
                  bg="gray.50"
                  border="1px solid" borderColor="gray.200"
                  color="#111827"
                >
                  <option value="city">Specific City / Place</option>
                  <option value="country">Country-wide (India)</option>
                </Select>
              </FormControl>
              <FormControl flex={2}>
                <FormLabel fontSize="xs" color="gray.700" mb={1}>CITY / PLACE / COUNTRY</FormLabel>
                <Input
                  size="sm"
                  value={targetLocation}
                  onChange={(e) => setTargetLocation(e.target.value)}
                  isDisabled={isRunning}
                  bg="gray.50"
                  border="1px solid" borderColor="gray.200"
                  color="#111827"
                />
              </FormControl>
              <FormControl flex={1.2}>
                <FormLabel fontSize="xs" color="gray.700" mb={1}>Min Match %</FormLabel>
                <Select
                  size="sm"
                  value={minThreshold}
                  onChange={(e) => setMinThreshold(e.target.value)}
                  isDisabled={isRunning}
                  bg="gray.50"
                  border="1px solid" borderColor="gray.200"
                  color="#111827"
                >
                  <option value="60">60% Match</option>
                  <option value="70">70% Match</option>
                  <option value="75">75% Match (Standard)</option>
                  <option value="85">85% Match (Strict)</option>
                </Select>
              </FormControl>
              <FormControl flex={1.2}>
                <FormLabel fontSize="xs" color="gray.700" mb={1}>MAX Jobs</FormLabel>
                <Select
                  size="sm"
                  value={maxJobs}
                  onChange={(e) => setMaxJobs(e.target.value)}
                  isDisabled={isRunning}
                  bg="gray.50"
                  border="1px solid" borderColor="gray.200"
                  color="#111827"
                >
                  <option value="25">25 Jobs</option>
                  <option value="50">50 Jobs</option>
                  <option value="100">100 Jobs</option>
                  <option value="250">250 Jobs</option>
                  <option value="500">500 Jobs</option>
                  <option value="1000">1000 Jobs (Max)</option>
                </Select>
              </FormControl>
            </HStack>

            <Box bg="var(--surface-sub)" p={3} border="1px solid rgba(37, 99, 235, 0.08)">
              <Text fontSize="xs" color="#374151" mb={2}>AUTOPILOT CAPABILITIES:</Text>
              <VStack align="start" spacing={1.5}>
                <Checkbox size="sm" isChecked={autoTailor} onChange={(e) => setAutoTailor(e.target.checked)}>
                  <Text fontSize="xs" color="gray.700">Auto-tailor ATS LaTeX Resumes for top Jobs</Text>
                </Checkbox>
                <Checkbox size="sm" isChecked={autoHr} onChange={(e) => setAutoHr(e.target.checked)}>
                  <Text fontSize="xs" color="gray.700">Auto-discover HR talent scouts & draft referral pitches</Text>
                </Checkbox>
                <Checkbox size="sm" isChecked={autoPipeline} onChange={(e) => setAutoPipeline(e.target.checked)}>
                  <Text fontSize="xs" color="gray.700">Auto-sync opportunities into pipeline tracker</Text>
                </Checkbox>
              </VStack>
            </Box>

            <HStack spacing={3} pt={2}>
              {!isRunning ? (
                <Button className="arcade-btn-orange" size="md" flex={1} leftIcon={<FiPlay />} onClick={handleLaunchMission}>
                  Launch Autonomous Agent
                </Button>
              ) : (
                <Button bg="#d9534f" color="#111827" border="2px solid #111827" size="md" flex={1} leftIcon={<FiSquare />} onClick={handleStopMission}>
                  Stop Agent
                </Button>
              )}
            </HStack>
          </VStack>
        </Box>

        {/* Right: Local Model Configuration */}
        <Box
          className="arcade-card"
          p={5}
          bg="white"
          border="1px solid" borderColor="gray.200"
          boxShadow="xs"
        >
          <Text fontSize="xs" color="#374151" mb={2}>
            🖥️ LOCAL CPU ENGINE CONFIGURATION
          </Text>
          <Text fontSize="xs" color="#4B5563" mb={3}>
            Run 100% private, free AI evaluations via Ollama daemon.
          </Text>

          <VStack spacing={3} align="stretch">
            <FormControl>
              <FormLabel fontSize="xs" color="gray.700" mb={1}>ENGINE PROVIDER</FormLabel>
              <Select
                size="sm"
                value={llmProvider}
                onChange={(e) => {
                  setLlmProvider(e.target.value)
                  if (e.target.value === 'ollama') {
                    setLlmUrl('http://localhost:11434')
                    setLlmModel('qwen2.5:0.5b')
                  }
                }}
                bg="gray.50"
                border="1px solid" borderColor="gray.200"
                color="#111827"
              >
                <option value="ollama">Ollama (Native Local Daemon: localhost:11434)</option>
                <option value="local_openai">LM Studio / Local OpenAI (localhost:1234/v1)</option>
                <option value="gemini">Google Gemini 1.5 Flash (Cloud Fallback)</option>
              </Select>
            </FormControl>

            <HStack spacing={3}>
              <FormControl flex={2}>
                <FormLabel fontSize="xs" color="gray.700" mb={1}>BASE URL</FormLabel>
                <Input
                  size="sm"
                  value={llmUrl}
                  onChange={(e) => setLlmUrl(e.target.value)}
                  bg="gray.50"
                  border="1px solid" borderColor="gray.200"
                  color="#111827"
                />
              </FormControl>
              <FormControl flex={1.5}>
                <FormLabel fontSize="xs" color="gray.700" mb={1}>MODEL NAME</FormLabel>
                <Input
                  size="sm"
                  value={llmModel}
                  onChange={(e) => setLlmModel(e.target.value)}
                  bg="gray.50"
                  border="1px solid" borderColor="gray.200"
                  color="#111827"
                />
              </FormControl>
            </HStack>

            <HStack spacing={2} pt={1}>
              <Button
                size="sm"
                className="arcade-btn"
                leftIcon={<FiRefreshCw className={testingModel ? 'spin' : ''} />}
                isLoading={testingModel}
                onClick={handleTestLocalModel}
              >
                PROBE MODEL 🔍
              </Button>
              <Button
                size="sm"
                className="arcade-btn-orange"
                isLoading={savingConfig}
                onClick={handleSaveLlmConfig}
              >
                SAVE CONFIG
              </Button>
            </HStack>

            {/* Status Message Card */}
            <Box bg="var(--surface-sub)" p={3} border="1px solid rgba(37, 99, 235, 0.08)">
              <Flex align="center" gap={2} mb={1}>
                {modelStatus?.connected ? (
                  <Text fontSize="xs" color="#374151">✅ ONLINE & RESPONSIVE</Text>
                ) : (
                  <Text fontSize="xs" color="#2563EB">🔍 LOCAL ENGINE STATUS</Text>
                )}
              </Flex>
              <Text fontSize="xs" color="gray.700">
                {modelStatus?.msg || 'Click "Probe Model" to verify Ollama daemon responsiveness.'}
              </Text>
              {detectedModels.length > 0 && (
                <Box mt={2}>
                  <Text fontSize="xs" color="#4B5563" mb={1}>DETECTED MODELS (CLICK TO SELECT):</Text>
                  <HStack spacing={1.5} wrap="wrap">
                    {detectedModels.map((m) => (
                      <Badge
                        key={m}
                        fontSize="xs"
                        bg="#2563EB"
                        color="#111827"
                        cursor="pointer"
                        onClick={() => setLlmModel(m)}
                      >
                        {m}
                      </Badge>
                    ))}
                  </HStack>
                </Box>
              )}
            </Box>
          </VStack>
        </Box>
      </Grid>

      {/* Live Mission Telemetry & Terminal */}
      <Box
        className="arcade-card"
        mb={6}
        p={5}
        bg="white"
        border="1px solid" borderColor="gray.200"
        boxShadow="xs"
      >
        <Flex justify="space-between" align="center" mb={3} wrap="wrap" gap={2}>
          <Box>
            <Text fontSize="xs" color="#374151">
              📡 LIVE Agent TELEMETRY
            </Text>
            <Text fontSize="xs" color="gray.800" fontWeight="600" mt={0.5}>
              {agentStatus.current_phase || 'Phase 1/6'}: <span style={{ color: '#374151' }}>{agentStatus.current_step}</span>
            </Text>
          </Box>
          <Badge bg="#2563EB" color="#FFFFFF" fontSize="xs" px={3} py={1}>
            {agentStatus.progress_pct || 0}% COMPLETE
          </Badge>
        </Flex>

        <Box className="arcade-hp-bar" h="10px" mb={4}>
          <Box className="arcade-hp-fill" w={`${agentStatus.progress_pct || 0}%`} />
        </Box>

        {/* Phase Pills */}
        <HStack spacing={2} mb={4} wrap="wrap">
          {phaseNames.map((name, idx) => {
            const num = idx + 1
            const currentNum = agentStatus.phase_num || 1
            const isPast = num < currentNum
            const isCurrent = num === currentNum
            return (
              <Badge
                key={name}
                fontSize="xs"
                px={2}
                py={1}
                bg={isCurrent ? '#2563EB' : isPast ? '#2563EB' : 'rgba(37, 99, 235, 0.08)'}
                color={isCurrent || isPast ? '#111827' : 'gray.400'}
                border={isCurrent ? '1px solid #374151' : 'none'}
              >
                {name}
              </Badge>
            )
          })}
        </HStack>

        {/* Execution Telemetry Log */}
        <Box
          bg="var(--surface-sub)"
          border="1px solid"
          borderColor="var(--arcade-border-color)"
          borderRadius="lg"
          p={3.5}
          className="font-mono"
          fontSize="xs"
          maxH="240px"
          overflowY="auto"
        >
          <Flex justify="space-between" align="center" pb={2} mb={2} borderBottom="1px solid" borderColor="#E5E7EB">
            <HStack spacing={2}>
              <Box w="7px" h="7px" borderRadius="full" bg="#2563EB" />
              <Text fontSize="xs" fontWeight="600" color="#374151">Execution Log</Text>
            </HStack>
            <Button size="xs" variant="ghost" color="#374151" onClick={() => setAgentStatus(prev => ({ ...prev, logs: [] }))}>Clear</Button>
          </Flex>

          <VStack align="stretch" spacing={1}>
            {agentStatus.logs && agentStatus.logs.length > 0 ? (
              agentStatus.logs.map((log, i) => (
                <Flex key={i} gap={2} fontSize="11px">
                  <Text color="gray.600">[{log.timestamp || '00:00:00'}]</Text>
                  <Text
                    fontWeight="700"
                    color={
                      log.level === 'success'
                        ? '#374151'
                        : log.level === 'warning'
                        ? '#2563EB'
                        : log.level === 'error'
                        ? '#f43f5e'
                        : '#2563EB'
                    }
                  >
                    [{(log.level || 'INFO').toUpperCase()}]
                  </Text>
                  <Text color="#111827">{log.message}</Text>
                </Flex>
              ))
            ) : (
              <Text color="#4B5563">Agent ready. Click Launch to start job search.</Text>
            )}
            <div ref={terminalBottomRef} />
          </VStack>
        </Box>
      </Box>

      {/* Deliverables Section */}
      {agentStatus.deliverables && agentStatus.deliverables.length > 0 && (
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
                  Matched Jobs & Tailored Resumes ({displayedDeliverables.length} / {agentStatus.deliverables.length} items)
                </Text>
                <Text fontSize="xs" color="#4B5563">
                  Resumes tailored with STAR formula bullet points ready for application.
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
                  title="Sort Deliverables"
                >
                  <option value="location_asc">Location (A → Z)</option>
                  <option value="location_desc">Location (Z → A)</option>
                  <option value="country_asc">Country (A → Z)</option>
                  <option value="match_desc">Match % (High → Low)</option>
                  <option value="company_asc">Company (A → Z)</option>
                  <option value="title_asc">Role (A → Z)</option>
                  <option value="date_desc">Newest</option>
                </Select>

                <Button size="sm" className="arcade-btn-orange" onClick={() => onNavigateTab('pipeline')}>
                  Pipeline Tracker
                </Button>
              </HStack>
            </Flex>

            <Box overflowX="auto" border="1px solid" borderColor="gray.200" borderRadius="sm">
              <Table variant="simple" size="sm">
                <Thead bg="gray.50">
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
                      OPPORTUNITY {sortBy === 'title_asc' ? '▲' : '↕'}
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
                        <Text>LOCATION</Text>
                        <Badge bg="#2563EB" color="#FFFFFF" fontSize="xs" px={1}>
                          {sortBy === 'location_asc' ? 'LOC ▲' : sortBy === 'location_desc' ? 'LOC ▼' : sortBy === 'country_asc' ? 'CTRY ▲' : '↕'}
                        </Badge>
                      </HStack>
                    </Th>
                    <Th color="#374151" borderColor="rgba(37, 99, 235, 0.08)">LATEX RESUME</Th>
                    <Th color="#374151" textAlign="right" borderColor="rgba(37, 99, 235, 0.08)">ACTIONS</Th>
                  </Tr>
                </Thead>
                <Tbody>
                  {displayedDeliverables.map((job) => {
                    const score = job.match_score || 75
                    const countryName = detectCountry(job.location)
                    const countryFlag = getCountryFlag(countryName)
                    return (
                      <Tr key={job.id || job.title} _hover={{ bg: 'rgba(37, 99, 235, 0.08)' }}>
                        <Td borderColor="rgba(37, 99, 235, 0.08)">
                          <Box w="90px">
                            <Text fontSize="xs" color="#374151" mb={0.5}>{score}% Match</Text>
                            <Box className="arcade-hp-bar" h="8px">
                              <Box className="arcade-hp-fill" w={`${score}%`} />
                            </Box>
                          </Box>
                        </Td>
                        <Td borderColor="rgba(37, 99, 235, 0.08)">
                          <Text fontWeight="700" color="gray.900">{job.title}</Text>
                        </Td>
                        <Td borderColor="rgba(37, 99, 235, 0.08)">
                          <Text fontSize="xs" color="#374151">{job.company}</Text>
                        </Td>
                        <Td color="gray.700" fontSize="xs" borderColor="rgba(37, 99, 235, 0.08)">
                          <VStack align="start" spacing={1}>
                            <HStack spacing={1}>
                              <Text fontSize="xs">{countryFlag}</Text>
                              <Text isTruncated maxW="150px" title={job.location || 'Remote'}>
                                {job.location || 'Bengaluru, India'}
                              </Text>
                            </HStack>
                            <Badge fontSize="xs" bg="rgba(37, 99, 235, 0.08)" color="#2563EB">
                              {countryName}
                            </Badge>
                          </VStack>
                        </Td>
                      <Td borderColor="rgba(37, 99, 235, 0.08)">
                        {job.tailored_tex ? (
                          <HStack spacing={1.5}>
                            <Button
                              size="xs"
                              className="arcade-btn"
                              leftIcon={<FiFileText />}
                              onClick={() => onSelectJobForCv(job.id, job.tailored_tex)}
                            >
                              STUDIO
                            </Button>
                          </HStack>
                        ) : (
                          <Text fontSize="xs" color="#4B5563">STANDARD CV</Text>
                        )}
                      </Td>
                      <Td textAlign="right" borderColor="rgba(37, 99, 235, 0.08)">
                        <HStack spacing={1.5} justify="flex-end">
                          <Button
                            size="xs"
                            className="arcade-btn-orange"
                            leftIcon={<FiMail />}
                            onClick={() => onSelectJobForCoverLetter(job)}
                          >
                            LETTER
                          </Button>
                          {job.apply_url && (
                            <Button
                              as="a"
                              href={job.apply_url}
                              target="_blank"
                              size="xs"
                              className="arcade-btn-yellow"
                            >
                              APPLY ↗
                            </Button>
                          )}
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
      </>
      )}
    </Box>
  )
}
