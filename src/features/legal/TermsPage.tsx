import { LEGAL } from '../../config/legal'
import { List, LegalPage, Section } from './LegalPage'

/** The terms of use. Short on purpose. */
export function TermsPage() {
  return (
    <LegalPage title="Terms">
      <p>By making an account or using ShortPace you accept these terms.</p>

      <Section id="not-medical" title="ShortPace is not medical advice">
        <p>
          Plans and numbers here are a guide for healthy adults. They are not medical advice. If you
          have a health condition, or feel pain, dizziness or chest discomfort, stop and talk to a
          doctor. You run at your own risk and choice.
        </p>
      </Section>

      <Section id="you" title="Your account">
        <List>
          <li>You are 18 or older, and the details you give are true.</li>
          <li>You keep your password safe. Don’t let others use your login.</li>
          <li>One person, one account.</li>
        </List>
      </Section>

      <Section id="behaviour" title="How to behave">
        <p>
          Be decent to the people you chat with. Don’t send abusive, illegal or unwanted messages,
          and don’t try to break in, overload or misuse the service. A coach may only see what a
          runner has agreed to share, and may not use it for anything else.
        </p>
      </Section>

      <Section id="service" title="The service">
        <p>
          ShortPace is a small project and is provided as it is. We try to keep it running and your
          data safe, but we can’t promise it will never be down or lose data, so keep a backup (
          Settings, “Download all my data”). We may change or stop the service; if we stop it, we
          tell you first and you can take your data.
        </p>
        <p>
          We may close an account that breaks these terms. Where the law gives you rights that can’t
          be waived, they stay.
        </p>
      </Section>

      <Section id="contact" title="Contact">
        <p>
          {LEGAL.controller},{' '}
          <a href={`mailto:${LEGAL.contactEmail}`} className="font-semibold text-accent underline">
            {LEGAL.contactEmail}
          </a>
          . What we do with your data is in the privacy notice.
        </p>
      </Section>
    </LegalPage>
  )
}
