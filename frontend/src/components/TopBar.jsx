import React, { useState } from 'react'
import {
  Box,
  Flex,
  HStack,
  VStack,
  Heading,
  Text,
  Button,
  Badge,
  useToast,
  useColorMode,
  useColorModeValue,
} from '@chakra-ui/react'
import {
  FiPlus,
  FiRefreshCw,
  FiCpu,
  FiList,
  FiCompass,
  FiBriefcase,
  FiGlobe,
  FiFileText,
  FiMail,
  FiAward,
  FiZap,
  FiUsers,
  FiSliders,
  FiUser,
  FiExternalLink,
  FiSun,
  FiMoon,
  FiMenu,
} from 'react-icons/fi'
import { api } from '../api'

const TAB_META = {
  agent: { title: 'Autonomous Agent', icon: FiCpu, badge: 'AUTO PILOT' },
  browser: { title: 'Browser Agent & Approval', icon: FiGlobe, badge: 'HUMAN GATE' },
  pipeline: { title: 'Pipeline Tracker', icon: FiList, badge: 'TRACKING' },
  discovery: { title: 'Job Discovery', icon: FiCompass, badge: 'SCRAPERS' },
  companies: { title: 'Company Sites', icon: FiBriefcase, badge: 'PORTALS' },
  intel: { title: 'Company Deep Intel', icon: FiGlobe, badge: 'HUMAN CRAWLER' },
  latex: { title: 'LaTeX CV Studio', icon: FiFileText, badge: 'ATS READY' },
  coverletter: { title: 'Cover Letter Studio', icon: FiMail, badge: 'AI TAILOR' },
  prep: { title: 'Interview & Tech Prep', icon: FiAward, badge: 'AI COACH' },
  contacts: { title: 'People & Referrals', icon: FiUsers, badge: 'HUNTER / APOLLO' },
  ai: { title: 'AI JD Inspector', icon: FiZap, badge: 'ANALYSIS' },
  profile: { title: 'Candidate Profile & AI Persona', icon: FiUser, badge: 'CAREER BLUEPRINT' },
  settings: { title: 'System Settings', icon: FiSliders, badge: 'CONFIG' },
}

export default function TopBar({
  activeTab,
  onOpenAddJob,
  currentUser,
  onOpenLogin,
  onOpenMobileNav,
}) {
  const toast = useToast()
  const { colorMode, toggleColorMode } = useColorMode()
  const isDark = colorMode === 'dark'

  const [syncing, setSyncing] = useState(false)
  const [llmOnline, setLlmOnline] = useState(null)

  React.useEffect(() => {
    let mounted = true
    api.getHealth()
      .then((res) => {
        if (mounted) setLlmOnline(res?.local_llm?.status === 'online')
      })
      .catch(() => {
        if (mounted) setLlmOnline(false)
      })
    return () => { mounted = false }
  }, [])

  const meta = TAB_META[activeTab] || { title: 'JobPulse Studio', icon: FiCpu }
  const ActiveIcon = meta.icon

  // Color mode dynamic values
  const headerBg = useColorModeValue('#FFFFFF', '#0a0d18')
  const headerText = useColorModeValue('#0E121E', '#111827')
  const stageBoxBg = useColorModeValue('rgba(37, 99, 235, 0.08)', 'rgba(37, 99, 235, 0.08)')
  const cpuBg = useColorModeValue('#F4F6FC', '#0f1324')
  const cpuBorder = useColorModeValue('rgba(37, 99, 235, 0.08)', 'rgba(37, 99, 235, 0.08)')
  const cpuText = useColorModeValue('#0E121E', '#111827')
  const popOutColor = useColorModeValue('#2563EB', '#111827')
  const popOutBorder = useColorModeValue('#2563EB', '#2563EB')
  const popOutBg = useColorModeValue('rgba(37, 99, 235, 0.08)', 'rgba(37, 99, 235, 0.08)')
  const syncBg = useColorModeValue('#FFFFFF', '#0f1324')
  const syncColor = useColorModeValue('#0E121E', '#111827')
  const syncBorder = useColorModeValue('rgba(37, 99, 235, 0.08)', 'rgba(255, 246, 244, 0.3)')

  const handleSyncSheets = async () => {
    setSyncing(true)
    try {
      const res = await api.syncSheets()
      if (res.success) {
        toast({
          title: 'Google Sheets Synced!',
          description: res.message || 'All applications synchronized.',
          status: 'success',
          duration: 3000,
          isClosable: true,
        })
      } else {
        toast({
          title: 'Sync Note',
          description: res.message || 'Check Google Sheet configuration.',
          status: 'info',
          duration: 4000,
        })
      }
    } catch (err) {
      toast({
        title: 'Sync Error',
        description: err.message,
        status: 'error',
        duration: 4000,
      })
    } finally {
      setSyncing(false)
    }
  }

  return (
    <Box
      as="header"
      position="sticky"
      top="0"
      zIndex="90"
      minH="70px"
      bg="white"
      borderBottom="1px solid"
      borderColor="#E5E7EB"
      px={{ base: 3, md: 5, lg: 6 }}
      py={2}
    >
      <Flex h="full" justify="space-between" align="center" wrap="wrap" gap={2}>
        {/* Left: Arcade Stage & Marquee */}
        <HStack spacing={3} minW="0">
          {onOpenMobileNav && (
            <Button
              size="sm"
              variant="outline"
              borderColor="#E5E7EB"
              display={{ base: 'inline-flex', md: 'none' }}
              onClick={onOpenMobileNav}
              aria-label="Open Navigation"
              px={2}
            >
              <FiMenu />
            </Button>
          )}
          <Box
            p={2}
            bg={stageBoxBg}
            border="1px solid" borderColor="gray.200"
            boxShadow="xs"
            color="#374151"
            fontSize="lg"
            flexShrink={0}
          >
            <ActiveIcon />
          </Box>
          <VStack align="start" spacing={0} minW="0">
            <Heading size="sm" color="gray.900" fontWeight="700" isTruncated maxW={{ base: '160px', sm: '240px', md: '340px' }}>
              {meta.title}
            </Heading>
          </VStack>
          {meta.badge && (
            <Badge
              bg="gray.100"
              color="gray.700"
              border="1px solid"
              borderColor="gray.200"
              fontSize="xs"
              px={2}
              py={0.5}
              borderRadius="md"
              display={{ base: 'none', lg: 'inline-block' }}
            >
              {meta.badge}
            </Badge>
          )}
        </HStack>

        {/* Right: Clean Utility Controls */}
        <HStack spacing={2} wrap="wrap" justify="flex-end">
          {/* Light / Dark Mode Toggle */}
          <Button
            size="sm"
            variant="outline"
            borderColor="gray.200"
            color="gray.700"
            bg="white"
            _hover={{ bg: 'gray.50', borderColor: 'gray.300' }}
            leftIcon={isDark ? <FiSun size={15} /> : <FiMoon size={15} />}
            onClick={toggleColorMode}
            fontSize="xs"
            px={3}
            title={`Switch to ${isDark ? 'Light Mode' : 'Dark Mode'}`}
          >
            {isDark ? 'Light' : 'Dark'}
          </Button>

          {/* Local LLM Status */}
          <HStack
            spacing={2}
            display={{ base: 'none', xl: 'flex' }}
            px={3}
            py={1.5}
            bg="#FAFAFA"
            borderRadius="lg"
            border="1px solid"
            borderColor="#E5E7EB"
          >
            <Box w="8px" h="8px" borderRadius="full" bg={llmOnline ? 'green.500' : 'gray.400'} />
            <Text fontSize="xs" color="#374151" fontWeight="500">
              {llmOnline === null ? 'Checking AI...' : llmOnline ? 'Ollama Online' : 'Heuristic Mode (Ollama Offline)'}
            </Text>
          </HStack>

          {/* User Profile */}
          <Button
            size="sm"
            variant="outline"
            borderColor="gray.200"
            bg="white"
            color="gray.800"
            _hover={{ bg: 'gray.50', borderColor: 'gray.300' }}
            leftIcon={<FiUser size={15} />}
            onClick={onOpenLogin}
            fontSize="xs"
            px={3}
            title="View Profile"
          >
            {currentUser?.name || 'Profile'}
          </Button>

          {/* Pop Out Screen (New Tab) */}
          {/* Open in New Tab */}
          <Button
            as="a"
            href={`#/${activeTab}`}
            target="_blank"
            rel="noopener noreferrer"
            size="sm"
            variant="outline"
            borderColor="gray.200"
            color="gray.700"
            bg="white"
            _hover={{ bg: 'gray.50', borderColor: 'gray.300' }}
            leftIcon={<FiExternalLink size={14} />}
            fontSize="xs"
            px={3}
            title="Open this view in a new tab"
            display={{ base: 'none', sm: 'inline-flex' }}
          >
            Open Tab
          </Button>

          {/* Sync Sheets Button */}
          <Button
            size="sm"
            variant="outline"
            borderColor="gray.200"
            color="gray.700"
            bg="white"
            _hover={{ bg: 'gray.50', borderColor: 'gray.300' }}
            leftIcon={<FiRefreshCw size={14} className={syncing ? 'spin' : ''} />}
            isLoading={syncing}
            onClick={handleSyncSheets}
            display={{ base: 'none', lg: 'inline-flex' }}
            fontSize="xs"
            px={3}
            title="Sync applications to Google Sheets"
          >
            Sync
          </Button>

          {/* Primary Action Button: Add Job */}
          <Button
            size="sm"
            bg="#2563EB"
            color="white"
            _hover={{ bg: '#1D4ED8' }}
            leftIcon={<FiPlus size={15} />}
            onClick={onOpenAddJob}
            fontSize="xs"
            px={3.5}
          >
            Add Job
          </Button>
        </HStack>
      </Flex>
    </Box>
  )
}
