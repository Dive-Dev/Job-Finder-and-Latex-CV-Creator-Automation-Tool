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
  FiMenu,
  FiUser,
  FiChevronLeft,
  FiChevronRight,
  FiRefreshCw
} from 'react-icons/fi'

export const navWorkspaces = [
  {
    group: 'Automation',
    items: [
      { id: 'agent', label: 'Autonomous Agent', icon: FiCpu, isSpecial: true, tag: 'AI' },
      { id: 'browser', label: 'Browser Agent', icon: FiGlobe, isNew: true },
      { id: 'pipeline', label: 'Pipeline Tracker', icon: FiList },
    ]
  },
  {
    group: 'Discovery',
    items: [
      { id: 'discovery', label: 'Job Discovery', icon: FiCompass },
      { id: 'companies', label: 'Company Portals', icon: FiBriefcase },
      { id: 'intel', label: 'Company Research', icon: FiGlobe, isNew: true },
    ]
  },
  {
    group: 'Documents & Prep',
    items: [
      { id: 'latex', label: 'LaTeX CV Studio', icon: FiFileText, tag: 'ATS' },
      { id: 'coverletter', label: 'Cover Letters', icon: FiMail },
      { id: 'prep', label: 'Interview Prep', icon: FiAward, isNew: true },
      { id: 'ai', label: 'JD Analyzer', icon: FiZap },
    ]
  },
  {
    group: 'Account & Outreach',
    items: [
      { id: 'profile', label: 'Candidate Profile', icon: FiUser, isNew: true },
      { id: 'contacts', label: 'HR Contacts', icon: FiUsers },
      { id: 'settings', label: 'Settings', icon: FiSliders },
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
  const sidebarBg = useColorModeValue('#FFFFFF', 'rgba(10, 13, 20, 0.98)')
  const sidebarBorder = useColorModeValue('rgba(37, 99, 235, 0.08)', 'rgba(37, 99, 235, 0.08)')
  const inactiveNavBg = useColorModeValue('rgba(37, 99, 235, 0.08)', 'rgba(16, 20, 38, 0.6)')
  const inactiveNavColor = useColorModeValue('#2D3748', 'gray.300')
  const inactiveNavBorder = useColorModeValue('rgba(37, 99, 235, 0.08)', 'rgba(37, 99, 235, 0.08)')
  const groupTextColor = useColorModeValue('#2563EB', '#374151')
  const logoHeadingColor = useColorModeValue('#0E121E', '#111827')

  // Sidebar content markup shared between desktop sidebar & mobile drawer
  const renderNavContent = (collapsed = false) => (
    <VStack spacing={5} align="stretch" py={3}>
      {navWorkspaces.map((workspace, wIdx) => (
        <Box key={wIdx}>
          {!collapsed && (
            <Text
              fontSize="xs"
              fontFamily="pixel"
              letterSpacing="0.08em"
              color={groupTextColor}
              mb={2}
              px={3}
            >
              {workspace.group}
            </Text>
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
                    bg={isActive ? 'blue.50' : 'transparent'}
                    border="1px solid"
                    borderColor={isActive ? 'blue.200' : 'transparent'}
                    color={isActive ? 'blue.700' : 'gray.700'}
                    cursor="pointer"
                    transition="all 0.15s ease"
                    _hover={{
                      bg: isActive ? 'blue.50' : 'gray.50',
                      color: isActive ? 'blue.700' : 'gray.900',
                    }}
                  >
                  <HStack spacing={collapsed ? 0 : 3} justify={collapsed ? 'center' : 'flex-start'} w="full">
                    <Box
                      fontSize={collapsed ? 'lg' : 'md'}
                      color={isActive ? 'blue.600' : 'gray.500'}
                    >
                      <IconComponent />
                    </Box>
                    {!collapsed && (
                      <Text
                        fontSize="sm"
                        fontWeight={isActive ? '600' : '500'}
                        color={isActive ? 'blue.700' : 'gray.700'}
                        isTruncated
                      >
                        {item.label}
                      </Text>
                    )}
                  </HStack>

                  {!collapsed && (
                    <HStack spacing={1}>
                      {item.tag && (
                        <Badge
                          bg="blue.50"
                          color="blue.700"
                          border="1px solid"
                          borderColor="blue.200"
                          fontSize="xs"
                          px={1.5}
                          py={0.5}
                          borderRadius="md"
                        >
                          {item.tag}
                        </Badge>
                      )}
                      {item.isNew && (
                        <Badge
                          bg="green.50"
                          color="green.700"
                          border="1px solid"
                          borderColor="green.200"
                          fontSize="xs"
                          px={1.5}
                          py={0.5}
                          borderRadius="md"
                        >
                          NEW
                        </Badge>
                      )}
                    </HStack>
                  )}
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
                <Heading size="xs" color="gray.900" fontWeight="700">
                  JobPulse AI
                </Heading>
                <Text fontSize="xs" color="#4B5563">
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

        {/* Sidebar Footer */}
        <Box p={3} borderTop="1px solid" borderColor="#E5E7EB">
          {!isCollapsed ? (
            <Flex align="center" justify="space-between" fontSize="xs">
              <Text color="#4B5563" fontWeight="500">Local-First</Text>
              <Badge bg="green.50" color="green.700" border="1px solid" borderColor="green.200" fontSize="xs">
                Ready
              </Badge>
            </Flex>
          ) : (
            <Flex justify="center">
              <Box w="8px" h="8px" borderRadius="full" bg="green.500" />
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
