# Third-party files

Served from this site instead of a CDN, so pages load no third-party resources
(this also keeps browser tracking protection quiet). Each folder keeps its licence.

| Folder | Package | Version |
|---|---|---|
| fonts | Space Grotesk, JetBrains Mono (Google Fonts; latin and latin-ext) | 2026 |
| remixicon | remixicon | 4.5.0 |
| gsap | gsap (gsap.min.js, ScrollTrigger.min.js) | 3.13.0 |
| lenis | lenis | 1.1.20 |
| emailjs | @emailjs/browser | 4.4.1 |
| three | three (three.module.min.js) | 0.170.0 |
| pdfjs | pdfjs-dist (pdf.min.mjs and pdf.worker.min.mjs, renamed to .js) | 4.10.38 |

PDF.js is renamed to `.js` because some static hosts serve `.mjs` with a type
browsers refuse to run as a module.
