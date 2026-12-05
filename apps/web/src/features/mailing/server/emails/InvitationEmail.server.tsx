import {
  Body,
  Button,
  Container,
  Head,
  Html,
  Preview,
  Section,
  Tailwind,
  Text
} from '@react-email/components'

interface InvitationEmailProps {
  organizationName: string
  roleLabel: string
  acceptUrl: string
}

export const InvitationEmail = ({
  organizationName,
  roleLabel,
  acceptUrl
}: InvitationEmailProps) => (
  <Html>
    <Head />
    <Preview>
      {organizationName} invited you to Folio as {roleLabel}
    </Preview>
    <Tailwind>
      <Body className="bg-[#fcfcfc] font-sans">
        <Container className="mx-auto max-w-xl px-4 py-8">
          <Section className="rounded-lg bg-white p-8 shadow-sm">
            <Text className="mb-4 text-2xl font-bold text-black">
              Join {organizationName} on Folio
            </Text>
            <Text className="mb-4 text-base text-black">
              {organizationName} invited you to join their firm on Folio as{' '}
              <strong>{roleLabel}</strong>.
            </Text>
            <Button
              href={acceptUrl}
              className="rounded-md bg-black px-5 py-3 text-base font-medium text-white"
            >
              Accept the invitation
            </Button>
            <Text className="mt-6 text-sm text-[#525252]">
              The link works once and expires in 7 days.
            </Text>
            <Section className="mt-8 border-t border-[#e4e4e4] pt-8">
              <Text className="text-sm text-[#525252]">
                You are receiving this email because someone at{' '}
                {organizationName} entered your email address to invite you. If
                you weren&apos;t expecting it, ignore this email: no account is
                created.
              </Text>
            </Section>
          </Section>
        </Container>
      </Body>
    </Tailwind>
  </Html>
)
