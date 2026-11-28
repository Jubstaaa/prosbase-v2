import { LastUpdated } from './last-updated.tsx'
import { LEGAL_LAST_UPDATED } from './legal.constants.ts'

export function CookiesPage() {
    return (
        <div className="container mx-auto max-w-4xl px-4 py-12">
            <h1 className="text-4xl font-bold mb-8">Cookie Policy</h1>
            <LastUpdated date={LEGAL_LAST_UPDATED.cookies} />
            <div className="space-y-8 text-sm leading-relaxed text-white/70">
                <section>
                    <p>
                        This Cookie Policy explains how PROSBASE uses cookies
                        and similar technologies to recognize you when you visit
                        our website at{' '}
                        <a
                            className="text-brand-500 hover:underline"
                            href="https://www.prosbase.com">
                            https://www.prosbase.com
                        </a>
                        . It explains what these technologies are and why we use
                        them, as well as your rights to control our use of them.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold mb-3 text-white">
                        What Are Cookies?
                    </h2>
                    <p>
                        Cookies are small text files stored on your device when
                        you visit a website. They are widely used to make
                        websites work or work more efficiently, as well as to
                        provide information to the website owners.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold mb-3 text-white">
                        Why Do We Use Cookies?
                    </h2>
                    <p className="mb-3">We use cookies to:</p>
                    <ul className="list-disc list-inside space-y-1 ml-2">
                        <li>Ensure our website functions properly.</li>
                        <li>Understand how our website is used.</li>
                        <li>Enhance your user experience.</li>
                        <li>Provide personalized content and ads.</li>
                    </ul>
                </section>

                <section>
                    <h2 className="text-xl font-semibold mb-3 text-white">
                        Types of Cookies We Use
                    </h2>
                    <ul className="list-disc list-inside space-y-2 ml-2">
                        <li>
                            <span className="text-white font-medium">
                                Strictly Necessary Cookies:
                            </span>{' '}
                            Essential for the website to function. These cookies
                            do not store any personally identifiable
                            information.
                        </li>
                        <li>
                            <span className="text-white font-medium">
                                Performance Cookies:
                            </span>{' '}
                            Collect information on how visitors use our website.
                            All information these cookies collect is aggregated
                            and therefore anonymous.
                        </li>
                        <li>
                            <span className="text-white font-medium">
                                Targeting Cookies:
                            </span>{' '}
                            Used to deliver ads more relevant to you and your
                            interests. They are usually placed by advertising
                            networks with the website operator's permission.
                        </li>
                    </ul>
                </section>

                <section>
                    <h2 className="text-xl font-semibold mb-3 text-white">
                        How to Manage Cookies
                    </h2>
                    <p>
                        You can manage your cookie preferences within your
                        browser settings. However, disabling cookies may affect
                        your ability to use certain parts of our website.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold mb-3 text-white">
                        Changes to This Cookie Policy
                    </h2>
                    <p>
                        We may update this Cookie Policy from time to time. The
                        updated policy will be available on our website.
                    </p>
                </section>

                <section>
                    <h2 className="text-xl font-semibold mb-3 text-white">
                        Contact Us
                    </h2>
                    <p>
                        If you have any questions about our use of cookies or
                        this Cookie Policy, please contact us at{' '}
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
