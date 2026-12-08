import { readIconStudio } from "@/lib/icon-studio-store";
import { IconStudioProvider } from "@/components/icons/IconStudioProvider";
import { readSocialIcons } from "@/lib/social-icon-store";
import { Suspense, type CSSProperties, type ReactNode } from "react";
import type { Metadata } from "next";
import { Instrument_Sans, Inter, Poppins, DM_Sans, Pixelify_Sans } from "next/font/google";
import { buildMetadata } from "@/lib/seo";
import { getIntegrationOptions } from "@/lib/integrations";
import { enabled, trackingIds } from "@/lib/integration-config";
import { getSettings, type Settings } from "@/lib/settings";
import { FONT_OPTIONS, themeCss } from "@/lib/theme";
import { spacingCss } from "@/lib/spacing";
import { Nav } from "@/components/layout/Nav";
import { Footer } from "@/components/layout/Footer";
import { HideOnAdmin } from "@/components/layout/HideOnAdmin";
import { CookieNotice } from "@/components/layout/CookieNotice";
import { ChatWidget } from "@/components/chat/ChatWidget";
import { WhatsAppFloat } from "@/components/layout/WhatsAppFloat";
import { EditPanel } from "@/components/edit/EditPanel";
import { ConsentTracking } from "@/components/tracking/ConsentTracking";
import { SiteCopyProvider } from "@/components/edit/SiteText";
import { COPY_DEFAULTS, COPY_KEYS, type CopyKey } from "@/lib/site-copy";
import { publicDynamicPages } from "@/lib/dynamic-page-store";
import { pagePath } from "@/lib/dynamic-page-policy";
import { StudioChrome } from "@/components/page-studio/StudioChrome";
import { readSiteMotion } from "@/lib/site-motion";
import { SiteMotion } from "@/components/ui/SiteMotion";
import "./globals.css";
import "./ui-experience.css";
import "./site-motion.css";

// Every font the admin can choose is loaded here. The choice sets --font-sans on <html>.
const instrument = Instrument_Sans({ subsets: ["latin"], style: ["normal", "italic"], display: "swap", preload: false, variable: "--font-f-instrument" });
const inter = Inter({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-f-inter" });
const poppins = Poppins({ subsets: ["latin"], weight: ["400", "500", "600", "700"], display: "swap", preload: false, variable: "--font-f-poppins" });
const dm = DM_Sans({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-f-dm" });
// Pixel face is used ONLY for the hero name.
const pixel = Pixelify_Sans({ subsets: ["latin"], weight: ["400", "700"], display: "swap", preload: false, variable: "--font-pixel" });

// Search Console and Meta domain verification codes come from the admin settings.
export async function generateMetadata(): Promise<Metadata> {
  const [cfg, integrations] = await Promise.all([getSettings(), getIntegrationOptions()]);
  const base = buildMetadata();
  return {
    ...base,
    ...(cfg.faviconImage ? { icons: { icon: cfg.faviconImage.startsWith("data:") ? "/site-icon" : cfg.faviconImage } } : {}),
    verification: {
      google: enabled(integrations,"google") ? cfg.googleVerification || undefined : undefined,
      other: enabled(integrations,"domain") && cfg.metaVerification ? { "facebook-domain-verification": [cfg.metaVerification] } : undefined,
    },
  };
}

async function PublicExtras({cfg}:{cfg:Settings}) {
  const [integrations,icons]=await Promise.all([getIntegrationOptions(),readSocialIcons()]);
  const tracking=trackingIds(cfg,integrations,{ga4:process.env.NEXT_PUBLIC_GA_ID,clarity:process.env.NEXT_PUBLIC_CLARITY_ID});
  return <HideOnAdmin>
    <CookieNotice trackingOn={Object.values(tracking).some(Boolean)} />
    {enabled(integrations,"chat") && process.env.ANTHROPIC_API_KEY && <ChatWidget name={integrations.chatName} welcome={integrations.chatWelcome} />}
    <EditPanel />
    {cfg.whatsapp && <WhatsAppFloat href={cfg.whatsapp} iconAsset={icons.whatsapp?.asset} />}
    <ConsentTracking {...tracking} />
  </HideOnAdmin>;
}
export default async function RootLayout({ children }: { children: ReactNode }) {
  const [cfg, iconStudio, studioPages, siteMotion] = await Promise.all([getSettings(),readIconStudio(),publicDynamicPages().catch(()=>[]),readSiteMotion()]);
  const font = FONT_OPTIONS.some((f) => f.value === cfg.fontChoice) ? cfg.fontChoice : "instrument";
  const chrome=studioPages.filter(p=>!p.showHeader||!p.showFooter).map(p=>({path:pagePath(p.slug),showHeader:p.showHeader,showFooter:p.showFooter}));
  const links=studioPages.filter(p=>p.menu).map(p=>({label:p.title,href:pagePath(p.slug)})).sort((a,b)=>a.label.localeCompare(b.label));
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      data-site-release="13"
      className={`${instrument.variable} ${inter.variable} ${poppins.variable} ${dm.variable} ${pixel.variable}`}
      style={{ "--font-sans": `var(--font-f-${font})` } as CSSProperties}
    >
      <body className="font-sans" data-site-motion={siteMotion.enabled?"on":"off"} data-motion-preset={siteMotion.preset} data-motion-speed={siteMotion.speed} data-motion-hover={siteMotion.hover?"on":"off"}>
        <style dangerouslySetInnerHTML={{ __html: themeCss(cfg) + spacingCss(cfg) }} />
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-white"
        >
          Skip to content
        </a>
        <IconStudioProvider settings={iconStudio}>
        <SiteCopyProvider values={Object.fromEntries(COPY_KEYS.filter(key => cfg[key] !== COPY_DEFAULTS[key]).map(key => [key, cfg[key]])) as Partial<Record<CopyKey, string>>}>
        <StudioChrome rules={chrome} part="header"><Nav logo={cfg.logoImage || undefined} logoHeight={Math.min(80, Math.max(20, Number(cfg.logoHeight) || 36))} extraLinks={links}/></StudioChrome>
        <main id="main" tabIndex={-1}>{children}</main>
        <SiteMotion settings={siteMotion} />
        <Suspense fallback={null}><HideOnAdmin><StudioChrome rules={chrome} part="footer"><Footer /></StudioChrome></HideOnAdmin></Suspense>
        <Suspense fallback={null}><PublicExtras cfg={cfg} /></Suspense>
        </SiteCopyProvider>
        </IconStudioProvider>
      </body>
    </html>
  );
}
