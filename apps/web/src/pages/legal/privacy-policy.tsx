import { Link } from 'react-router'

import { LastUpdated } from './last-updated.tsx'
import { LEGAL_LAST_UPDATED } from './legal.constants.ts'
import {
    PrivacyHowWeUseSections,
    PrivacyIntroSections,
    PrivacySharingSections,
} from './privacy-sections.tsx'

export function PrivacyPolicyPage() {
    return (
        <div className="container mx-auto max-w-4xl px-4 py-12">
            <h1 className="text-4xl font-bold mb-8">Privacy Policy</h1>
            <LastUpdated date={LEGAL_LAST_UPDATED.privacyPolicy} />
            <div className="space-y-8 text-sm leading-relaxed text-white/70">
                <PrivacyIntroSections />
                <PrivacyHowWeUseSections />
                <PrivacySharingSections />
                <PrivacyMarketingSections />
                <PrivacySecurityAndStorageSections />
                <PrivacyPolicyChangesSections />
            </div>
        </div>
    )
}

function PrivacyMarketingSections() {
    return (
        <>
            <section>
                <h2 className="text-xl font-semibold mb-3 text-white">
                    Marketing
                </h2>
                <p>
                    From time to time, we may use your information to contact
                    you with details about our products and services which we
                    feel may be of interest to you. You have the right at any
                    time to stop us from contacting you for marketing purposes.
                    If you wish to exercise these rights, you can do so by
                    sending us an email to{' '}
                    <a
                        className="text-brand-500 hover:underline"
                        href="mailto:privacy@prosbase.com">
                        privacy@prosbase.com
                    </a>
                    . You can also unsubscribe from any email marketing using
                    the links provided in the emails we send to you.
                </p>
            </section>

            <section>
                <h2 className="text-xl font-semibold mb-3 text-white">
                    Your Information and Your Rights
                </h2>
                <p className="mb-3">
                    In certain circumstances, you have the following rights:
                </p>
                <ul className="list-disc list-inside space-y-1 ml-2">
                    <li>
                        The right to be told how we use your information and
                        obtain access to your information.
                    </li>
                    <li>
                        The right to have your information rectified or erased
                        or place restrictions on processing your information.
                    </li>
                    <li>
                        The right to object to the processing of your
                        information (e.g., for direct marketing purposes).
                    </li>
                    <li>
                        The right to have any information you provided to us on
                        an automated basis returned to you in a structured,
                        commonly used, and machine-readable format ("data
                        portability").
                    </li>
                    <li>
                        Where the processing of your information is based on
                        your consent, the right to withdraw that consent subject
                        to legal or contractual restrictions.
                    </li>
                    <li>
                        The right to object to any decisions based on the
                        automated processing of your personal data, including
                        profiling.
                    </li>
                    <li>
                        The right to lodge a complaint with the supervisory
                        authority responsible for data protection matters.
                    </li>
                </ul>
                <p className="mt-3">
                    If you request a copy of your information, you may be
                    required to pay a statutory fee. If we hold any information
                    about you which is incorrect or if there are any changes to
                    your details, please let us know so that we can keep our
                    records accurate and up to date.
                </p>
            </section>
        </>
    )
}

function PrivacyPolicyChangesSections() {
    return (
        <>
            <section>
                <h2 className="text-xl font-semibold mb-3 text-white">
                    Changes to Our Privacy Notice
                </h2>
                <p>
                    We may change our Privacy Notice from time to time. However,
                    we will not reduce your rights under this Privacy Notice. We
                    will always update this Privacy Notice on our website, so
                    please try to read it when you visit the website.
                </p>
            </section>

            <section>
                <h2 className="text-xl font-semibold mb-3 text-white">
                    Contact Us
                </h2>
                <p>
                    If you have any queries about how we treat your information,
                    the contents of this notice, your rights under local law,
                    how to update your records, or how to obtain a copy of the
                    information that we hold about you, please send an email to{' '}
                    <a
                        className="text-brand-500 hover:underline"
                        href="mailto:privacy@prosbase.com">
                        privacy@prosbase.com
                    </a>
                    .
                </p>
            </section>
        </>
    )
}

function PrivacySecurityAndStorageSections() {
    return (
        <>
            <section>
                <h2 className="text-xl font-semibold mb-3 text-white">
                    Security and Storage of Information
                </h2>
                <p>
                    We take the security of your personal data seriously and use
                    various measures to protect it. However, please note that no
                    method of transmission over the Internet or method of
                    electronic storage is completely secure. If you believe your
                    account has been compromised, please contact us at{' '}
                    <a
                        className="text-brand-500 hover:underline"
                        href="mailto:privacy@prosbase.com">
                        privacy@prosbase.com
                    </a>
                    .
                </p>
            </section>

            <section>
                <h2 className="text-xl font-semibold mb-3 text-white">
                    Transfers Outside of the UAE
                </h2>
                <p className="mb-3">
                    Personal information in the UAE is protected by data
                    protection laws, but other countries do not necessarily
                    protect your personal information in the same way. Our
                    website and some of our applications or services, or parts
                    of them, may also be hosted outside of the UAE, and this
                    means that we may transfer any information which is
                    submitted by you through the website outside of the UAE.
                </p>
                <p className="mb-3">
                    We may use service providers based outside of the UAE to
                    help us provide our website and services to you. We take
                    steps to ensure that where your information is transferred
                    outside of the UAE by our service providers, appropriate
                    measures and controls are in place to protect that
                    information in accordance with applicable data protection
                    laws and regulations.
                </p>
                <p>
                    By using our website, products, or services, you consent to
                    the transfer of your information outside the UAE in the
                    circumstances set out in this Privacy Notice. If you do not
                    want your information to be transferred outside the UAE, you
                    should not use our website, applications, or services.
                </p>
            </section>

            <section>
                <h2 className="text-xl font-semibold mb-3 text-white">
                    Cookies, Analytics, and Traffic Data
                </h2>
                <p>
                    We use cookies and similar technologies to keep the website
                    working, to understand how it is used, and to personalize
                    your experience. Which cookies we set, what each one is for,
                    and how to restrict or block them is set out in full in our{' '}
                    <Link
                        className="text-brand-500 hover:underline"
                        to="/cookies">
                        Cookie Policy
                    </Link>
                    .
                </p>
            </section>
        </>
    )
}
