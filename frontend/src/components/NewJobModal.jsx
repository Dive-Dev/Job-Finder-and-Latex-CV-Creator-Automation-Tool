import React, { useState } from 'react'
import {
  Modal,
  ModalOverlay,
  ModalContent,
  ModalHeader,
  ModalFooter,
  ModalBody,
  ModalCloseButton,
  Button,
  Input,
  Textarea,
  Select,
  VStack,
  HStack,
  FormControl,
  FormLabel,
  useToast,
  Text,
} from '@chakra-ui/react'
import { api } from '../api'

export default function NewJobModal({ isOpen, onClose, onJobAdded }) {
  const toast = useToast()
  const [title, setTitle] = useState('')
  const [company, setCompany] = useState('')
  const [location, setLocation] = useState('Bengaluru, Karnataka, India')
  const [jobUrl, setJobUrl] = useState('')
  const [status, setStatus] = useState('Wishlist')
  const [notes, setNotes] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!title.trim() || !company.trim()) return
    setLoading(true)
    try {
      const res = await api.addJob({
        title,
        company,
        location,
        job_url: jobUrl,
        status,
        notes,
      })
      if (res.success) {
        toast({ title: 'NEW Job ADDED TO PIPELINE!', status: 'success', duration: 2500 })
        onJobAdded()
        onClose()
        setTitle('')
        setCompany('')
        setJobUrl('')
        setNotes('')
      }
    } catch (err) {
      toast({ title: 'Failed adding Job', description: err.message, status: 'error' })
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="lg" isCentered>
      <ModalOverlay backdropFilter="blur(8px)" bg="blackAlpha.800" />
      <ModalContent
        bg="white"
        border="1px solid" borderColor="gray.200"
        boxShadow="xs"
        color="#111827"
      >
        <ModalHeader borderBottom="2px solid #2563EB" color="#374151">
          <Text fontSize="sm">
            + TRACK NEW Job OPPORTUNITY
          </Text>
        </ModalHeader>
        <ModalCloseButton color="#374151" />

        <form onSubmit={handleSubmit}>
          <ModalBody py={5}>
            <VStack spacing={3.5} align="stretch">
              <HStack spacing={3}>
                <FormControl isRequired>
                  <FormLabel fontSize="xs" color="#374151" mb={1}>ROLE / Job TITLE</FormLabel>
                  <Input
                    size="sm"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. SDE-1, Backend Engineer"
                    bg="gray.50"
                    border="1px solid" borderColor="gray.200"
                    color="#111827"
                  />
                </FormControl>
                <FormControl isRequired>
                  <FormLabel fontSize="xs" color="#374151" mb={1}>Company / COMPANY</FormLabel>
                  <Input
                    size="sm"
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    placeholder="e.g. Amazon, PhonePe, Walmart"
                    bg="gray.50"
                    border="1px solid" borderColor="gray.200"
                    color="#111827"
                  />
                </FormControl>
              </HStack>

              <HStack spacing={3}>
                <FormControl flex={2}>
                  <FormLabel fontSize="xs" color="#374151" mb={1}>REALM / LOCATION</FormLabel>
                  <Input
                    size="sm"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    bg="gray.50"
                    border="1px solid" borderColor="gray.200"
                    color="#111827"
                  />
                </FormControl>
                <FormControl flex={1.2}>
                  <FormLabel fontSize="xs" color="#374151" mb={1}>INITIAL STATUS</FormLabel>
                  <Select
                    size="sm"
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    bg="gray.50"
                    border="1px solid" borderColor="gray.200"
                    color="#111827"
                  >
                    <option value="Wishlist">Wishlist</option>
                    <option value="Applied">Applied</option>
                    <option value="Interviewing">Interviewing</option>
                  </Select>
                </FormControl>
              </HStack>

              <FormControl>
                <FormLabel fontSize="xs" color="#374151" mb={1}>Job URL (CAREERS PORTAL)</FormLabel>
                <Input
                  size="sm"
                  value={jobUrl}
                  onChange={(e) => setJobUrl(e.target.value)}
                  placeholder="https://..."
                  bg="gray.50"
                  border="1px solid" borderColor="gray.200"
                  color="#111827"
                />
              </FormControl>

              <FormControl>
                <FormLabel fontSize="xs" color="#374151" mb={1}>STRATEGY & NOTES</FormLabel>
                <Textarea
                  size="sm"
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Referral contact, recruiter link, salary targets..."
                  bg="gray.50"
                  border="1px solid" borderColor="gray.200"
                  color="#111827"
                />
              </FormControl>
            </VStack>
          </ModalBody>

          <ModalFooter borderTop="2px solid #2563EB">
            <Button size="sm" variant="ghost" fontSize="xs" color="#4B5563" mr={3} onClick={onClose}>
              CANCEL
            </Button>
            <Button type="submit" size="sm" className="arcade-btn-orange" isLoading={loading}>
              SAVE Job 💾
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  )
}
