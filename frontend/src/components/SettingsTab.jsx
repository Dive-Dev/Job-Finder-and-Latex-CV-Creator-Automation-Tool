import React, { useState, useEffect } from 'react'
import {
  Box,
  Heading,
  Text,
  Button,
  Input,
  VStack,
  HStack,
  useToast,
  FormControl,
  FormLabel,
  Badge,
  Flex,
  SimpleGrid,
} from '@chakra-ui/react'
import { FiSave, FiMail, FiCpu, FiCheckCircle, FiRefreshCw } from 'react-icons/fi'
import { api } from '../api'

export default function SettingsTab() {
  const toast = useToast()

  // General Settings
  const [sheetName, setSheetName] = useState('Job Tracker')
  const [geminiKey, setGeminiKey] = useState('')
  const [saving, setSaving] = useState(false)

  // SMTP Settings
  const [smtpHost, setSmtpHost] = useState('smtp.gmail.com')
  const [smtpPort, setSmtpPort] = useState('587')
  const [smtpUser, setSmtpUser] = useState('')
  const [smtpPassword, setSmtpPassword] = useState('')
  const [smtpFromName, setSmtpFromName] = useState('Divesh S')
  const [testingSmtp, setTestingSmtp] = useState(false)
  const [smtpStatus, setSmtpStatus] = useState(null)

  // Auto-Training State
  const [trainingProfile, setTrainingProfile] = useState(null)
  const [trainingActive, setTrainingActive] = useState(false)

  useEffect(() => {
    loadSettings()
    loadTrainStatus()
  }, [])

  const loadSettings = async () => {
    try {
      const cfg = await api.getSmtpConfig()
      if (cfg && cfg.config) {
        setSmtpHost(cfg.config.host || 'smtp.gmail.com')
        setSmtpPort(String(cfg.config.port || 587))
        setSmtpUser(cfg.config.user || '')
        setSmtpFromName(cfg.config.from_name || 'Karyanande AI Candidate')
      }
    } catch (e) {
      console.warn(e)
    }
  }

  const loadTrainStatus = async () => {
    try {
      const res = await api.getAgentTrainStatus()
      if (res && res.training_profile) {
        setTrainingProfile(res.training_profile)
      }
    } catch (e) {
      console.warn(e)
    }
  }

  const handleSave = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      const payload = {
        google_sheet_name: sheetName,
        smtp_host: smtpHost,
        smtp_port: smtpPort,
        smtp_user: smtpUser,
        smtp_from_name: smtpFromName,
      }
      if (geminiKey) payload.gemini_api_key = geminiKey
      if (smtpPassword) payload.smtp_password = smtpPassword
      const res = await api.saveSettings(payload)
      if (res.success) {
        toast({ title: 'Settings saved successfully', status: 'success', duration: 2500 })
      }
    } catch (err) {
      toast({ title: 'Failed saving settings', description: err.message, status: 'error' })
    } finally {
      setSaving(false)
    }
  }

  const handleTestSmtp = async () => {
    setTestingSmtp(true)
    setSmtpStatus(null)
    try {
      const res = await api.testSmtp({
        host: smtpHost,
        port: parseInt(smtpPort, 10),
        user: smtpUser,
        password: smtpPassword,
        use_tls: true
      })
      setSmtpStatus(res)
      toast({
        title: res.success ? 'SMTP Connected!' : 'SMTP Warning',
        description: res.message,
        status: res.success ? 'success' : 'warning',
        duration: 4000,
      })
    } catch (err) {
      toast({
        title: 'Connection Error',
        description: err.message,
        status: 'error',
      })
    } finally {
      setTestingSmtp(false)
    }
  }

  const handleTriggerTraining = async () => {
    setTrainingActive(true)
    try {
      const res = await api.trainAgent()
      if (res.success) {
        toast({
          title: 'AUTO-TRAINING CYCLE FINISHED!',
          description: `Pre & Post-processing optimized. Epoch ${res.epochs_completed} recorded.`,
          status: 'success',
          duration: 3500,
        })
        loadTrainStatus()
      }
    } catch (err) {
      toast({
        title: 'Training Failed',
        description: err.message,
        status: 'error',
      })
    } finally {
      setTrainingActive(false)
    }
  }

  return (
    <Box maxW="1100px" mx="auto" py={2}>
      {/* Header Banner */}
      <Box
        className="arcade-card"
        mb={6}
        p={5}
        bg="white"
        border="1px solid" borderColor="gray.200"
        boxShadow="xs"
      >
        <Text fontSize="lg" fontWeight="700" color="#111827">
          Settings &amp; Integrations
        </Text>
        <Text fontSize="xs" color="#4B5563" mt={1}>
          Configure your email account for outreach, optional Google Sheets sync, and AI preferences.
        </Text>
      </Box>

      <VStack spacing={6} align="stretch">
        {/* Section 1: Referral Email SMTP Configuration */}
        <Box
          className="arcade-card"
          p={6}
          bg="white"
          border="1px solid" borderColor="gray.200"
          boxShadow="xs"
        >
          <Flex justify="space-between" align="center" mb={4}>
            <HStack spacing={2}>
              <FiMail color="#374151" />
              <Text fontSize="sm" fontWeight="600" color="#111827">
                Email Sending Setup (Optional)
              </Text>
            </HStack>
            <Badge bg="#2563EB" color="#FFFFFF" fontSize="xs">
              Email Outreach
            </Badge>
          </Flex>

          <Text fontSize="xs" color="#4B5563" mb={4}>
            Enables 1-click automated delivery of personalized referral emails and cold pitches with attached PDF resumes.
          </Text>

          <SimpleGrid columns={{ base: 1, md: 2 }} spacing={4} mb={4}>
            <FormControl>
              <FormLabel fontSize="xs" color="gray.700">SMTP HOST</FormLabel>
              <Input size="sm" value={smtpHost} onChange={(e) => setSmtpHost(e.target.value)} bg="gray.50" border="1px solid rgba(37, 99, 235, 0.08)" color="#111827" />
            </FormControl>

            <FormControl>
              <FormLabel fontSize="xs" color="gray.700">SMTP PORT</FormLabel>
              <Input size="sm" value={smtpPort} onChange={(e) => setSmtpPort(e.target.value)} bg="gray.50" border="1px solid rgba(37, 99, 235, 0.08)" color="#111827" />
            </FormControl>

            <FormControl>
              <FormLabel fontSize="xs" color="gray.700">SENDER EMAIL (USERNAME)</FormLabel>
              <Input size="sm" value={smtpUser} onChange={(e) => setSmtpUser(e.target.value)} placeholder="your.email@gmail.com" bg="gray.50" border="1px solid rgba(37, 99, 235, 0.08)" color="#111827" />
            </FormControl>

            <FormControl>
              <FormLabel fontSize="xs" color="gray.700">APP PASSWORD</FormLabel>
              <Input size="sm" type="password" value={smtpPassword} onChange={(e) => setSmtpPassword(e.target.value)} placeholder="16-character App Password" bg="gray.50" border="1px solid rgba(37, 99, 235, 0.08)" color="#111827" />
            </FormControl>

            <FormControl>
              <FormLabel fontSize="xs" color="gray.700">SENDER DISPLAY NAME</FormLabel>
              <Input size="sm" value={smtpFromName} onChange={(e) => setSmtpFromName(e.target.value)} placeholder="Your Name" bg="gray.50" border="1px solid rgba(37, 99, 235, 0.08)" color="#111827" />
            </FormControl>
          </SimpleGrid>

          <HStack spacing={3}>
            <Button
              size="sm"
              className="arcade-btn"
              leftIcon={<FiCheckCircle />}
              isLoading={testingSmtp}
              onClick={handleTestSmtp}
            >
              TEST SMTP CONNECTION
            </Button>
            {smtpStatus && (
              <Text fontSize="xs" color={smtpStatus.success ? '#374151' : '#2563EB'}>
                {smtpStatus.message}
              </Text>
            )}
          </HStack>
        </Box>

        {/* Section 2: Agent Auto-Training & Continuous Learning */}
        <Box
          className="arcade-card"
          p={6}
          bg="white"
          border="1px solid" borderColor="gray.200"
          boxShadow="xs"
        >
          <Flex justify="space-between" align={{ base: 'flex-start', sm: 'center' }} direction={{ base: 'column', sm: 'row' }} gap={2} mb={3}>
            <HStack spacing={2}>
              <FiCpu color="#374151" />
              <Text fontSize="xs" color="#374151">
                AGENT CONTINUOUS LEARNING & AUTO-TRAINING
              </Text>
            </HStack>
            <Badge bg="#2563EB" color="#FFFFFF" fontSize="xs">
              EPOCH #{trainingProfile?.training_epochs_completed || 0}
            </Badge>
          </Flex>

          <Text fontSize="xs" color="#4B5563" mb={4}>
            Auto-trains pre-processing (noise filtering, stop-word elimination, skill token clustering) and post-processing (STAR bullet optimization and few-shot memory logging) from your application results.
          </Text>

          {trainingProfile && (
            <SimpleGrid columns={{ base: 1, sm: 3 }} spacing={3} mb={4}>
              <Box p={3} bg="var(--surface-sub)" border="1px solid var(--arcade-border-color)" borderRadius="lg">
                <Text fontSize="xs" color="#4B5563">LAST TRAINED</Text>
                <Text fontSize="xs" fontWeight="700" color="#111827">{trainingProfile.last_trained_at || 'Never'}</Text>
              </Box>
              <Box p={3} bg="var(--surface-sub)" border="1px solid var(--arcade-border-color)" borderRadius="lg">
                <Text fontSize="xs" color="#4B5563">PRE-PROCESSING EFFICIENCY</Text>
                <Text fontSize="xs" color="#374151">
                  {Math.round((trainingProfile.preprocessing_metrics?.clean_text_efficiency || 0.95) * 100)}% CLEAN
                </Text>
              </Box>
              <Box p={3} bg="var(--surface-sub)" border="1px solid var(--arcade-border-color)" borderRadius="lg">
                <Text fontSize="xs" color="#4B5563">STAR OPTIMIZATION</Text>
                <Text fontSize="xs" color="#374151">
                  {Math.round((trainingProfile.postprocessing_metrics?.star_bullet_optimization_score || 0.9) * 100)}% FIDELITY
                </Text>
              </Box>
            </SimpleGrid>
          )}

          <Button
            size="sm"
            className="arcade-btn-orange"
            leftIcon={<FiRefreshCw className={trainingActive ? 'spin' : ''} />}
            isLoading={trainingActive}
            loadingText="Auto-Training Agent..."
            onClick={handleTriggerTraining}
          >
            Run Auto-Training Cycle Now
          </Button>
        </Box>

        {/* Section 3: Integrations (Google Sheets & Cloud Keys) */}
        <Box
          className="arcade-card"
          p={6}
          bg="white"
          border="1px solid" borderColor="gray.200"
          boxShadow="xs"
        >
          <Text fontSize="xs" color="#374151" mb={4}>
            CLOUD INTEGRATIONS & SPREADSHEET SYNC
          </Text>
          <form onSubmit={handleSave}>
            <VStack spacing={4} align="stretch">
              <FormControl>
                <FormLabel fontSize="xs" color="gray.700">GOOGLE SHEET NAME</FormLabel>
                <Input size="sm" value={sheetName} onChange={(e) => setSheetName(e.target.value)} placeholder="Job Tracker" bg="gray.50" border="1px solid rgba(37, 99, 235, 0.08)" color="#111827" />
              </FormControl>

              <FormControl>
                <FormLabel fontSize="xs" color="gray.700">GOOGLE GEMINI API KEY (OPTIONAL FALLBACK)</FormLabel>
                <Input size="sm" type="password" value={geminiKey} onChange={(e) => setGeminiKey(e.target.value)} placeholder="AIzaSy..." bg="gray.50" border="1px solid rgba(37, 99, 235, 0.08)" color="#111827" />
              </FormControl>

              <Button type="submit" size="sm" className="arcade-btn" leftIcon={<FiSave />} isLoading={saving} alignSelf="flex-start">
                SAVE INTEGRATIONS
              </Button>
            </VStack>
          </form>
        </Box>
      </VStack>
    </Box>
  )
}
