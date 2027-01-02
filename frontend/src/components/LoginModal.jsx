import React, { useState } from 'react'
import {
  Modal,
  ModalOverlay,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  ModalCloseButton,
  Button,
  Input,
  VStack,
  HStack,
  Text,
  Badge,
  FormControl,
  FormLabel,
  useToast,
  Box,
  Divider,
} from '@chakra-ui/react'
import { FiUser, FiLogIn, FiCheck, FiCpu } from 'react-icons/fi'
import { api } from '../api'

export default function LoginModal({ isOpen, onClose, currentUser, onLoginSuccess }) {
  const toast = useToast()
  const [name, setName] = useState(currentUser?.name || '')
  const [email, setEmail] = useState(currentUser?.email || '')
  const [title, setTitle] = useState(currentUser?.title || '')
  const [loading, setLoading] = useState(false)

  React.useEffect(() => {
    if (currentUser) {
      setName(currentUser.name || '')
      setEmail(currentUser.email || '')
      setTitle(currentUser.title || '')
    }
  }, [currentUser])

  const handleLogin = async (e) => {
    e.preventDefault()
    if (!name.trim()) {
      toast({ title: 'Please provide your name', status: 'warning' })
      return
    }
    setLoading(true)
    try {
      const res = await api.loginUser({ name, email, title })
      if (res.success && res.profile) {
        localStorage.setItem('jobpulse_user_id', res.user_id || 'default')
        localStorage.setItem('jobpulse_user_name', name)
        toast({
          title: `WELCOME BACK, ${name.toUpperCase()}!`,
          description: `Logged in as ${title}. Candidate AI Persona activated.`,
          status: 'success',
          duration: 3000,
        })
        if (onLoginSuccess) onLoginSuccess(res.profile)
        onClose()
      } else {
        toast({ title: 'Login Note', description: res.error || 'Failed logging in', status: 'error' })
      }
    } catch (err) {
      toast({ title: 'Login Error', description: err.message, status: 'error' })
    } finally {
      setLoading(false)
    }
  }

  const handleQuickDemo = (demoName, demoTitle, demoEmail) => {
    setName(demoName)
    setTitle(demoTitle)
    setEmail(demoEmail)
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} isCentered size="md">
      <ModalOverlay backdropFilter="blur(14px)" bg="blackAlpha.800" />
      <ModalContent
        bg="white"
        border="1px solid" borderColor="gray.200"
        boxShadow="xs"
        color="#111827"
      >
        <form onSubmit={handleLogin}>
          <ModalHeader pt={6} pb={3} borderBottom="2px solid #2563EB">
            <HStack spacing={2.5}>
              <Box
                p={2}
                border="1px solid" borderColor="gray.200"
                bg="rgba(37, 99, 235, 0.08)"
                color="#374151"
                boxShadow="xs"
              >
                <FiUser />
              </Box>
              <Box>
                <HStack spacing={2}>
                  <Text fontSize="xs" color="#111827">
                    [INSERT COIN] CHOOSE Candidate
                  </Text>
                  <Badge bg="#2563EB" color="#FFFFFF" fontSize="xs" px={1.5}>
                    P1 READY
                  </Badge>
                </HStack>
                <Text fontSize="xs" color="#4B5563">
                  Switch profile or authenticate to personalize your Karyanande AI workspace.
                </Text>
              </Box>
            </HStack>
          </ModalHeader>
          <ModalCloseButton color="#374151" />

          <ModalBody py={5}>
            <VStack spacing={4} align="stretch">
              <FormControl isRequired>
                <FormLabel fontSize="xs" color="#374151" mb={1}>Candidate NAME</FormLabel>
                <Input
                  size="sm"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Divesh S"
                  bg="gray.50"
                  border="1px solid" borderColor="gray.200"
                  color="#111827"
                />
              </FormControl>

              <FormControl>
                <FormLabel fontSize="xs" color="#374151" mb={1}>COMM TRANSMISSION (EMAIL)</FormLabel>
                <Input
                  size="sm"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="e.g. diveshswork@gmail.com"
                  bg="gray.50"
                  border="1px solid" borderColor="gray.200"
                  color="#111827"
                />
              </FormControl>

              <FormControl>
                <FormLabel fontSize="xs" color="#374151" mb={1}>Candidate CLASS / TITLE</FormLabel>
                <Input
                  size="sm"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Software Engineer / Backend Developer"
                  bg="gray.50"
                  border="1px solid" borderColor="gray.200"
                  color="#111827"
                />
              </FormControl>

              <Text fontSize="xs" color="#4B5563">
                Your profile details are stored locally in your workspace database.
              </Text>
            </VStack>
          </ModalBody>

          <ModalFooter borderTop="2px solid #2563EB">
            <Button size="sm" variant="ghost" fontSize="xs" color="#4B5563" mr={3} onClick={onClose}>
              CANCEL
            </Button>
            <Button type="submit" size="sm" className="arcade-btn-orange" isLoading={loading} leftIcon={<FiLogIn />}>
              START GAME (LOGIN)
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  )
}
