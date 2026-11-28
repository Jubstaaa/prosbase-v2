import { Link } from 'react-router'

import { LastUpdated } from './last-updated.tsx'
import { LEGAL_LAST_UPDATED } from './legal.constants.ts'

export function PrivacyPolicyPage() {
    return (
        <div className="container mx-auto max-w-4xl px-4 py-12">
            <h1 className="text-4xl font-bold mb-8">Privacy Policy</h1>
            <LastUpdated date={LEGAL_LAST_UPDATED.privacyPolicy} />
            <div className="space-y-8 text-sm leading-relaxed text-white/70">
                <section>
                    <h2 className="text-xl font-semibold mb-3 text-white">
                        Privacy Notice
                    </h2>
                    <p>
                        Please read our Privacy Notice carefully as it describes
                        our collection, use, disclosure, retention, and
                        protection of your personal information. This notice
                        applies to any website or service referencing this
                        Privacy Notice. By providing us with your personal
                        information in any way described below, you agree that
                        we may collect, store, and use it as described.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold mb-3 text-white">
                        Who We Are
                    </h2>
                    <p>
                        PROSBASE is a website that allows people to track
                        professional League of Legends players' ranked in-game
                        stats by finding their in-game IDs. PROSBASE is
                        responsible for processing your personal data. This data
                        protection policy describes our practices regarding the
                        collection, use, and transfer of your personal data. We
                        are committed to respecting your privacy and protecting
                        your personal data in accordance with data protection
                        regulations.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold mb-3 text-white">
                        What Data We Collect
                    </h2>
                    <p className="mb-3">
                        We collect information about you and any other party
                        whose details you provide to us when you:
                    </p>
                    <ul className="list-disc list-inside space-y-1 ml-2">
                        <li>
                            Complete online forms, take part in surveys, enter
                            competitions or prize draws, download information,
                            or participate in interactive areas on our website.
                        </li>
                        <li>
                            Provide your contact details when accessing our
                            websites or services or updating those details.
                        </li>
                        <li>
                            Contact us offline, for example by telephone, email,
                            or post.
                        </li>
                    </ul>
                    <p className="mt-3">
                        We also collect information from your devices and
                        browsers, such as device identification number and type,
                        location information, connection information, page
                        views, traffic to and from sites, referral URL, ad data,
                        and your IP address. We may use cookies or similar
                        technologies for this purpose.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold mb-3 text-white">
                        How We Use Your Information
                    </h2>
                    <p className="mb-3">
                        To the extent permissible under applicable law, we use
                        your information to:
                    </p>
                    <ul className="list-disc list-inside space-y-1 ml-2">
                        <li>
                            Provide information and services you have requested.
                        </li>
                        <li>
                            Compare information for accuracy and verify it with
                            third parties.
                        </li>
                        <li>
                            Provide, maintain, protect, and improve any
                            products, services, and information you have
                            requested from us.
                        </li>
                        <li>
                            Manage and administer your use of products and
                            services you have asked us to provide.
                        </li>
                        <li>
                            Manage our relationship with you (for example,
                            customer services and support activities).
                        </li>
                        <li>
                            Monitor, measure, improve, and protect our content,
                            website, and services, and provide an enhanced,
                            personalized user experience for you.
                        </li>
                        <li>
                            Undertake internal testing of our website, systems,
                            and services to test and improve their security and
                            performance.
                        </li>
                        <li>
                            Provide you with any information that we are
                            required to send you to comply with our regulatory
                            or legal obligations.
                        </li>
                        <li>
                            Detect, prevent, investigate, or remediate crime,
                            illegal or prohibited activities, or otherwise
                            protect our legal rights.
                        </li>
                        <li>
                            Contact you to see if you would like to take part in
                            our customer research.
                        </li>
                        <li>
                            Monitor, carry out statistical analysis and
                            benchmarking, provided that in such circumstances it
                            is on an aggregated basis which will not be linked
                            back to you or any living individual.
                        </li>
                        <li>
                            Deliver targeted advertising, marketing, or
                            information to you which may be useful, based on
                            your use of the website or services.
                        </li>
                    </ul>
                </section>

                <section>
                    <h2 className="text-xl font-semibold mb-3 text-white">
                        Sharing Your Information
                    </h2>
                    <p className="mb-3">We may share your information with:</p>
                    <ul className="list-disc list-inside space-y-1 ml-2">
                        <li>
                            Customer relationship management software to provide
                            you with any information, products, or services that
                            you have requested.
                        </li>
                        <li>
                            Our service providers and agents or third parties
                            which process information on our behalf to help us
                            provide you with the products, services, and
                            information you have requested.
                        </li>
                        <li>
                            Partners, including website and mobile app
                            publishers, resellers, and developers that may help
                            us provide you with the products, services, and
                            information you have requested.
                        </li>
                        <li>
                            Third parties where you have a relationship with
                            that third party and you have consented to us
                            sending information.
                        </li>
                        <li>Third parties for marketing purposes.</li>
                        <li>Credit reference and fraud prevention agencies.</li>
                        <li>
                            Law enforcement agencies so that they may detect or
                            prevent crime or prosecute offenders.
                        </li>
                        <li>
                            Any third party in the context of actual or
                            threatened legal proceedings provided we can do so
                            lawfully.
                        </li>
                        <li>
                            Any third party to meet our legal and regulatory
                            obligations.
                        </li>
                        <li>
                            Our own professional advisors and auditors for the
                            purpose of seeking professional advice or to meet
                            our audit responsibilities.
                        </li>
                        <li>
                            Another organization if we sell or buy any business
                            or assets.
                        </li>
                        <li>
                            Government departments where reporting is mandatory
                            under applicable law.
                        </li>
                    </ul>
                    <p className="mt-3">
                        We may share non-personally identifiable information
                        about the use of our website, applications, products, or
                        services publicly or with third parties, but this will
                        not include information that can be used to identify
                        you.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold mb-3 text-white">
                        Marketing
                    </h2>
                    <p>
                        From time to time, we may use your information to
                        contact you with details about our products and services
                        which we feel may be of interest to you. You have the
                        right at any time to stop us from contacting you for
                        marketing purposes. If you wish to exercise these
                        rights, you can do so by sending us an email to{' '}
                        <a
                            className="text-brand-500 hover:underline"
                            href="mailto:privacy@prosbase.com">
                            privacy@prosbase.com
                        </a>
                        . You can also unsubscribe from any email marketing
                        using the links provided in the emails we send to you.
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
                            The right to have your information rectified or
                            erased or place restrictions on processing your
                            information.
                        </li>
                        <li>
                            The right to object to the processing of your
                            information (e.g., for direct marketing purposes).
                        </li>
                        <li>
                            The right to have any information you provided to us
                            on an automated basis returned to you in a
                            structured, commonly used, and machine-readable
                            format ("data portability").
                        </li>
                        <li>
                            Where the processing of your information is based on
                            your consent, the right to withdraw that consent
                            subject to legal or contractual restrictions.
                        </li>
                        <li>
                            The right to object to any decisions based on the
                            automated processing of your personal data,
                            including profiling.
                        </li>
                        <li>
                            The right to lodge a complaint with the supervisory
                            authority responsible for data protection matters.
                        </li>
                    </ul>
                    <p className="mt-3">
                        If you request a copy of your information, you may be
                        required to pay a statutory fee. If we hold any
                        information about you which is incorrect or if there are
                        any changes to your details, please let us know so that
                        we can keep our records accurate and up to date.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold mb-3 text-white">
                        Security and Storage of Information
                    </h2>
                    <p>
                        We take the security of your personal data seriously and
                        use various measures to protect it. However, please note
                        that no method of transmission over the Internet or
                        method of electronic storage is completely secure. If
                        you believe your account has been compromised, please
                        contact us at{' '}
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
                        website and some of our applications or services, or
                        parts of them, may also be hosted outside of the UAE,
                        and this means that we may transfer any information
                        which is submitted by you through the website outside of
                        the UAE.
                    </p>
                    <p className="mb-3">
                        We may use service providers based outside of the UAE to
                        help us provide our website and services to you. We take
                        steps to ensure that where your information is
                        transferred outside of the UAE by our service providers,
                        appropriate measures and controls are in place to
                        protect that information in accordance with applicable
                        data protection laws and regulations.
                    </p>
                    <p>
                        By using our website, products, or services, you consent
                        to the transfer of your information outside the UAE in
                        the circumstances set out in this Privacy Notice. If you
                        do not want your information to be transferred outside
                        the UAE, you should not use our website, applications,
                        or services.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold mb-3 text-white">
                        Cookies, Analytics, and Traffic Data
                    </h2>
                    <p>
                        We use cookies and similar technologies to keep the
                        website working, to understand how it is used, and to
                        personalize your experience. Which cookies we set, what
                        each one is for, and how to restrict or block them is
                        set out in full in our{' '}
                        <Link
                            className="text-brand-500 hover:underline"
                            to="/cookies">
                            Cookie Policy
                        </Link>
                        .
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold mb-3 text-white">
                        Changes to Our Privacy Notice
                    </h2>
                    <p>
                        We may change our Privacy Notice from time to time.
                        However, we will not reduce your rights under this
                        Privacy Notice. We will always update this Privacy
                        Notice on our website, so please try to read it when you
                        visit the website.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold mb-3 text-white">
                        Contact Us
                    </h2>
                    <p>
                        If you have any queries about how we treat your
                        information, the contents of this notice, your rights
                        under local law, how to update your records, or how to
                        obtain a copy of the information that we hold about you,
                        please send an email to{' '}
                        <a
                            className="text-brand-500 hover:underline"
                            href="mailto:privacy@prosbase.com">
                            privacy@prosbase.com
                        </a>
                        .
                    </p>
                </section>
            </div>
        </div>
    )
}
