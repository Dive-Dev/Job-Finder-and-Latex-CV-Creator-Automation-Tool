import React from 'react'
import {
  Box,
  Flex,
  VStack,
  HStack,
  Heading,
  Text,
  Badge,
  Button,
  IconButton,
  Tooltip,
  Divider,
  Drawer,
  DrawerOverlay,
  DrawerContent,
  DrawerCloseButton,
  DrawerHeader,
  DrawerBody,
  useColorModeValue,
} from '@chakra-ui/react'
import {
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
  FiMenu,
  FiUser,
  FiChevronLeft,
  FiChevronRight,
  FiRefreshCw
} from 'react-icons/fi'

export const navWorkspaces = [
  {
    group: 'Workspace',
    items: [
      { id: 'dashboard', label: 'Progress Dashboard', icon: FiBarChart2 },
      { id: 'agent', label: 'Job Discovery', icon: FiCompass },
      { id: 'browser', label: 'Auto Apply Pilot', icon: FiSend },
      { id: 'pipeline', label: 'Pipeline Tracker', icon: FiLayers },
    ]
  },
  {
    group: 'Prep & Research',
    items: [
      { id: 'latex', label: 'LaTeX CV Studio', icon: FiFileText },
      { id: 'coverletter', label: 'Cover Letters', icon: FiEdit3 },
      { id: 'prep', label: 'Interview Prep', icon: FiMessageSquare },
      { id: 'ai', label: 'JD Analyzer', icon: FiTarget },
      { id: 'companies', label: 'Company Portals', icon: FiBriefcase },
      { id: 'intel', label: 'Company Research', icon: FiSearch },
    ]
  },
  {
    group: 'Account',
    items: [
      { id: 'profile', label: 'Candidate Profile', icon: FiUser },
      { id: 'contacts', label: 'HR Contacts', icon: FiUsers },
      { id: 'settings', label: 'Settings', icon: FiSettings },
    ]
  }
]

export default function Sidebar({
  activeTab,
  setActiveTab,
  isCollapsed,
  setIsCollapsed,
  isMobileOpen,
  onMobileClose,
}) {
  const toggleCollapse = () => {
    setIsCollapsed(!isCollapsed)
  }

  // Color mode dynamic values
  const sidebarBg = useColorModeValue('#FFFFFF', '#0B0F19')
  const sidebarBorder = useColorModeValue('#E5E7EB', '#1F2937')
  const activeNavBg = 'linear-gradient(90deg, #4F46E5 0%, #7C3AED 100%)'
  const activeNavBorder = 'transparent'
  const activeNavColor = '#FFFFFF'
  const inactiveNavBg = useColorModeValue('rgba(37, 99, 235, 0.08)', 'rgba(16, 20, 38, 0.6)')
  const inactiveNavColor = useColorModeValue('gray.700', '#CBD5E1')
  const inactiveNavHoverBg = useColorModeValue('gray.50', '#111827')
  const inactiveNavHoverColor = useColorModeValue('gray.900', '#F8FAFC')
  const inactiveNavBorder = useColorModeValue('rgba(37, 99, 235, 0.08)', '#1F2937')
  const groupTextColor = useColorModeValue('#2563EB', '#94A3B8')
  const logoHeadingColor = useColorModeValue('#111827', '#F8FAFC')

  // Sidebar content markup shared between desktop sidebar & mobile drawer
  const renderNavContent = (collapsed = false) => (
    <VStack spacing={2} align="stretch" py={3}>
      {navWorkspaces.map((workspace, wIdx) => (
        <Box key={wIdx}>
          {wIdx > 0 && (
            <Divider borderColor="var(--arcade-border-color, #E5E7EB)" my={2} />
          )}

          <VStack spacing={1} align="stretch">
            {workspace.items.map((item) => {
              const isActive = activeTab === item.id
              const IconComponent = item.icon

              const buttonElement = (
                <Box
                  as="a"
                  href={`#/${item.id}`}
                  key={item.id}
                  display="block"
                  textDecoration="none"
                  _hover={{ textDecoration: 'none' }}
                  onClick={(e) => {
                    // If left click without modifier keys, handle in SPA
                    if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
                      e.preventDefault()
                      setActiveTab(item.id)
                      if (onMobileClose) onMobileClose()
                    }
                  }}
                >
                  <Flex
                    align="center"
                    justify={collapsed ? 'center' : 'space-between'}
                    px={collapsed ? 2 : 3}
                    py={2}
                    borderRadius="lg"
                    bg={isActive ? activeNavBg : 'transparent'}
                    border="1px solid"
                    borderColor={isActive ? activeNavBorder : 'transparent'}
                    color={isActive ? activeNavColor : inactiveNavColor}
                    cursor="pointer"
                    transition="all 0.15s ease"
                    _hover={{
                      bg: isActive ? activeNavBg : inactiveNavHoverBg,
                      color: isActive ? activeNavColor : inactiveNavHoverColor,
                    }}
                  >
                  <HStack spacing={collapsed ? 0 : 3} justify={collapsed ? 'center' : 'flex-start'} w="full">
                    <Box
                      fontSize={collapsed ? 'lg' : 'md'}
                      color={isActive ? activeNavColor : inactiveNavColor}
                    >
                      <IconComponent />
                    </Box>
                    {!collapsed && (
                      <Text
                        fontSize="sm"
                        fontWeight={isActive ? '600' : '500'}
                        color={isActive ? activeNavColor : inactiveNavColor}
                        isTruncated
                      >
                        {item.label}
                      </Text>
                    )}
                  </HStack>
                </Flex>
              </Box>
            )

              if (collapsed) {
                return (
                  <Tooltip key={item.id} label={item.label} placement="right" hasArrow>
                    {buttonElement}
                  </Tooltip>
                )
              }

              return buttonElement
            })}
          </VStack>
        </Box>
      ))}
    </VStack>
  )

  return (
    <>
      {/* --- DESKTOP LEFT TOOLBAR --- */}
      <Box
        as="aside"
        display={{ base: 'none', md: 'flex' }}
        flexDirection="column"
        w={isCollapsed ? '68px' : '250px'}
        minH="100vh"
        bg={sidebarBg}
        borderRight="2px solid"
        borderColor={sidebarBorder}
        transition="width 0.2s cubic-bezier(0.4, 0, 0.2, 1)"
        position="sticky"
        top="0"
        zIndex="100"
      >
        {/* Sidebar Header with Burger Toggle */}
        <Flex
          h="56px"
          align="center"
          justify={isCollapsed ? 'center' : 'space-between'}
          px={isCollapsed ? 2 : 4}
          borderBottom="2px solid"
          borderColor={sidebarBorder}
        >
          {!isCollapsed && (
            <Flex align="center" gap={2.5} cursor="pointer" onClick={() => setActiveTab('agent')}>
              <Flex
                w="32px"
                h="32px"
                align="center"
                justify="center"
                borderRadius="lg"
                bg="#2563EB"
                color="white"
                fontSize="sm"
                fontWeight="700"
              >
                JP
              </Flex>
              <Box>
                <Heading size="xs" color={logoHeadingColor} fontWeight="700">
                  JobPulse AI
                </Heading>
                <Text fontSize="xs" color={groupTextColor}>
                  Career Automation
                </Text>
              </Box>
            </Flex>
          )}

          {/* Desktop Collapse Toggle Button */}
          <IconButton
            size="xs"
            variant="ghost"
            color="#4B5563"
            _hover={{ color: '#111827', bg: 'rgba(37, 99, 235, 0.08)' }}
            icon={isCollapsed ? <FiMenu /> : <FiChevronLeft />}
            aria-label={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
            onClick={toggleCollapse}
          />
        </Flex>

        {/* Navigation Items (Scrollable) */}
        <Box flex="1" overflowY="auto" px={isCollapsed ? 2 : 3}>
          {renderNavContent(isCollapsed)}
        </Box>

        {/* Sidebar Promo & Status Card */}
        <Box p={3} borderTop="1px solid" borderColor={sidebarBorder}>
          {!isCollapsed ? (
            <Box
              p={3.5}
              borderRadius="xl"
              bg={useColorModeValue('linear-gradient(135deg, #EEF2FF 0%, #F5F3FF 100%)', 'linear-gradient(135deg, #1E1B4B 0%, #312E81 100%)')}
              border="1px solid"
              borderColor={useColorModeValue('#E0E7FF', '#4338CA')}
              textAlign="center"
            >
              <Text fontSize="xs" fontWeight="700" color={logoHeadingColor} mb={2}>
                Automate. Apply. Get Hired.
              </Text>
              <Button
                size="xs"
                w="full"
                bg="#4F46E5"
                color="#FFFFFF"
                _hover={{ bg: '#4338CA' }}
                borderRadius="lg"
                onClick={() => setActiveTab('agent')}
              >
                Let&apos;s Go &rarr;
              </Button>
            </Box>
          ) : (
            <Flex justify="center">
              <Box w="8px" h="8px" borderRadius="full" bg="#4F46E5" />
            </Flex>
          )}
        </Box>
      </Box>

      {/* --- MOBILE DRAWER (For Phones <768px) --- */}
      <Drawer isOpen={isMobileOpen} placement="left" onClose={onMobileClose}>
        <DrawerOverlay backdropFilter="blur(8px)" bg="blackAlpha.400" />
        <DrawerContent bg="white" borderRight="1px solid" borderColor="#E5E7EB" color="#111827">
          <DrawerCloseButton color="#4B5563" />
          <DrawerHeader pt={6} pb={3} borderBottom="1px solid" borderColor="#E5E7EB">
            <HStack spacing={2.5}>
              <Flex
                w="32px"
                h="32px"
                align="center"
                justify="center"
                borderRadius="lg"
                bg="#2563EB"
                color="white"
                fontSize="sm"
                fontWeight="700"
              >
                JP
              </Flex>
              <Box>
                <Heading size="xs" color="#111827" fontWeight="700">JobPulse AI</Heading>
                <Text fontSize="xs" color="#4B5563">Career Automation</Text>
              </Box>
            </HStack>
          </DrawerHeader>

          <DrawerBody py={3} px={4}>
            {renderNavContent(false)}
          </DrawerBody>
        </DrawerContent>
      </Drawer>
    </>
  )
}
