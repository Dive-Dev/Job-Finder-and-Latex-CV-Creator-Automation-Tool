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
    group: 'Main Hub',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: FiBarChart2 },
    ]
  },
  {
    group: 'Find Jobs',
    items: [
      { id: 'agent', label: 'Smart Job Finder', icon: FiCompass },
      { id: 'companies', label: 'Company Explorer', icon: FiBriefcase },
    ]
  },
  {
    group: 'Apply & Track',
    items: [
      { id: 'browser', label: 'Auto-Apply Pilot', icon: FiSend },
      { id: 'pipeline', label: 'Application Tracker', icon: FiLayers },
      { id: 'contacts', label: 'Recruiter Contacts', icon: FiUsers },
    ]
  },
  {
    group: 'Resume & Prep',
    items: [
      { id: 'latex', label: 'Resume Builder', icon: FiFileText },
      { id: 'coverletter', label: 'Cover Letters', icon: FiEdit3 },
      { id: 'ai', label: 'Job Match Scan', icon: FiTarget },
      { id: 'prep', label: 'Interview Practice', icon: FiMessageSquare },
      { id: 'intel', label: 'Company Research', icon: FiSearch },
    ]
  },
  {
    group: 'Account',
    items: [
      { id: 'profile', label: 'My Profile', icon: FiUser },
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
  const sidebarBg = useColorModeValue('#FFFFFF', '#21093A')
  const sidebarBorder = useColorModeValue('#E5D5C0', '#3D1C5C')
  const activeNavBg = useColorModeValue('#2B0A3D', '#FFD60A')
  const activeNavBorder = useColorModeValue('#2B0A3D', '#FFD60A')
  const activeNavColor = useColorModeValue('#FFF4E0', '#2B0A3D')
  const inactiveNavBg = useColorModeValue('#FFF9EE', '#2E1250')
  const inactiveNavColor = useColorModeValue('#2B0A3D', '#FFF4E0')
  const inactiveNavHoverBg = useColorModeValue('#FFF4E0', '#2E1250')
  const inactiveNavHoverColor = useColorModeValue('#2B0A3D', '#FFD60A')
  const inactiveNavBorder = useColorModeValue('#E5D5C0', '#3D1C5C')
  const groupTextColor = useColorModeValue('#5B4A66', '#C9B8D9')
  const logoHeadingColor = useColorModeValue('#2B0A3D', '#FFF4E0')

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
          {!isCollapsed ? (
            <Flex align="center" gap={2.5} cursor="pointer" onClick={() => setActiveTab('dashboard')}>
              <img
                src="/images/karyanande_icon.svg"
                alt="Karyanande AI"
                style={{ width: '38px', height: '38px', flexShrink: 0, borderRadius: '8px' }}
              />
              <Box>
                <Heading size="xs" color={logoHeadingColor} fontWeight="700" letterSpacing="-0.02em">
                  Karyanande AI
                </Heading>
                <Text fontSize="10px" color={groupTextColor} noOfLines={1}>
                  This time, the work is mine.
                </Text>
              </Box>
            </Flex>
          ) : (
            <img
              src="/images/karyanande_icon.svg"
              alt="Karyanande AI"
              style={{ width: '32px', height: '32px', flexShrink: 0, borderRadius: '8px', cursor: 'pointer' }}
              onClick={() => setActiveTab('dashboard')}
            />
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
              bg={useColorModeValue('linear-gradient(135deg, #FFF4E0 0%, #FFFFFF 100%)', 'linear-gradient(135deg, #21093A 0%, #2E1250 100%)')}
              border="1px solid"
              borderColor={useColorModeValue('#E5D5C0', '#3D1C5C')}
              textAlign="center"
            >
              <Text fontSize="xs" fontWeight="700" color={logoHeadingColor} mb={2}>
                Automate. Apply. Get Hired.
              </Text>
              <Button
                size="xs"
                w="full"
                bg={useColorModeValue('#2B0A3D', '#FFD60A')}
                color={useColorModeValue('#FFF4E0', '#2B0A3D')}
                _hover={{ opacity: 0.9 }}
                borderRadius="lg"
                fontWeight="700"
                onClick={() => setActiveTab('agent')}
              >
                Let&apos;s Go &rarr;
              </Button>
            </Box>
          ) : (
            <Flex justify="center">
              <Box w="8px" h="8px" borderRadius="full" bg={useColorModeValue('#2B0A3D', '#FFD60A')} />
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
              <img
                src="/images/karyanande_icon.svg"
                alt="Karyanande AI"
                style={{ width: '38px', height: '38px', flexShrink: 0, borderRadius: '8px' }}
              />
              <Box>
                <Heading size="xs" color="#2B0A3D" fontWeight="700">Karyanande AI</Heading>
                <Text fontSize="xs" color="#5B4A66">This time, the work is mine.</Text>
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
