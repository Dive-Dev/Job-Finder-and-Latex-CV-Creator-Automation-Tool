import React, { useState, useEffect, useCallback } from 'react'
import {
  Box,
  Container,
  Flex,
  Text,
  Badge,
  HStack,
  useDisclosure,
  useToast,
  Spinner,
  useColorModeValue,
} from '@chakra-ui/react'
import { api } from './api'
import Sidebar from './components/Sidebar'
import TopBar from './components/TopBar'
import AgentTab from './components/AgentTab'
import BrowserAgentTab from './components/BrowserAgentTab'
import DiscoveryTab from './components/DiscoveryTab'
import CompanySitesTab from './components/CompanySitesTab'
import PipelineTab from './components/PipelineTab'
import LatexStudioTab from './components/LatexStudioTab'
import CoverLetterStudio from './components/CoverLetterStudio'
import CompanyIntelTab from './components/CompanyIntelTab'
import InterviewPrepTab from './components/InterviewPrepTab'
import ContactsTab from './components/ContactsTab'
import AiInspectorTab from './components/AiInspectorTab'
import SettingsTab from './components/SettingsTab'
import ProfileTab from './components/ProfileTab'
import NewJobModal from './components/NewJobModal'
import OutreachModal from './components/OutreachModal'
import LoginModal from './components/LoginModal'

const VALID_TABS = [
  'agent',
  'browser',
  'pipeline',
  'discovery',
  'companies',
  'intel',
  'latex',
  'coverletter',
  'prep',
  'contacts',
  'ai',
  'profile',
  'settings',
]

const getTabFromUrl = () => {
  const hash = window.location.hash.replace(/^#\/?/, '').trim()
  if (VALID_TABS.includes(hash)) return hash
  const path = window.location.pathname.replace(/^\//, '').trim()
  if (VALID_TABS.includes(path)) return path
  return 'pipeline'
}

export default function App() {
  const toast = useToast()
  const [activeTab, setActiveTabState] = useState(getTabFromUrl)
  const [loading, setLoading] = useState(true)
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)

  // Synchronize active tab with URL hash so tabs can be opened separately
  const setActiveTab = useCallback((tab) => {
    setActiveTabState(tab)
    if (window.location.hash !== `#/${tab}`) {
      window.location.hash = `#/${tab}`
    }
  }, [])

  // Listen to browser forward/back buttons and hash changes
  useEffect(() => {
    const handleUrlChange = () => {
      const currentTab = getTabFromUrl()
      setActiveTabState(currentTab)
    }
    window.addEventListener('hashchange', handleUrlChange)
    window.addEventListener('popstate', handleUrlChange)
    return () => {
      window.removeEventListener('hashchange', handleUrlChange)
      window.removeEventListener('popstate', handleUrlChange)
    }
  }, [])

  // Mobile Drawer Disclosure for Sidebar
  const {
    isOpen: isMobileNavOpen,
    onOpen: onOpenMobileNav,
    onClose: onCloseMobileNav,
  } = useDisclosure()

  // Global Data
  const [stats, setStats] = useState({
    total: 0,
    wishlist: 0,
    applied: 0,
    interviewing: 0,
    offer: 0,
    rejected: 0,
  })
  const [jobs, setJobs] = useState([])
  const [profile, setProfile] = useState({})

  // Cross-tab interaction states
  const [selectedCvJobId, setSelectedCvJobId] = useState('')
  const [selectedCvFilename, setSelectedCvFilename] = useState('')
  const [selectedCoverLetterJob, setSelectedCoverLetterJob] = useState(null)
  const [outreachContact, setOutreachContact] = useState(null)
  const [contactsInitialCompany, setContactsInitialCompany] = useState('')

  // Modals
  const {
    isOpen: isAddJobOpen,
    onOpen: onOpenAddJob,
    onClose: onCloseAddJob,
  } = useDisclosure()

  const {
    isOpen: isOutreachOpen,
    onOpen: onOpenOutreach,
    onClose: onCloseOutreach,
  } = useDisclosure()

  const {
    isOpen: isLoginOpen,
    onOpen: onOpenLogin,
    onClose: onCloseLogin,
  } = useDisclosure()

  // Load Initial Data
  const loadStats = useCallback(async () => {
    try {
      const data = await api.getStats()
      if (data?.stats) {
        setStats(data.stats)
      } else if (data && !data.error) {
        setStats(data)
      }
    } catch (err) {
      console.warn('Failed to fetch stats:', err.message)
    }
  }, [])

  const loadJobs = useCallback(async () => {
    try {
      const data = await api.getJobs()
      if (data?.jobs && Array.isArray(data.jobs)) {
        setJobs(data.jobs)
      } else if (Array.isArray(data)) {
        setJobs(data)
      }
    } catch (err) {
      console.warn('Failed to fetch jobs:', err.message)
    }
  }, [])

  const loadProfile = useCallback(async () => {
    try {
      const data = await api.getProfile()
      if (data?.profile) {
        setProfile(data.profile)
      } else if (data && !data.error) {
        setProfile(data)
      }
    } catch (err) {
      console.warn('Failed to fetch profile:', err.message)
    }
  }, [])

  const refreshAll = useCallback(async () => {
    await Promise.all([loadStats(), loadJobs(), loadProfile()])
  }, [loadStats, loadJobs, loadProfile])

  useEffect(() => {
    const init = async () => {
      setLoading(true)
      await refreshAll()
      setLoading(false)
    }
    init()
  }, [refreshAll])

  // Navigation & Handlers
  const handleSelectJobForCv = (jobId, filename) => {
    setSelectedCvJobId(jobId || '')
    setSelectedCvFilename(filename || '')
    setActiveTab('latex')
  }

  const handleSelectJobForCoverLetter = (job) => {
    setSelectedCoverLetterJob(job)
    setActiveTab('coverletter')
  }

  const handleOpenOutreachForContact = (contact) => {
    setOutreachContact(contact)
    onOpenOutreach()
  }

  const handleFindHrForCompany = (companyName) => {
    setContactsInitialCompany(companyName)
    setActiveTab('contacts')
  }

  const handleJobAdded = async () => {
    await refreshAll()
    toast({
      title: 'Job Added',
      description: 'New opportunity added to your pipeline.',
      status: 'success',
      duration: 3000,
      isClosable: true,
    })
  }

  // Color mode dynamic values
  const appBg = useColorModeValue('#F4F6FC', '#090C17')
  const appText = useColorModeValue('#0E121E', '#111827')
  const footerBg = useColorModeValue('rgba(255, 255, 255, 0.98)', 'rgba(9, 12, 23, 0.98)')
  const footerText = useColorModeValue('#2D3748', '#111827')

  return (
    <Flex minH="100vh" bg={appBg} color={appText} position="relative">
      {/* Left Toolbar / Collapsible Sidebar with Burger Menu */}
      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        isCollapsed={isSidebarCollapsed}
        setIsCollapsed={setIsSidebarCollapsed}
        isMobileOpen={isMobileNavOpen}
        onMobileClose={onCloseMobileNav}
      />

      {/* Main Column: Top Bar + Content + Footer */}
      <Flex flex="1" direction="column" minW="0">
        {/* Minimal Important Top Bar */}
        <TopBar
          activeTab={activeTab}
          onOpenAddJob={onOpenAddJob}
          currentUser={profile}
          onOpenLogin={onOpenLogin}
          onOpenMobileNav={onOpenMobileNav}
        />

        {/* Main Content Area - Supports Both Horizontal and Vertical Scrollbars Whenever Needed */}
        <Box as="main" flex="1" py={5} px={{ base: 3, md: 5, lg: 6 }} overflowX="auto" overflowY="auto" className="custom-scroll">
          <Container maxW="1680px" w="full" px={0}>
          {loading ? (
            <Flex justify="center" align="center" minH="50vh" direction="column" gap={4}>
              <Spinner size="xl" color="brand.500" thickness="3px" speed="0.8s" />
              <Text color="#4B5563" fontSize="sm">
                Initializing JobPulse AI Studio...
              </Text>
            </Flex>
          ) : (
            <>
              {activeTab === 'agent' && (
                <AgentTab
                  onNavigateTab={setActiveTab}
                  refreshJobs={refreshAll}
                  onSelectJobForCv={handleSelectJobForCv}
                  onSelectJobForCoverLetter={handleSelectJobForCoverLetter}
                  onOpenOutreachForContact={handleOpenOutreachForContact}
                />
              )}

              {activeTab === 'browser' && (
                <BrowserAgentTab
                  jobs={jobs}
                  refreshJobs={refreshAll}
                />
              )}

              {activeTab === 'discovery' && (
                <DiscoveryTab
                  userProfile={profile}
                  refreshJobs={refreshAll}
                  onSelectJobForCv={handleSelectJobForCv}
                  onSelectJobForCoverLetter={handleSelectJobForCoverLetter}
                  onFindHrForCompany={handleFindHrForCompany}
                />
              )}

              {activeTab === 'companies' && (
                <CompanySitesTab
                  refreshJobs={refreshAll}
                  onSelectJobForCv={handleSelectJobForCv}
                  onSelectJobForCoverLetter={handleSelectJobForCoverLetter}
                  onFindHrForCompany={handleFindHrForCompany}
                />
              )}

              {activeTab === 'intel' && (
                <CompanyIntelTab
                  onNavigateToCoverLetter={(target) => {
                    setSelectedCoverLetterJob(target)
                    setActiveTab('coverletter')
                  }}
                  onFindHrForCompany={handleFindHrForCompany}
                />
              )}

              {activeTab === 'pipeline' && (
                <PipelineTab
                  jobs={jobs}
                  refreshJobs={refreshAll}
                  onSelectJobForCv={handleSelectJobForCv}
                  onSelectJobForCoverLetter={handleSelectJobForCoverLetter}
                  onSelectJobForPrep={() => setActiveTab('prep')}
                  onFindHrForCompany={handleFindHrForCompany}
                />
              )}

              {activeTab === 'latex' && (
                <LatexStudioTab
                  jobs={jobs}
                  profile={profile}
                  refreshProfile={loadProfile}
                  selectedCvJobId={selectedCvJobId}
                  selectedCvFilename={selectedCvFilename}
                />
              )}

              {activeTab === 'coverletter' && (
                <CoverLetterStudio
                  jobs={jobs}
                  profile={profile}
                  initialJob={selectedCoverLetterJob}
                />
              )}

              {activeTab === 'prep' && (
                <InterviewPrepTab
                  jobs={jobs}
                  profile={profile}
                />
              )}

              {activeTab === 'contacts' && (
                <ContactsTab
                  onOpenOutreachForContact={handleOpenOutreachForContact}
                  initialCompany={contactsInitialCompany}
                />
              )}

              {activeTab === 'ai' && (
                <AiInspectorTab jobs={jobs} />
              )}

              {activeTab === 'profile' && (
                <ProfileTab
                  onProfileUpdated={(updated) => {
                    setProfile(updated)
                    refreshAll()
                  }}
                  onNavigateDiscovery={(query) => {
                    setActiveTab('discovery')
                  }}
                />
              )}

              {activeTab === 'settings' && (
                <SettingsTab />
              )}
            </>
          )}
        </Container>
      </Box>

      {/* Clean Minimal Footer */}
      <Box
        as="footer"
        borderTop="1px solid"
        borderColor="#E5E7EB"
        bg="white"
        py={2.5}
        px={{ base: 3, md: 5, lg: 6 }}
        fontSize="xs"
        color="#4B5563"
      >
        <Flex
          maxW="1680px"
          mx="auto"
          justify="space-between"
          align="center"
          wrap="wrap"
          gap={3}
        >
          <HStack spacing={2}>
            <Box w="7px" h="7px" borderRadius="full" bg="green.500" />
            <Text fontSize="xs" color="gray.600" fontWeight="500">
              JobPulse AI &bull; Local-First Career Automation
            </Text>
          </HStack>

          <HStack spacing={3}>
            <Text fontSize="xs" color="#4B5563">
              Ollama Primary &bull; Human-Approved Submissions
            </Text>
          </HStack>
        </Flex>
      </Box>
    </Flex>

    {/* Global Modals */}
    <NewJobModal
      isOpen={isAddJobOpen}
      onClose={onCloseAddJob}
      onJobAdded={handleJobAdded}
    />

    <OutreachModal
      isOpen={isOutreachOpen}
      onClose={onCloseOutreach}
      contact={outreachContact}
      profile={profile}
    />

    <LoginModal
      isOpen={isLoginOpen}
      onClose={onCloseLogin}
      currentUser={profile}
      onLoginSuccess={(newProfile) => {
        setProfile(newProfile)
        refreshAll()
      }}
    />
  </Flex>
)
}
