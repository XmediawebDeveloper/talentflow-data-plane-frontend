import type { Metadata } from "next";
import { Cookie, Mail, SlidersHorizontal, Settings2 } from "lucide-react";
import { Cta } from "@/components/marketing/Cta";
import { LegalPage, type LegalSection } from "@/components/marketing/LegalPage";

// Built-in text, shown only until a Cookies Policy is published in the Control Plane.
const SECTIONS: LegalSection[] = [
  {
    title: "What Are Cookies",
    icon: <Cookie />,
    body: "Cookies are small text files stored on your device when you visit a website. They help the site remember your actions and preferences.",
  },
  {
    title: "How We Use Cookies",
    icon: <Settings2 />,
    body: "We use cookies to keep you signed in, remember your settings, and understand how Talent72 is used so we can improve it.",
  },
  {
    title: "Managing Cookies",
    icon: <SlidersHorizontal />,
    body: "You can control or delete cookies in your browser settings. Blocking essential cookies may stop parts of Talent72 from working.",
  },
  {
    title: "Contact Us",
    icon: <Mail />,
    body: "If you have any questions about this Cookies Policy, please contact us at privacy@talent72.ai.",
  },
];

export const metadata: Metadata = { title: "Cookies Policy" };

export default function CookiesPage() {
  return (
    <LegalPage
      docType="COOKIES_POLICY"
      title="Cookies Policy"
      updated="January 1, 2026"
      sections={SECTIONS}
      lead="What cookies are, how Talent72 uses them, and how you can control them."
      actions={
        <Cta href="mailto:privacy@talent72.ai" variant="secondary" size="sm" arrow="upRight">
          Email our privacy team
        </Cta>
      }
      compact
    />
  );
}
