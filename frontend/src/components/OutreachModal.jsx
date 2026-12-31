import React, { useState, useEffect } from 'react'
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
  Text,
  Badge,
  useToast,
  FormControl,
  FormLabel,
  Box,
  Flex,
} from '@chakra-ui/react'
import { FiCopy, FiRefreshCw, FiExternalLink, FiSend, FiMail, FiCheck } from 'react-icons/fi'
import { api } from '../api'

export default function OutreachModal({ isOpen, onClose, contact, profile = {} }) {
  const toast = useToast()
  const [strategy, setStrategy] = useState('referral')
  const [targetRole, setTargetRole] = useState('')
  const [recipientEmail, setRecipientEmail] = useState('')
  const [connectionNote, setConnectionNote] = useState('')
  const [emailSubject, setEmailSubject] = useState('')
  const [emailBody, setEmailBody] = useState('')
  const [attachmentFilename, setAttachmentFilename] = useState('')
  const [loading, setLoading] = useState(false)
  const [sendingEmail, setSendingEmail] = useState(false)
  const [deliveryStatus, setDeliveryStatus] = useState(null)

  useEffect(() => {
    if (contact) {
      if ((contact.role_category || contact.department || '').includes('Recruiter')) setStrategy('recruiter')
      else if ((contact.role_category || contact.department || '').includes('Manager')) setStrategy('manager')
      else setStrategy('referral')

      setTargetRole(profile?.title || 'Software Engineer / Backend Developer')
      setRecipientEmail(contact.predicted_email || '')
      setAttachmentFilename(contact.attachment_filename || contact.pdf_filename || '')
      setDeliveryStatus(null)

      if (contact.connection_note) {
        setConnectionNote(contact.connection_note)
        setEmailSubject(contact.email_subject || `Referral / Application Inquiry - ${contact.company}`)
        setEmailBody(contact.email_pitch || '')
      } else {
        handleGenerateOutreach()
      }
    }
  }, [contact])

  const handleGenerateOutreach = async () => {
    if (!contact) return
    setLoading(true)
    try {
      const res = await api.generateContactOutreach({
        contact_name: contact.name,
        contact_role: contact.headline || contact.title || contact.role_category,
        company: contact.company,
        target_role: targetRole || 'Software Engineer',
        outreach_type: strategy,
        job_link: contact.job_url || '',
      })
      if (res.success && res.outreach) {
        const o = res.outreach
        setConnectionNote(o.connection_note || '')
        setEmailSubject(o.email_subject || `Application Inquiry - ${contact.company}`)
        setEmailBody(o.full_message || '')
      }
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  const handleSendViaSmtp = async () => {
    if (!recipientEmail || !emailBody) {
      toast({
        title: 'Missing Fields',
        description: 'Recipient email and message body are required.',
        status: 'warning',
        duration: 3000,
      })
      return
    }

    setSendingEmail(true)
    setDeliveryStatus(null)

    try {
      const res = await api.sendReferralEmail({
        recipient_email: recipientEmail,
        subject: emailSubject,
        body: emailBody,
        attachment_filename: attachmentFilename.trim() || undefined,
      })

      if (res.delivered) {
        setDeliveryStatus({ success: true, message: `Dispatched to ${recipientEmail} via SMTP!` })
        toast({
          title: 'TRANSMISSION SENT VIA SMTP!',
          description: `Delivered to ${recipientEmail}.`,
          status: 'success',
          duration: 4000,
        })
      } else {
        setDeliveryStatus({ success: false, message: res.message || 'SMTP delivery failed.' })
        toast({
          title: 'SMTP Dispatch Notice',
          description: res.message || 'Check SMTP configuration in Settings.',
          status: 'info',
          duration: 4500,
        })
        if (res.mailto_url) {
          window.open(res.mailto_url, '_blank')
        }
      }
    } catch (err) {
      toast({
        title: 'Send Error',
        description: err.message,
        status: 'error',
        duration: 4000,
      })
    } finally {
      setSendingEmail(false)
    }
  }

  const handleOpenMailClient = () => {
    const params = new URLSearchParams({
      subject: emailSubject,
      body: emailBody,
    })
    window.location.href = `mailto:${recipientEmail}?${params.toString()}`
  }

  const handleCopy = (text, label) => {
    if (!text) return
    navigator.clipboard.writeText(text)
    toast({ title: `${label} copied!`, status: 'success', duration: 1500 })
  }

  const noteLength = connectionNote.length
  const isOverLimit = noteLength > 300

  return (
    <Modal isOpen={isOpen} onClose={onClose} size={{ base: 'full', md: 'xl' }} isCentered>
      <ModalOverlay backdropFilter="blur(8px)" bg="blackAlpha.800" />
      <ModalContent
        bg="white"
        border="1px solid" borderColor="gray.200"
        boxShadow="xs"
        color="#111827"
        maxW={{ base: '100%', md: '780px' }}
      >
        <ModalHeader borderBottom="2px solid #2563EB" color="#374151">
          <Text fontSize="sm">
            TRANSMIT OUTREACH // Company ALLY DISPATCH
          </Text>
        </ModalHeader>
        <ModalCloseButton color="#374151" />

        <ModalBody py={4}>
          <Text fontSize="xs" color="#374151" mb={3}>
            TARGET Company ALLY: {contact?.name} ({contact?.role_category || contact?.department || 'Engineering'}) @ {contact?.company}
          </Text>

          <Flex gap={3} wrap={{ base: 'wrap', sm: 'nowrap' }} mb={4}>
            <FormControl flex={1}>
              <FormLabel fontSize="xs" color="#374151" mb={1}>OUTREACH STRATEGY</FormLabel>
              <Select
                size="xs"
                value={strategy}
                onChange={(e) => setStrategy(e.target.value)}
                bg="gray.50"
                border="1px solid" borderColor="gray.200"
                color="#111827"
              >
                <option value="recruiter">Recruiter / Talent Scout Hook</option>
                <option value="manager">Engineering Manager / Team Alignment</option>
                <option value="referral">Peer Engineer / Referral Request</option>
              </Select>
            </FormControl>

            <FormControl flex={1}>
              <FormLabel fontSize="xs" color="#374151" mb={1}>TARGET Job TITLE</FormLabel>
              <Input
                size="xs"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                bg="gray.50"
                border="1px solid" borderColor="gray.200"
                color="#111827"
              />
            </FormControl>

            <Button
              size="xs"
              className="arcade-btn"
              mt={{ base: 2, sm: 4 }}
              leftIcon={<FiRefreshCw className={loading ? 'spin' : ''} />}
              isLoading={loading}
              onClick={handleGenerateOutreach}
            >
              REGENERATE
            </Button>
          </Flex>

          {/* Recipient Email Address Bar */}
          <Box mb={4} p={3} className="arcade-card" bg="gray.50" border="1px solid #2563EB">
            <FormControl>
              <Flex justify="space-between" align="center" mb={1}>
                <FormLabel fontSize="xs" color="#374151" mb={0}>RECIPIENT EMAIL TRANSMISSION</FormLabel>
                {contact?.email_confidence && (
                  <Badge bg="#2563EB" color="#FFFFFF" fontSize="xs">
                    {contact.email_confidence} DELIVERABILITY
                  </Badge>
                )}
              </Flex>
              <Input
                size="sm"
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                placeholder="e.g. recruiter@company.com"
                bg="white"
                border="1px solid rgba(37, 99, 235, 0.08)"
                color="#111827"
              />
              <FormControl mt={2.5}>
                <FormLabel fontSize="xs" color="#374151" mb={1}>
                  ATTACH RESUME PDF (FROM OUTPUT FOLDER)
                </FormLabel>
                <Input
                  size="xs"
                  value={attachmentFilename}
                  onChange={(e) => setAttachmentFilename(e.target.value)}
                  placeholder="e.g. Resume_Google_Software.pdf (optional)"
                  bg="white"
                  border="1px solid rgba(37, 99, 235, 0.08)"
                  color="#111827"
                />
              </FormControl>
            </FormControl>
          </Box>

          {/* LinkedIn Connection Note */}
          <Box mb={4} p={3} className="arcade-card" bg="gray.50" border="1px solid #2563EB">
            <Flex justify="space-between" align="center" mb={1.5}>
              <Text fontSize="xs" color="#374151">
                🔗 LINKEDIN SHORT TRANSMISSION (MAX 300 CHARS)
              </Text>
              <HStack spacing={2}>
                <Badge bg={isOverLimit ? '#d9534f' : '#2563EB'} color="#111827" fontSize="xs">
                  {noteLength} / 300
                </Badge>
                <Button size="2xs" className="arcade-btn" leftIcon={<FiCopy />} onClick={() => handleCopy(connectionNote, 'LinkedIn Note')}>
                  COPY
                </Button>
              </HStack>
            </Flex>
            <Textarea
              size="xs"
              rows={3}
              value={connectionNote}
              onChange={(e) => setConnectionNote(e.target.value)}
              bg="white"
              border={`1px solid ${isOverLimit ? '#d9534f' : '#2563EB'}`}
              color="#111827"
            />
          </Box>

          {/* Full Cold Email / Referral Pitch */}
          <Box p={3} className="arcade-card" bg="gray.50" border="1px solid #2563EB">
            <Flex justify="space-between" align="center" mb={1.5}>
              <Text fontSize="xs" color="#374151">
                📧 IN-DEPTH REFERRAL TRANSMISSION DRAFT
              </Text>
              <HStack spacing={2}>
                <Button size="2xs" className="arcade-btn" leftIcon={<FiCopy />} onClick={() => handleCopy(`Subject: ${emailSubject}\n\n${emailBody}`, 'Email draft')}>
                  COPY
                </Button>
                <Button size="2xs" className="arcade-btn-yellow" leftIcon={<FiExternalLink />} onClick={handleOpenMailClient}>
                  MAIL APP ↗
                </Button>
              </HStack>
            </Flex>
            <Input
              size="xs"
              mb={2}
              value={emailSubject}
              onChange={(e) => setEmailSubject(e.target.value)}
              placeholder="Subject line..."
              bg="white"
              border="1px solid #2563EB"
              color="#111827"
            />
            <Textarea
              size="xs"
              rows={6}
              value={emailBody}
              onChange={(e) => setEmailBody(e.target.value)}
              placeholder="Full email message..."
              bg="white"
              border="1px solid #2563EB"
              color="#111827"
            />

            {/* Direct Send Action */}
            <Flex justify="space-between" align="center" mt={3} pt={2} borderTop="2px dashed rgba(37, 99, 235, 0.08)" wrap="wrap" gap={2}>
              <Box>
                {deliveryStatus && (
                  <Text fontSize="xs" color={deliveryStatus.success ? '#374151' : '#2563EB'}>
                    {deliveryStatus.success ? '✓ ' : 'ℹ️ '}{deliveryStatus.message}
                  </Text>
                )}
              </Box>
              <Button
                size="sm"
                className="arcade-btn-orange"
                leftIcon={<FiSend />}
                isLoading={sendingEmail}
                loadingText="Dispatching..."
                onClick={handleSendViaSmtp}
              >
                DISPATCH VIA SMTP 🚀
              </Button>
            </Flex>
          </Box>
        </ModalBody>

        <ModalFooter borderTop="2px solid #2563EB">
          <HStack spacing={2}>
            {contact?.profile_url && (
              <Button as="a" href={contact.profile_url} target="_blank" size="sm" className="arcade-btn" rightIcon={<FiExternalLink />}>
                LINKEDIN ↗
              </Button>
            )}
            <Button size="sm" variant="ghost" fontSize="xs" color="#4B5563" onClick={onClose}>
              CLOSE
            </Button>
          </HStack>
        </ModalFooter>
      </ModalContent>
    </Modal>
  )
}
