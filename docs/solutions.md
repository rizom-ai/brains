# Solutions

Capabilities combined for a customer situation, and whether each can be delivered today. The ids (A1, C1, …) are rows on [Capabilities](./capabilities.md).

## Who it is for

We target teams and organisations going through a **people change**, and we insert ourselves to solve the **knowledge loss and living-memory problems** that the change creates.

Most of the knowledge at risk is scattered across tools like Confluence, Notion, Google Docs, SharePoint, wikis, chat history, and people's heads. The Brain's job is to become the one place it is captured, searchable and owned.

Every solution can run on the customer's own infrastructure (A38) or be hosted by Rizom, on request (A56).

| Trigger                                                                                            | Code   |
| -------------------------------------------------------------------------------------------------- | ------ |
| **A key person is leaving**: resignation, retirement, promotion out of the role, a long sabbatical | **T1** |
| **A merger, acquisition or internal reorg**: knowledge boundaries move and context gets stranded   | **T2** |
| **Rebuilding after layoffs**: rehiring into roles that were cut                                    | **T3** |
| **Rapid hiring / scaling headcount**                                                               | **T4** |
| **Coverage gaps from leave**: parental, sick or sabbatical clusters                                | **T5** |
| **A function changes hands**: outsourcing, offshoring, or insourcing back from a vendor            | **T6** |

## Trigger coverage at a glance

| Solution                              | T1  | T2  | T3  | T4  | T5  | T6  |
| ------------------------------------- | :-: | :-: | :-: | :-: | :-: | :-: |
| **S1** Departing-expert debrief       |  ✓  |     |  ✓  |     |  ✓  |     |
| **S2** Living team memory             |     |  ✓  |     |  ✓  |     |  ✓  |
| **S3** Onboarding accelerator         |     |     |  ✓  |  ✓  |     |  ✓  |
| **S4** Coverage during leave          |     |     |     |     |  ✓  |     |
| **S5** Merger knowledge consolidation |     |  ✓  |     |     |     |  ✓  |
| **S6** External-facing continuity     |  ✓  |     |     |     |     |     |
| **S7** Org-wide self-service Q&A      |     |     |  ✓  |  ✓  |     |     |

## Detail

Capabilities are listed in setup-to-use order: what you put in first, then what people do with it, then how it is controlled. For example, S1 starts with A1–A4, A41 and A8 (the files, the capture and the editing that fill the brain), moves through A5 and A7 (organising that happens automatically), then A10–A12 (the ways people ask it things), and ends with A27 (who is allowed to see what).

| Solution                               | Knowledge-loss pain it solves                                                                 | Capabilities it combines                                                                                    | Can we deliver it today?                                                                                                                                                                                                                                        |
| -------------------------------------- | --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **S1: Departing-expert debrief**       | Undocumented context walks out the door; "only they knew how to do this"                      | A1, A2, A3, A4, A41, A8, A5, A7, A10, A11, A12, A27                                                         | **Yes** as one brain the team then queries. If several named people must each contribute under their own login, with a record of who added what, that part is **Pilot** (A25, A29–A31).                                                                         |
| **S2: Living team memory**             | Months later the team argues the same decision again, because no one recorded why it was made | A25, A13, A28, A29, A31, A52, A53, A32, A30, A10, A12                                                       | **Yes, with a pilot caveat.** Action items and the board work now; decisions, insights and the shared, attributed memory (A28 decisions, A29–A31, A53) are still being validated. Demo it; frame outcomes as "what teams are starting to see," not a guarantee. |
| **S3: Onboarding accelerator**         | New hires ramp slowly; senior staff are constantly interrupted with the same questions        | A8, A32, A49, A18, A14, A7, A10, A11, A12, A13, A45                                                         | **Yes, with a pilot caveat.** The docs, guides and asking work now. Guided procedures (A14) are a pilot: demo them with a caveat, do not promise them.                                                                                                          |
| **S4: Coverage during leave**          | Person-dependent processes; nobody else knows the steps                                       | A3, A8, A14, A32, A16, A52, A10, A12, A13                                                                   | **Yes, with a pilot caveat.** Writing the steps down and asking about them works now; having the brain walk someone through them (A14) is a pilot.                                                                                                              |
| **S5: Merger knowledge consolidation** | Two organisations, two knowledge bases, no shared search or memory                            | A1, A2, A41, A8, A25, A5, A7, A10, A12, A13, A18, A27, plus A33 / A34 if the two sides keep separate brains | **Partly.** Clean if both sides' content can be brought in as text or files (the drive, A41, makes that easier). Direct import from other tools is **Shelved** (C10).                                                                                           |
| **S6: External-facing continuity**     | A public-facing expert leaves; clients and prospects lose the resource                        | A1, A3, A20, A19, A21, A18, A47, A12, A11, A40, plus A46 if visitors should be able to ask                  | **Yes.** This is the most mature area (personal / professional publishing, live in production).                                                                                                                                                                 |
| **S7: Org-wide self-service Q&A**      | The same questions asked over and over across a growing org                                   | A25, A5, A10, A11, A12, A13, A45, A27                                                                       | **Partly.** Asking in chat, in Studio and from ⌘K works now. The purpose-built "ask the team" experience is **Partly there** (C1).                                                                                                                              |

## Notes

- **Lead with the proven core:** capture (A1–A4), search and ask (A10–A12, and A13 in Discord), publish from the same content (A18–A21), self-hosted or hosted by Rizom (A38, A56). All Production.
- **Self-hosted or hosted.** Every brain can run on the customer's own server, or Rizom sets it up, hosts and maintains it, on request. The files stay theirs either way.
- **The team story is real but young.** Multiple people on one brain (A25–A27) is Shipped. Action items and the board (A28, A52) are Shipped. Decisions, insights and a _shared, attributed team memory_ (A28 decisions, A29–A31, A53) are a Pilot.
- **"Bring your own AI provider" has limits.** The text and search models can be OpenAI, Anthropic or Google, each with its own key, and OpenAI is the exercised path. Local models are a pilot. Do not promise air-gapped.
- **Chat tools.** Discord is the proven one. Slack works, one workspace per brain. Matrix is a pilot.
- **One product, not a range.** The Brain is not sold as Basic / Pro / Enterprise editions with different code. It is one system; capabilities are switched on per customer. Going from "just me" to "the whole team" is a configuration change: not a new licence, a rebuild, or a data migration.
