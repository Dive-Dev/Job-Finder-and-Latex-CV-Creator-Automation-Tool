import React, { useEffect, useState } from 'react'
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
  Modal,
  ModalOverlay,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalCloseButton,
} from '@chakra-ui/react'
import {
  FiExternalLink,
  FiFileText,
  FiMail,
  FiAward,
  FiUsers,
  FiCheckCircle,
  FiEye,
} from 'react-icons/fi'
import { api } from '../api'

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
  const [docs, setDocs] = useState(null)
  const [previewDoc, setPreviewDoc] = useState(null)
  const [liveDesc, setLiveDesc] = useState('')
  const [loadingJd, setLoadingJd] = useState(false)

  useEffect(() => {
    if (isOpen && job?.id) {
      setLiveDesc(job.description || '')
      api.getJobDocuments(job.id).then((res) => setDocs(res)).catch(() => setDocs(null))
      const desc = (job.description || '').trim()
      if ((!desc || desc.startsWith('Live opening for') || desc.length < 120) && job.job_url) {
        setLoadingJd(true)
        api.fetchJobJd(job.id)
          .then((res) => {
            if (res?.success && res.description) {
              setLiveDesc(res.description)
            }
          })
          .catch(() => {})
          .finally(() => setLoadingJd(false))
      }
    } else {
      setDocs(null)
      setLiveDesc('')
    }
  }, [isOpen, job?.id])

  const handleOpenTextPreview = async (type, filename) => {
    try {
      const res = type === 'resume' ? await api.viewLatexFile(filename) : await api.viewCoverLetterFile(filename)
      if (res?.success) {
        setPreviewDoc({ title: filename, content: res.content || '' })
      }
    } catch (e) {
      console.warn(e)
    }
  }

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
              STATUS: {job.status || 'Wishlist'}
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
                  Application Status:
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
                  Required Skills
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
                Job Description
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
                {loadingJd ? 'Fetching full job description from website...' : (liveDesc || job.description || 'No detailed description available. Click Apply to view on company portal.')}
              </Box>
            </Box>

            {/* Generated Documents (Resume & Cover Letter) */}
            <Box p={3.5} className="arcade-card" bg="white" border="1px solid" borderColor="gray.200">
              <Text fontSize="xs" fontWeight="600" color="#374151" mb={2}>
                Generated Resume &amp; Cover Letter
              </Text>
              <HStack spacing={2} wrap="wrap">
                {docs?.resume_pdf ? (
                  <Button as="a" href={docs.resume_view_url} target="_blank" size="xs" bg="#2563EB" color="white" _hover={{ bg: '#1D4ED8' }} leftIcon={<FiEye />}>
                    View Resume PDF
                  </Button>
                ) : docs?.resume_tex ? (
                  <Button size="xs" variant="outline" leftIcon={<FiEye />} onClick={() => handleOpenTextPreview('resume', docs.resume_tex)}>
                    View Resume (.tex)
                  </Button>
                ) : (
                  <Text fontSize="xs" color="#4B5563">No resume generated yet</Text>
                )}

                {docs?.cover_letter_pdf ? (
                  <Button as="a" href={docs.cover_letter_view_url} target="_blank" size="xs" bg="#2563EB" color="white" _hover={{ bg: '#1D4ED8' }} leftIcon={<FiEye />}>
                    View Cover Letter PDF
                  </Button>
                ) : docs?.cover_letter_tex ? (
                  <Button size="xs" variant="outline" leftIcon={<FiEye />} onClick={() => handleOpenTextPreview('cover', docs.cover_letter_tex)}>
                    View Cover Letter (.tex)
                  </Button>
                ) : (
                  <Text fontSize="xs" color="#4B5563">• No cover letter generated yet</Text>
                )}
              </HStack>
            </Box>

            {/* Studio Shortcuts */}
            <Box pt={1}>
              <Text fontSize="xs" color="#374151" mb={2}>
                Actions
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
                  Tailor LaTeX Resume for This Role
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
                  Generate 4-Paragraph Cover Letter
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
                  Open Interview Prep Pack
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
                  Find Contacts & HR for {job.company}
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

      <Modal isOpen={Boolean(previewDoc)} onClose={() => setPreviewDoc(null)} size="xl">
        <ModalOverlay />
        <ModalContent bg="white">
          <ModalHeader fontSize="sm" color="#111827">{previewDoc?.title}</ModalHeader>
          <ModalCloseButton />
          <ModalBody pb={5}>
            <Box as="pre" p={3} bg="#FAFAFA" border="1px solid #E5E7EB" borderRadius="md" fontSize="xs" maxH="65vh" overflowY="auto" whiteSpace="pre-wrap" color="#111827">
              {previewDoc?.content}
            </Box>
          </ModalBody>
        </ModalContent>
      </Modal>
    </Drawer>
  )
}
