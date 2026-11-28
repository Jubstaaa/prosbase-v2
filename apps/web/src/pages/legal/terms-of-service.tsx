import { LastUpdated } from './last-updated.tsx'
import { LEGAL_LAST_UPDATED } from './legal.constants.ts'

export function TermsOfServicePage() {
    return (
        <div className="container mx-auto max-w-4xl px-4 py-12">
            <h1 className="text-4xl font-bold mb-8">Terms of Service</h1>
            <LastUpdated date={LEGAL_LAST_UPDATED.termsOfService} />
            <div className="space-y-8 text-sm leading-relaxed text-white/70">
                <section>
                    <p>
                        Please read these Terms of Service carefully before
                        using the{' '}
                        <a
                            className="text-brand-500 hover:underline"
                            href="https://www.prosbase.com">
                            https://www.prosbase.com
                        </a>{' '}
                        website (the "Service") operated by PROSBASE ("us",
                        "we", or "our"). Your access to and use of the Service
                        is conditioned on your acceptance of and compliance with
                        these Terms. These Terms apply to all visitors, users,
                        and others who access or use the Service.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold mb-3 text-white">
                        1. Agreement to Terms
                    </h2>
                    <p>
                        By using our Services, you agree to be bound by these
                        Terms. If you do not agree to these Terms, do not use
                        the Services.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold mb-3 text-white">
                        2. Privacy Policy
                    </h2>
                    <p>
                        Please refer to our Privacy Policy for information on
                        how we collect, use, and disclose information from our
                        users. Your use of the Services is subject to our
                        Privacy Policy.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold mb-3 text-white">
                        3. Changes to Terms or Services
                    </h2>
                    <p>
                        We may modify the Terms at any time in our sole
                        discretion. If we do so, we will let you know either by
                        posting the modified Terms on the Site or through other
                        communications. Continuing to use the Services after
                        changes are posted indicates your agreement to be bound
                        by the modified Terms. If you do not agree to be bound
                        by the modified Terms, you may not use the Services
                        anymore. We may change or discontinue all or any part of
                        the Services at any time and without notice at our sole
                        discretion.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold mb-3 text-white">
                        4. Who May Use the Services
                    </h2>
                    <p>
                        You may use the Services only if you are 13 years or
                        older and not barred from using the Services under
                        applicable law. Keep in mind most (if not all) of the
                        games for which our Services are designed already
                        require you to be at least this age to play them.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold mb-3 text-white">
                        5. Registration and Your Information
                    </h2>
                    <p>
                        If you want to use certain features of the Services, you
                        will need to create an account. You must provide
                        accurate, complete, and up-to-date information for your
                        Account and keep it updated. You agree that you will not
                        disclose your Account password to anyone and will notify
                        us immediately of any unauthorized use of your Account.
                        You are responsible for all activities that occur under
                        your Account, whether or not you know about them.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold mb-3 text-white">
                        6. Feedback
                    </h2>
                    <p>
                        We welcome feedback and suggestions for improving the
                        Services. By submitting Feedback, you grant us the right
                        to use, modify, and exploit the Feedback for any
                        purpose.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold mb-3 text-white">
                        7. Termination
                    </h2>
                    <p>
                        We may terminate or suspend access to our Service
                        immediately without prior notice or liability for any
                        reason, including if you breach the Terms. Upon
                        termination, your right to use the Service will cease
                        immediately. All provisions of the Terms which by their
                        nature should survive termination shall survive
                        termination, including ownership provisions, warranty
                        disclaimers, indemnity, and limitations of liability.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold mb-3 text-white">
                        8. Limitation of Liability
                    </h2>
                    <p className="mb-3">
                        To the maximum extent permitted by law, PROSBASE shall
                        not be liable for any indirect, incidental, special,
                        consequential, or punitive damages, or any loss of
                        profits or revenues, whether incurred directly or
                        indirectly, or any loss of data, use, goodwill, or other
                        intangible losses, resulting from:
                    </p>
                    <ul className="list-disc list-inside space-y-1 ml-2">
                        <li>
                            Your use of the Service or inability to use the
                            Service.
                        </li>
                        <li>
                            Any unauthorized access to or use of our servers
                            and/or any personal information stored therein.
                        </li>
                        <li>
                            Any interruption or cessation of transmission to or
                            from the Service.
                        </li>
                        <li>
                            Any bugs, viruses, trojans, or the like that may be
                            transmitted to or through our Service by any third
                            party.
                        </li>
                        <li>
                            Any errors or omissions in any content or for any
                            loss or damage incurred as a result of the use of
                            any content posted, emailed, transmitted, or
                            otherwise made available through the Service.
                        </li>
                    </ul>
                </section>

                <section>
                    <h2 className="text-xl font-semibold mb-3 text-white">
                        9. Indemnification
                    </h2>
                    <p className="mb-3">
                        You agree to indemnify, defend, and hold harmless
                        PROSBASE, its subsidiaries, affiliates, and their
                        respective officers, directors, employees, agents,
                        partners, and licensors from and against any claim,
                        liability, damage, loss, or demand, including reasonable
                        attorneys' fees, arising out of or relating to:
                    </p>
                    <ul className="list-disc list-inside space-y-1 ml-2">
                        <li>Your access to or use of the Service.</li>
                        <li>Your violation of these Terms.</li>
                        <li>
                            Your violation of any rights of another party,
                            including any users.
                        </li>
                        <li>Your breach of applicable law.</li>
                    </ul>
                </section>

                <section>
                    <h2 className="text-xl font-semibold mb-3 text-white">
                        10. Links to Third-Party Websites
                    </h2>
                    <p>
                        Our Service may contain links to third-party websites or
                        resources. We provide these links only as a convenience
                        and are not responsible for the content, privacy
                        policies, or practices of any third-party websites or
                        services. You acknowledge sole responsibility for and
                        assume all risk arising from your use of any third-party
                        websites or resources.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold mb-3 text-white">
                        11. Governing Law
                    </h2>
                    <p>
                        These Terms shall be governed and construed in
                        accordance with the laws of Dubai, United Arab Emirates,
                        without regard to its conflict of law provisions. Any
                        disputes arising in connection with these Terms shall be
                        subject to the exclusive jurisdiction of the courts of
                        Dubai, United Arab Emirates.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold mb-3 text-white">
                        12. Severability
                    </h2>
                    <p>
                        If any portion of the Terms is deemed void or
                        unenforceable, that provision shall be deemed severable
                        from the Terms and shall not affect the validity and
                        enforceability of the remaining provisions.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold mb-3 text-white">
                        13. Entire Agreement
                    </h2>
                    <p>
                        These Terms constitute the entire agreement between you
                        and us regarding the Service and supersede and replace
                        any prior agreements we might have between us regarding
                        the Service.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold mb-3 text-white">
                        14. Contact Us
                    </h2>
                    <p>
                        If you have any questions about these Terms, please
                        contact us at{' '}
                        <a
                            className="text-brand-500 hover:underline"
                            href="mailto:contact@prosbase.com">
                            contact@prosbase.com
                        </a>
                        .
                    </p>
                </section>
            </div>
        </div>
    )
}
