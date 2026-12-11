import { LEGAL } from '../../config/legal'
import { VOICE } from '../../config/voice'
import { List, LegalPage, Section } from './LegalPage'

/** The privacy notice. Plain language; the sign-up checkbox points here. */
export function PrivacyPage() {
  return (
    <LegalPage title="Privacy notice">
      <p>
        ShortPace helps you run, with a plan and a coach if you want one. This page says what we
        keep about you, why, who can see it, and how to take it back.
      </p>

      <Section id="who" title="Who is responsible">
        <p>
          {LEGAL.controller} runs ShortPace and decides how your data is used. Write to{' '}
          <a href={`mailto:${LEGAL.contactEmail}`} className="font-semibold text-accent underline">
            {LEGAL.contactEmail}
          </a>{' '}
          with any question or request. You have a real person on the other end.
        </p>
      </Section>

      <Section id="without-account" title="Without an account">
        <p>
          You can use ShortPace without an account. Then your profile, runs and shop purchases stay
          in this browser only, and nothing is sent to us. Clearing the site data in your browser
          deletes them.
        </p>
      </Section>

      <Section id="what" title="What we keep when you have an account">
        <List>
          <li>Your email address and a password (we keep only a scrambled form of it).</li>
          <li>
            Your nickname, and your real name and coach role if you give them. Your birth year (it
            sets your age category) and your answers about how much you run.
          </li>
          <li>Your runs, plan, goal, XP, coins, badges and runner look.</li>
          <li>
            Messages with your coach or runner, including voice recordings. Recordings are deleted
            after {VOICE.keepDays} days; the text messages stay until you delete your account.
          </li>
          <li>Which coach you share with, and when you agreed.</li>
          <li>The date you agreed to this notice, and which version of it.</li>
        </List>
      </Section>

      <Section id="why" title="Why, and the legal basis">
        <p>
          We use this only to run your plan, show your progress and let you talk to your coach. We
          don’t sell it, show ads, or run analytics or tracking.
        </p>
        <p>
          We need your data to give you what you signed up for: an account, a plan and a coach if
          you want one (GDPR Article 6(1)(b)). You agree to this notice when you make an account,
          and we keep the date.
        </p>
        <p>
          <strong>We do not collect health data.</strong> ShortPace accounts keep no heart rate: the
          app doesn’t ask for it, and heart rate in a file you import is left out. Please don’t put
          health information in run notes or chats either. Anything you do write there is stored
          like the rest, and you can delete it, or your whole account, at any time.
        </p>
        <p>
          Without an account, the browser-only mode can still keep heart rate, on your own device
          only.
        </p>
      </Section>

      <Section id="who-sees" title="Who can see it">
        <List>
          <li>
            <strong>You.</strong>
          </li>
          <li>
            <strong>A coach, only after you accept their invitation.</strong> They see your runs and
            plan, and you can chat. You or they can end it at any time and the sharing stops.
          </li>
          <li>
            <strong>Your squad: the other runners of your coach.</strong> They see your nickname and
            runner picture, nothing else. You can hide yourself in Settings; then you don’t see them
            either.
          </li>
          <li>
            <strong>Our service providers</strong>, who handle data for us under contract: Supabase
            (database and login, in the EU), an email service (sends the confirmation and password
            emails, so it sees your email address), and Cloudflare Turnstile (checks that a visitor
            is a person on the sign-up and login pages; it sees that visit).
          </li>
          <li>
            GitHub Pages serves this website. Like any web server it sees your IP address when you
            open the page.
          </li>
        </List>
        <p>Nobody else. We don’t share your data for advertising.</p>
      </Section>

      <Section id="where" title="Where it is kept">
        <p>
          In a database in the European Union. Your browser keeps one thing: your login session, so
          you stay logged in. We use no cookies for tracking.
        </p>
      </Section>

      <Section id="how-long" title="How long">
        <p>
          Until you delete your account, except voice recordings, which go after {VOICE.keepDays}{' '}
          days. When you delete your account everything is erased, including chats (the other person
          loses that chat too). Recordings are removed within about a day. Backups of the database
          age out on their own, within a few weeks.
        </p>
      </Section>

      <Section id="rights" title="Your rights">
        <List>
          <li>
            <strong>See and take your data:</strong> Settings, “Download all my data”.
          </li>
          <li>
            <strong>Correct it:</strong> edit your profile and runs in the app.
          </li>
          <li>
            <strong>Delete it:</strong> Settings, “Delete my account”.
          </li>
          <li>
            <strong>Withdraw your agreement:</strong> delete your account, or write to us.
          </li>
          <li>
            <strong>Complain:</strong> to the data protection authority in your country. We’d like
            the chance to fix it first.
          </li>
        </List>
        <p>If a button doesn’t work for you, write to us and we’ll do it by hand.</p>
      </Section>

      <Section id="age" title="Age">
        <p>
          ShortPace accounts are for people aged 18 or older. You confirm this when you sign up.
        </p>
      </Section>

      <Section id="accessibility" title="Accessibility">
        <p>
          We aim for the WCAG 2.2 AA standard. We check with automated tests, with the keyboard, and
          with zoom. We haven’t finished testing every screen with every screen reader. If something
          blocks you, tell us at {LEGAL.contactEmail} and we’ll fix it.
        </p>
      </Section>

      <Section id="changes" title="Changes">
        <p>
          If this notice changes in a way that matters, we ask you to agree again before you
          continue.
        </p>
      </Section>
    </LegalPage>
  )
}
