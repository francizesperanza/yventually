import { Link } from 'react-router-dom'

type LegalPageProps = {
  document: 'privacy' | 'terms'
}

const contactEmail = 'franciz.esperanza@gmail.com'
const effectiveDate = 'January 2, 2027'

function LegalPage({ document }: LegalPageProps) {
  const isPrivacy = document === 'privacy'

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col px-6 py-10">
      <header className="mb-8 flex items-center justify-between gap-4">
        <Link to="/login" className="wordmark text-2xl italic">yventually</Link>
        <Link
          to="/login"
          className="font-momo text-sm text-[var(--dark-blue)] underline underline-offset-4"
        >
          Back to yventually
        </Link>
      </header>

      <article className="flex flex-col gap-5 font-momo leading-relaxed">
        <header>
          <h1 className="font-instrument text-4xl italic">
            {isPrivacy ? 'Privacy Policy' : 'Terms and Conditions'}
          </h1>
          <p className="mt-2 text-sm">Effective date: {effectiveDate}</p>
        </header>

        {isPrivacy ? <PrivacyContent /> : <TermsContent />}

        <section>
          <h2 className="font-instrument text-2xl italic">Contact</h2>
          <p>
            For questions, privacy requests, or account deletion, contact Franciz Emmanuelle
            Angelo L. Esperanza at{' '}
            <a className="text-[var(--dark-blue)] underline" href={`mailto:${contactEmail}`}>
              {contactEmail}
            </a>.
          </p>
        </section>
      </article>
    </main>
  )
}

function PrivacyContent() {
  return (
    <>
      <p>
        This Privacy Policy explains how Franciz Emmanuelle Angelo L. Esperanza (“we,” “us,”
        or “our”) handles information when you use yventually. We operate the service from
        the Philippines. We process personal data in accordance with applicable privacy
        laws, including the Philippine Data Privacy Act of 2012 and its implementing rules.
      </p>

      <section>
        <h2 className="font-instrument text-2xl italic">Information we handle</h2>
        <ul className="list-disc space-y-2 pl-6">
          <li>
            <strong>Account information:</strong> email address, username, and account
            identifiers. If you sign in with Google, Google provides account information
            needed to authenticate you. Passwords are handled by Supabase Auth and are not
            available to us in plain text.
          </li>
          <li>
            <strong>Information you add:</strong> group and couple memberships, private
            nicknames, invitations, messages, notifications, planning event details (such as
            title, date, time, and optional location), event responses, and reviews,
            including optional comments and images.
          </li>
          <li>
            <strong>Technical information:</strong> your browser necessarily sends connection
            and request information to the hosting and service providers that deliver
            yventually. Your browser stores the authentication session and your last
            selected pal group in local storage.
          </li>
        </ul>
      </section>

      <section>
        <h2 className="font-instrument text-2xl italic">How we use information</h2>
        <p>
          We use information to create and secure accounts, provide the app’s messaging,
          invitations and planning features, show content to the relevant pal group, respond
          to support and privacy requests, maintain the service, and meet legal obligations.
          We do not sell personal information or use it for third-party advertising.
        </p>
      </section>

      <section>
        <h2 className="font-instrument text-2xl italic">Who can see your content</h2>
        <p>
          Your account email is used for authentication and invitations. Your username and
          group-related information are available as needed to people in your couple or
          group. Messages, event details, responses, reviews, and pictures are shared with
          the members who can access that pal group or event. Couple nicknames are private
          to the person who sets them. Do not add information or images you do not want to
          share with those members.
        </p>
      </section>

      <section>
        <h2 className="font-instrument text-2xl italic">Service providers and transfers</h2>
        <p>
          We use Supabase for authentication, database, storage, and app services, and
          Cloudflare Pages to host the website. Google is involved when you choose Google
          sign-in; Google-hosted fonts and the Gmail sign-in image may also be requested by
          your browser. These providers process information under their own terms and
          privacy notices. Their systems may process or store information outside the
          Philippines, subject to their security and transfer practices.
        </p>
      </section>

      <section>
        <h2 className="font-instrument text-2xl italic">Retention and your choices</h2>
        <p>
          We keep account and app information while it is needed to provide yventually.
          To request access, correction, or deletion of your account and associated app
          content, email us using the contact details below. We may retain limited
          information where required by law or needed to resolve a dispute, and backups
          may take time to expire. You can clear the saved pal selection by clearing this
          site’s local storage in your browser.
        </p>
      </section>

      <section>
        <h2 className="font-instrument text-2xl italic">Security and children</h2>
        <p>
          We use service providers and access controls intended to protect information, but
          no online service can guarantee absolute security. yventually is for people aged
          16 and older. We do not knowingly invite anyone under 16 to use the service. If
          you believe a person under 16 has provided information, contact us so we can
          review and remove it.
        </p>
      </section>

      <section>
        <h2 className="font-instrument text-2xl italic">Changes to this policy</h2>
        <p>
          We may update this policy as the service changes. We will update the effective
          date when we publish a new version. Continued use after an update means the
          updated policy applies to your use going forward.
        </p>
      </section>
    </>
  )
}

function TermsContent() {
  return (
    <>
      <p>
        These Terms and Conditions govern your use of yventually, operated by Franciz
        Emmanuelle Angelo L. Esperanza (“we,” “us,” or “our”) from the Philippines. By
        creating an account or using the service, you agree to these terms. If you do not
        agree, do not use yventually.
      </p>

      <section>
        <h2 className="font-instrument text-2xl italic">Eligibility and your account</h2>
        <p>
          You must be at least 16 years old to create or use an account. By signing up, you
          confirm that you meet this requirement. Provide accurate account information and
          keep your sign-in credentials secure. You are responsible for activity under
          your account and should contact us promptly if you suspect unauthorized access.
        </p>
      </section>

      <section>
        <h2 className="font-instrument text-2xl italic">Using yventually</h2>
        <p>
          You may use the service to communicate and plan with people you know. You agree
          not to break the law, interfere with the service or its security, impersonate
          someone, send abusive or unwanted invitations, or upload content that violates
          another person’s rights. Only invite people you have a legitimate reason to
          contact.
        </p>
      </section>

      <section>
        <h2 className="font-instrument text-2xl italic">Your content and sharing</h2>
        <p>
          You retain your rights to content you submit. You give us permission to host,
          store, process, and display that content only as needed to operate and secure the
          service and provide its features. Content you add to a couple, group,
          or event may be visible to its members. You are responsible for having permission
          to share any text, location, or image you submit. The service is not end-to-end
          encrypted; do not use it for information that requires that level of
          confidentiality.
        </p>
      </section>

      <section>
        <h2 className="font-instrument text-2xl italic">Third-party services</h2>
        <p>
          yventually relies on third-party providers, including Supabase, Cloudflare, and
          optionally Google. Their services are subject to their own terms and policies.
          We are not responsible for services or content controlled by those providers.
        </p>
      </section>

      <section>
        <h2 className="font-instrument text-2xl italic">Availability and changes</h2>
        <p>
          We aim to keep yventually useful and available but do not promise uninterrupted,
          error-free service or permanent availability of any feature or content. We may
          change, suspend, or discontinue parts of the service. We may restrict or end
          access if you violate these terms or use the service in a way that creates risk
          or legal exposure.
        </p>
      </section>

      <section>
        <h2 className="font-instrument text-2xl italic">Disclaimers and liability</h2>
        <p>
          To the extent permitted by law, the service is provided “as is” and “as
          available.” Nothing in these terms excludes rights or remedies that cannot
          legally be excluded. To the extent permitted by applicable law, we are not
          liable for indirect or consequential loss arising from use of the service. These
          terms do not limit liability where the law does not allow that limitation.
        </p>
      </section>

      <section>
        <h2 className="font-instrument text-2xl italic">Privacy and account deletion</h2>
        <p>
          Our <Link className="text-[var(--dark-blue)] underline" to="/privacy">Privacy Policy</Link>
          {' '}explains how information is handled. You may request account deletion by
          contacting us. Deletion may remove your account and associated app data, subject
          to legal retention requirements and backup expiry.
        </p>
      </section>

      <section>
        <h2 className="font-instrument text-2xl italic">Governing law and updates</h2>
        <p>
          These terms are governed by the laws of the Philippines, subject to any mandatory
          protections that apply to you. Any dispute will be handled by a court with
          competent jurisdiction in the Philippines, unless applicable law requires
          otherwise. We may update these terms by publishing a revised version with a new
          effective date. Continued use after the update means you accept the revised
          terms.
        </p>
      </section>
    </>
  )
}

export default LegalPage
