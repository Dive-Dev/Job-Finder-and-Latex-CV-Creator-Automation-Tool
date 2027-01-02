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
  FiBarChart2,
  FiLayers,
  FiCompass,
  FiSend,
  FiBriefcase,
  FiSearch,
  FiFileText,
  FiEdit3,
  FiMessageSquare,
  FiTarget,
  FiUsers,
  FiSettings,
  FiUser,
  FiExternalLink,
  FiSun,
  FiMoon,
  FiMenu,
  FiMusic,
} from 'react-icons/fi'
import { api } from '../api'
import { lofiEngine } from '../utils/lofiPlayer'

const TAB_META = {
  dashboard: { title: 'Dashboard', icon: FiBarChart2 },
  agent: { title: 'Smart Job Finder', icon: FiCompass },
  browser: { title: 'Auto-Apply Pilot', icon: FiSend },
  pipeline: { title: 'Application Tracker', icon: FiLayers },
  discovery: { title: 'Smart Job Finder', icon: FiCompass },
  companies: { title: 'Company Explorer', icon: FiBriefcase },
  intel: { title: 'Company Research', icon: FiSearch },
  latex: { title: 'Resume Builder', icon: FiFileText },
  coverletter: { title: 'Cover Letters', icon: FiEdit3 },
  prep: { title: 'Interview Practice', icon: FiMessageSquare },
  contacts: { title: 'Recruiter Contacts', icon: FiUsers },
  ai: { title: 'Job Match Scan', icon: FiTarget },
  profile: { title: 'My Profile', icon: FiUser },
  settings: { title: 'Settings', icon: FiSettings },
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
  const [lofiPlaying, setLofiPlaying] = useState(lofiEngine.isPlaying)

  React.useEffect(() => {
    let mounted = true
    let retryTimer = null
    const showOfflineError = (desc) => {
      if (!mounted) return
      toast({
        id: 'ollama-offline-error',
        title: 'Ollama Not Found / Offline',
        description: desc,
        status: 'error',
        duration: 6000,
        isClosable: true,
      })
    }
    api.getHealth()
      .then((res) => {
        if (!mounted) return
        if (res?.local_llm?.status !== 'online') {
          // Give ensure_ollama_running() a few seconds on cold startup before alerting
          retryTimer = setTimeout(() => {
            if (!mounted) return
            api.getHealth()
              .then((retryRes) => {
                if (mounted && retryRes?.local_llm?.status !== 'online') {
                  showOfflineError('Local AI engine (Ollama) is not running. Start Ollama to enable AI resume tailoring and evaluation.')
                }
              })
              .catch(() => showOfflineError('Could not reach backend health check for Ollama.'))
          }, 4000)
        }
      })
      .catch(() => {
        if (mounted) showOfflineError('Could not reach backend health check for Ollama.')
      })
    return () => {
      mounted = false
      if (retryTimer) clearTimeout(retryTimer)
    }
  }, [])

  const meta = TAB_META[activeTab] || { title: 'Karyanande AI', icon: FiCpu }
  const ActiveIcon = meta.icon

  // Color mode dynamic tokens
  const headerBg = useColorModeValue('#FFFFFF', '#0B0F19')
  const headerText = useColorModeValue('#111827', '#F8FAFC')
  const headerBorder = useColorModeValue('#E5E7EB', '#1F2937')
  const stageBoxBg = useColorModeValue('rgba(37, 99, 235, 0.08)', 'rgba(37, 99, 235, 0.16)')
  const syncBg = useColorModeValue('#FFFFFF', '#111827')
  const syncColor = useColorModeValue('#111827', '#F8FAFC')
  const syncBorder = useColorModeValue('#E5E7EB', '#374151')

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
      bg={headerBg}
      borderBottom="1px solid"
      borderColor={headerBorder}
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
            color={headerText}
            fontSize="lg"
            flexShrink={0}
          >
            <ActiveIcon />
          </Box>
          <VStack align="start" spacing={0} minW="0">
            <Heading size="sm" color={headerText} fontWeight="700" isTruncated maxW={{ base: '160px', sm: '240px', md: '340px' }}>
              {meta.title}
            </Heading>
          </VStack>
        </HStack>

        {/* Right: Clean Utility Controls */}
        <HStack spacing={2} wrap="wrap" justify="flex-end">
          {/* Lo-Fi Focus Music Toggle */}
          <Button
            size="sm"
            variant="outline"
            borderColor={lofiPlaying ? '#2563EB' : syncBorder}
            color={lofiPlaying ? '#2563EB' : syncColor}
            bg={syncBg}
            leftIcon={<FiMusic size={14} />}
            onClick={() => {
              if (lofiEngine.isPlaying) {
                lofiEngine.stop()
                setLofiPlaying(false)
              } else {
                lofiEngine.start()
                setLofiPlaying(true)
              }
            }}
            fontSize="xs"
            px={3}
            title="Toggle built-in Lo-Fi focus music"
          >
            {lofiPlaying ? 'Lo-Fi On' : 'Lo-Fi'}
          </Button>

          {/* Light / Dark Mode Toggle */}
          <Button
            size="sm"
            variant="outline"
            borderColor={syncBorder}
            color={syncColor}
            bg={syncBg}
            _hover={{ opacity: 0.9 }}
            leftIcon={isDark ? <FiSun size={15} /> : <FiMoon size={15} />}
            onClick={toggleColorMode}
            fontSize="xs"
            px={3}
            title={`Switch to ${isDark ? 'Light Mode' : 'Dark Mode'}`}
          >
            {isDark ? 'Light' : 'Dark'}
          </Button>

          {/* User Profile */}
          <Button
            size="sm"
            variant="outline"
            borderColor={syncBorder}
            bg={syncBg}
            color={syncColor}
            _hover={{ opacity: 0.9 }}
            onClick={onOpenLogin}
            fontSize="xs"
            pl={1.5}
            pr={3}
            gap={2}
            title="View Profile"
          >
            <Flex
              w="22px"
              h="22px"
              borderRadius="full"
              bg={useColorModeValue('#2B0A3D', '#FFD60A')}
              color={useColorModeValue('#FFF4E0', '#2B0A3D')}
              align="center"
              justify="center"
              fontSize="10px"
              fontWeight="700"
            >
              {(currentUser?.name || 'D S').split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase()}
            </Flex>
            {currentUser?.name || 'Profile'}
          </Button>

          {/* Pop Out Screen (New Tab) */}
          {/* Open in New Tab */}
          <Button
            size="sm"
            variant="outline"
            borderColor={syncBorder}
            color={syncColor}
            bg={syncBg}
            _hover={{ opacity: 0.9 }}
            leftIcon={<FiExternalLink size={14} />}
            fontSize="xs"
            px={3}
            title="Open this view in a new tab"
            onClick={() => window.open(`${window.location.origin}/#/${activeTab}`, '_blank', 'noopener,noreferrer')}
            display={{ base: 'none', sm: 'inline-flex' }}
          >
            Open Tab
          </Button>

          {/* Sync Sheets Button */}
          <Button
            size="sm"
            variant="outline"
            borderColor={syncBorder}
            color={syncColor}
            bg={syncBg}
            _hover={{ opacity: 0.9 }}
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
            bg={useColorModeValue('#2B0A3D', '#FFD60A')}
            color={useColorModeValue('#FFF4E0', '#2B0A3D')}
            _hover={{ opacity: 0.9 }}
            fontWeight="700"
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
