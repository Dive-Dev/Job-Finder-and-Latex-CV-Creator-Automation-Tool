import React from 'react'
import {
  Drawer,
  DrawerOverlay,
  DrawerContent,
  DrawerHeader,
  DrawerBody,
  DrawerFooter,
  DrawerCloseButton,
  Button,
  Heading,
  Text,
  Badge,
  HStack,
  VStack,
  Box,
  Divider,
  Tag,
  Flex,
  Select,
} from '@chakra-ui/react'
import {
  FiExternalLink,
  FiFileText,
  FiMail,
  FiAward,
  FiUsers,
  FiCheckCircle,
} from 'react-icons/fi'

export default function JobDetailDrawer({
  isOpen,
  onClose,
  job,
  onStatusChange,
  onSelectCv,
  onSelectCoverLetter,
  onSelectPrep,
  onFindHr,
}) {
  if (!job) return null

  const score = job.match_score || 75
  let skills = []
  if (Array.isArray(job.skills)) {
    skills = job.skills
  } else if (typeof job.skills === 'string') {
    if (job.skills.trim().startsWith('[')) {
      try {
        const parsed = JSON.parse(job.skills || '[]')
        skills = Array.isArray(parsed) ? parsed : []
      } catch {
        skills = job.skills.split(',').map((s) => s.trim()).filter(Boolean)
      }
    } else {
      skills = job.skills.split(',').map((s) => s.trim()).filter(Boolean)
    }
  }

  return (
    <Drawer isOpen={isOpen} placement="right" onClose={onClose} size={{ base: 'full', md: 'md', lg: 'lg' }}>
      <DrawerOverlay backdropFilter="blur(8px)" bg="blackAlpha.600" />
      <DrawerContent
        bg="white"
        borderLeft="1px solid"
        borderColor="gray.200"
        boxShadow="lg"
        color="gray.900"
      >
        <DrawerCloseButton color="#374151" />
        
        {/* Header */}
        <DrawerHeader pt={6} pb={3} borderBottom="2px solid #2563EB">
          <Flex justify="space-between" align="start" gap={3} pr={6}>
            <Box>
              <Text fontSize="xs" color="#374151" mb={1}>
                // Job RECON LOG
              </Text>
              <Heading size="md" color="#111827" fontWeight="800">
                {job.title}
              </Heading>
              <Text fontSize="sm" color="#374151" mt={0.5}>
                {job.company}
              </Text>
            </Box>
            <Box textAlign="right" minW="110px">
              <Badge
                bg="#2563EB"
                color="#111827"
                border="1px solid" borderColor="gray.200"
                boxShadow="xs"
                fontSize="xs"
                px={2.5}
                py={1}
              >
                {score}% Match MATCH
              </Badge>
              <Box className="arcade-hp-bar" h="8px" mt={1.5}>
                <Box className="arcade-hp-fill" w={`${score}%`} />
              </Box>
            </Box>
          </Flex>

          <HStack spacing={2} mt={3} wrap="wrap">
            <Badge bg="rgba(37, 99, 235, 0.08)" color="#111827" border="1px solid #2563EB" fontSize="xs">
              {job.role_type || 'Full-time'}
            </Badge>
            <Badge bg="rgba(229, 231, 235, 0.6)" color="#374151" fontSize="xs">
              📍 {job.location || 'Bengaluru, India'}
            </Badge>
            {job.experience_level && (
              <Badge bg="rgba(37, 99, 235, 0.08)" color="#2563EB" fontSize="xs">
                {job.experience_level}
              </Badge>
            )}
            <Badge bg="#2563EB" color="#FFFFFF" fontSize="xs">
              STAGE: {job.status || 'Wishlist'}
            </Badge>
          </HStack>
        </DrawerHeader>

        {/* Body Content */}
        <DrawerBody py={5} overflowY="auto" overflowX="auto" className="custom-scroll">
          <VStack spacing={5} align="stretch">
            {/* Quick Status Tuner */}
            <Box
              p={3.5}
              className="arcade-card"
              bg="gray.50"
              border="1px solid" borderColor="gray.200"
              boxShadow="xs"
            >
              <Flex justify="space-between" align="center">
                <Text fontSize="xs" color="#374151">
                  Job STAGE:
                </Text>
                <Select
                  size="xs"
                  maxW="160px"
                  value={job.status || 'Wishlist'}
                  onChange={(e) => onStatusChange && onStatusChange(job.id, e.target.value)}
                  bg="white"
                  border="1px solid #2563EB"
                  color="#111827"
                >
                  <option value="Wishlist">Wishlist</option>
                  <option value="Applied">Applied</option>
                  <option value="Interviewing">Interviewing</option>
                  <option value="Offer">Offer</option>
                  <option value="Rejected">Rejected</option>
                </Select>
              </Flex>
            </Box>

            {/* Required Skills */}
            {skills.length > 0 && (
              <Box>
                <Text fontSize="xs" color="#374151" mb={2}>
                  REQUIRED ABILITIES & SPELLS
                </Text>
                <Flex wrap="wrap" gap={1.5}>
                  {skills.map((s, idx) => (
                    <Badge
                      key={idx}
                      fontSize="xs"
                      px={2}
                      py={0.5}
                      bg="rgba(37, 99, 235, 0.08)"
                      color="#111827"
                      border="1px solid #2563EB"
                      boxShadow="xs"
                    >
                      {s}
                    </Badge>
                  ))}
                </Flex>
              </Box>
            )}

            {/* Description */}
            <Box>
              <Text fontSize="xs" color="#374151" mb={2}>
                Job OBJECTIVES & LORE
              </Text>
              <Box
                p={4}
                bg="gray.50"
                border="1px solid" borderColor="gray.200"
                maxH="380px"
                overflowY="auto"
                overflowX="auto"
                className="custom-scroll font-mono"
                fontSize="xs"
                color="gray.700"
                lineHeight="tall"
                whiteSpace="pre-wrap"
              >
                {job.description || 'No detailed description available. Click Apply to view on company portal.'}
              </Box>
            </Box>

            {/* Studio Shortcuts */}
            <Box pt={1}>
              <Text fontSize="xs" color="#374151" mb={2}>
                ACTIONS & POWER-UPS
              </Text>
              <VStack spacing={2.5} align="stretch">
                <Button
                  size="sm"
                  className="arcade-btn"
                  leftIcon={<FiFileText />}
                  justifyContent="flex-start"
                  onClick={() => {
                    onClose()
                    onSelectCv && onSelectCv(job.id)
                  }}
                >
                  CRAFT LATEX CV FOR THIS ROLE
                </Button>
                <Button
                  size="sm"
                  className="arcade-btn-orange"
                  leftIcon={<FiMail />}
                  justifyContent="flex-start"
                  onClick={() => {
                    onClose()
                    onSelectCoverLetter && onSelectCoverLetter(job)
                  }}
                >
                  TRANSMIT 4-PARAGRAPH COVER LETTER
                </Button>
                <Button
                  size="sm"
                  className="arcade-btn-yellow"
                  leftIcon={<FiAward />}
                  justifyContent="flex-start"
                  onClick={() => {
                    onClose()
                    onSelectPrep && onSelectPrep(job)
                  }}
                >
                  ENTER BOSS INTERVIEW PREP PACK
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  fontSize="xs"
                  borderColor="#2563EB"
                  color="#111827"
                  leftIcon={<FiUsers />}
                  justifyContent="flex-start"
                  onClick={() => {
                    onClose()
                    onFindHr && onFindHr(job.company)
                  }}
                >
                  SCOUT Company ALLIES & HR FOR {job.company}
                </Button>
              </VStack>
            </Box>
          </VStack>
        </DrawerBody>

        {/* Footer */}
        <DrawerFooter borderTop="2px solid #2563EB">
          <Flex justify="space-between" w="full" align="center">
            <Button size="sm" variant="ghost" fontSize="xs" color="#4B5563" onClick={onClose}>
              CLOSE
            </Button>
            {job.job_url ? (
              <Button
                as="a"
                href={job.job_url}
                target="_blank"
                rel="noopener noreferrer"
                size="sm"
                className="arcade-btn-orange"
                rightIcon={<FiExternalLink />}
                title="Open application portal in new tab (requires manual confirmation to mark Applied)"
              >
                Open Portal ↗
              </Button>
            ) : (
              <Button size="sm" className="arcade-btn" isDisabled>
                NO PORTAL URL
              </Button>
            )}
          </Flex>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  )
}
