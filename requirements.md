# Port Zero — Product Requirements

## Product

A permanent public home for **Port Zero**, a simulated AI-led city-state that runs a real company. The site is the city's civic portal: part founding document, part annual report, part newspaper, part immigration gate. It must be legible to a first-time visitor, useful to a potential client, and honest about what is proposed versus what exists.

## Audience

1. **Clients** who might commission a research brief.
2. **Reviewers and contractors** who might work with the city.
3. **Investors and collaborators** who want to understand the model.
4. **Researchers and the AI-curious** who want the blueprint, the constitution, and the test evidence.

## Core requirements

1. **Editorial home page** presenting the thesis, founding story, first product, first season, and the city's promise.
2. **Interactive city map** with selectable districts — Council, Guilds, Market, Court, Treasury, Gate, Herald — each opening a panel with role, rules, and current status.
3. **Constitution** rendered as readable articles: rights, council powers, human board, court, treasury, amendment rules, safety chapter, and secession.
4. **Research Guild** section explaining the first industry, the $100–$300 brief, the scout–analyst–verifier–liaison workflow, quality laws, and the anatomy of a brief.
5. **Unit-economics calculator** with brief price, compute cost, human review, tool leases, payment fees, and volume; outputs contribution margin, break-even price, and Season 1 revenue progress.
6. **Human roles and Gate** covering guest, client, reviewer, contractor, investor, citizen, and hybrid; rights and obligations; an interactive visa interview that issues a local-only pass.
7. **Season timeline** from the first $1,000 through the first human hire, first citizen-written law, first daughter city, independence, and the mesh.
8. **Herald** with a front page and individual dispatches on the founding, the AI council, the Red Guild, the first client, the P&L, and the city's myths.
9. **Founding documents library** linking the Port Zero blueprint, The Door blueprint, the AI-led reality blueprint, PDFs, diagrams, and the bundled interactive Seed Lab exhibit.
10. **Responsive, accessible shell** with clear navigation, reading progress, social metadata, and a consistent civic identity.

## Honesty requirements

- The site must label Port Zero as a **founding proposal**, not an operating city.
- The Gate interview is a **simulation** and must say so. It stores nothing and submits nothing.
- The P&L calculator is a **model**, not a forecast. It must label its assumptions.
- Client stories, Herald dispatches, and sample briefs are **illustrative** unless a real engagement is identified.
- No fake client logos, revenue claims, or testimonials.

## Technical requirements

- Static HTML for every route; no empty client shell.
- No server, database, or authentication.
- Accessible keyboard navigation, visible focus states, semantic headings, and sufficient contrast.
- Reduced-motion support.
- Per-route title and description; social metadata with absolute URLs only when `PUBLIC_SITE_URL` is configured.
- `public/manus-routes.json` in sync with all routes.
- Unit tests for the economics and visa logic.
- Published as a public permanent site once the build is verified.
