# Research: the problem v0.7 addresses

Collected 16 Dec 2026 with web searches. Every point below comes from the source named next to it; nothing here is legal advice. Links were live on that date.

## The problem

Israeli businesses that serve the public must make their websites accessible, and must publish an accessibility statement. The tools most of them use either do not check the Israeli requirements or promise more than they can deliver. Premium sites with 3D and motion are usually the slowest and least accessible of all.

## What the law requires (Israel)

| Point | Source |
|---|---|
| A "public service" provider must make its website accessible. The binding standard is SI 5568 part 1 (September 2023 edition) at level AA, which adopts WCAG 2.0 with national changes | Schwebel Law, "Website and App Accessibility in Israel under the Service Accessibility Regulations", 21 Oct 2026: https://schwebel-law.com/en/writing/website-accessibility-law-israel |
| National changes: 1.2.1–1.2.3 raised to AA (required); 1.2.4–1.2.5 lowered to AAA; **2.4.10 section headings raised from AAA to AA (required)**; 3.1.2 does not apply | same |
| Exempt: an exempt dealer, or average annual turnover up to ILS 100,000 (regulation 35F(g)) | same; also Yaron Meiri, "Website Accessibility Class Actions in Israel", Nov 2026: https://meiri.co/en/blog/website-accessibility-law |
| Every obligor publishes an accessibility statement in a prominent place (regulation 35E): the adjustments made, the coordinator's details where one is required, and contact details for reporting a missing adjustment | Schwebel Law (above); unofficial consolidated text of regulation 35E (psikan.com): https://psikan.com/laws/%D7%AA%D7%A7%D7%A0%D7%95%D7%AA%20%D7%A9%D7%95%D7%95%D7%99%D7%95%D7%9F%20%D7%96%D7%9B%D7%95%D7%99%D7%95%D7%AA%20%D7%9C%D7%90%D7%A0%D7%A9%D7%99%D7%9D%20%D7%A2%D7%9D%20%D7%9E%D7%95%D7%92%D7%91%D7%9C%D7%95%D7%AA%20(%D7%94%D7%AA%D7%90%D7%9E%D7%95%D7%AA%20%D7%A0%D7%92%D7%99%D7%A9%D7%95%D7%AA%20%D7%9C%D7%A9%D7%99%D7%A8%D7%95%D7%AA)%20%D7%A1'%2035%D7%94 |
| An accessibility coordinator is required from 25 employees (section 19MB) | Schwebel Law (above) |
| A deviation is a breach only after a notice and 60 days without a fix (regulation 35A(d)). After that, damages without proof of loss up to ILS 50,000 (indexed) and class actions are possible | Schwebel Law; Meiri (above) |
| Class actions were filed against small businesses over a missing statement alone (Ben Or, Tel Aviv District Court, Jan 2024) | Schwebel Law; Zemach Schneider & Co., 24 Jan 2024: https://zes.co.il/%d7%aa%d7%95%d7%91%d7%a2%d7%a0%d7%95%d7%aa-%d7%99%d7%99%d7%a6%d7%95%d7%92%d7%99%d7%95%d7%aa-%d7%91%d7%a2%d7%99%d7%9c%d7%95%d7%aa-%d7%94%d7%a0%d7%95%d7%92%d7%a2%d7%95%d7%aa-%d7%9c%d7%94%d7%a4%d7%a8/ |
| Recommended defence: accessibility to the standard, a complete statement, an active contact channel, and documented handling of each notice within 60 days | Schwebel Law; Meiri (above) |

## Why the usual answers fall short

| Point | Source |
|---|---|
| The US FTC ordered accessiBe (an Israeli company) to pay $1M. It barred the company from claiming that its overlay makes websites WCAG-compliant without evidence. The complaint cites experts: no automated tool alone can determine conformance; manual testing is required | FTC decision and order, docket C-4817, 21 Apr 2025: https://search.ftc.gov/system/files/ftc_gov/pdf/d-o.222_3156_-_accessibe_final_consent_package_without_signatures-2.pdf ; TechCrunch, 3 Jan 2025 |
| Wix's Accessibility Wizard checks against WCAG 2.2 (not SI 5568), runs only in the site's primary language, and does not guarantee compliance | Wix Help Center, "About the Accessibility Wizard": https://support.wix.com/en/article/accessibility-about-the-accessibility-wizard-5119725 |
| Third-party reviews: the Wix wizard does not check whether an accessibility statement exists, nor link text, text in images, colour-only meaning or zoom | WebGrid (Hebrew): https://webgrid.co.il/he/services/accessibility/wix |
| Wix offers a statement *template* to fill in by hand | Wix Help Center, "Adding an Accessibility Statement": https://support.wix.com/en/article/accessibility-adding-an-accessibility-statement-to-your-site |
| Webflow and Framer now flip layouts for RTL locales, but fixed left/right values, icons, custom code and horizontal animations still need manual work | Framer help, RTL best practices: https://www.framer.com/help/articles/rtl-best-practices/ ; Kookies, 6 Oct 2026: https://www.kookies.io/blog/arabic-rtl-sites-on-webflow |

## 3D and loading speed

| Point | Source |
|---|---|
| A `<canvas>` is not an LCP candidate. A 3D hero that loads Three.js, shaders and models up front delays the elements that are measured | TOSS, "Lazy-Load a Three.js Scene Without Hurting LCP", 10 Nov 2026: https://toss.ae/insights/lazy-load-threejs-scene-without-hurting-lcp/ |
| Recommended pattern: a real `<img>` poster rendered from the scene, `fetchpriority="high"`, fixed size; 3D loaded with dynamic `import()` when visible and idle; keep the poster under reduced motion or Save-Data | same; model-viewer's Lighthouse example: https://modelviewer.dev/examples/lighthouse.html |
| Core Web Vitals "good": LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1 at the 75th percentile of real visits | Nextia, Nov 2026: https://nextia.studio/blog/core-web-vitals-animated-websites (citing web.dev) |

## What v0.7 does with this (D-035–D-037)

- A quality check in the composer, with the Israeli changes built in (2.4.10 is checked as a requirement). It runs on the page in the language being edited, and it reports missing Hebrew text. Each result is either automated, built into the engine, or a manual check. It never claims compliance.
- An accessibility-statement section with the fields regulation 35E names. It is linked from the header and footer of the exported page and checked for sample contact details.
- The export includes a dated report and a request log for the 60-day process.
- Exported 3D heroes paint a poster image first and load the 3D afterwards.

## Not established here

- How many Israeli sites lack a statement, or how much these features are worth to customers. No market data was collected.
- Whether a court or the Commission would accept an automated report as evidence. The report says it is not a certificate.
- The legal text was read in secondary sources (law firm articles) and one unofficial consolidated version of regulation 35E. Check the official gazette before relying on it.
