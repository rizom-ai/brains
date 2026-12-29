import { type JSX } from "react";
import { defineSection, z, type SectionDefinition } from "@rizom/site";
import { linkSchema, type Link } from "../home/links";
import { Label, lightSchema, PageWrap } from "./common";
import { Lines, pad } from "./how-common";

const benefitsSchema = z.object({
  label: z.string(),
  /** Chinese only: the headline, the line under it, and the promise. */
  headline: z.string().default(""),
  tagline: z.string().default(""),
  center: z.string().default(""),
  proofLabel: z.string(),
  items: z.array(
    z.object({
      light: lightSchema,
      title: z.string(),
      tagline: z.string(),
      proof: z.string(),
      proofBy: z.string().default(""),
      proofLink: linkSchema.default({ label: "", href: "" }),
      behind: linkSchema,
    }),
  ),
});

function BenefitsSection({
  label,
  proofLabel,
  items,
}: z.infer<typeof benefitsSchema>): JSX.Element {
  return (
    <section className="tf-band">
      <PageWrap className="tf-band__inner">
        <div className="tf-stack tf-stack--loose">
          <Label>{label}</Label>
          <ol className="tf-benefits">
            {items.map((item) => (
              <li key={item.title} className="tf-benefit">
                <div className="tf-stack">
                  <span
                    className={`tf-bar-mark tf-bar-mark--wide tf-bar-mark--${item.light}`}
                  />
                  <h3 className="tf-benefit__title">{item.title}</h3>
                </div>
                <div className="tf-stack tf-benefit__words">
                  <p className="tf-benefit__tagline">{item.tagline}</p>
                  <p className="tf-body tf-body--card">
                    <strong>{proofLabel}</strong> {item.proof}
                    {item.proofBy && (
                      <span className="tf-benefit__by"> {item.proofBy}</span>
                    )}
                    {item.proofLink.href && (
                      <>
                        {" "}
                        <a className="tf-link" href={item.proofLink.href}>
                          {item.proofLink.label}
                        </a>
                      </>
                    )}
                  </p>
                  <BehindLink link={item.behind} />
                </div>
              </li>
            ))}
          </ol>
        </div>
      </PageWrap>
    </section>
  );
}

function BehindLink({ link }: { link: Link }): JSX.Element {
  return (
    <a className="tf-link tf-link--start" href={link.href}>
      {link.label}
    </a>
  );
}

export const benefits: SectionDefinition = defineSection(
  benefitsSchema,
  BenefitsSection,
  {
    components: { "zh-TW": BenefitsChinese },
    title: "How — what it means for you",
    description:
      "What the methods mean for the visitor: the label, the word before each proof, and each benefit (light, title, tagline, proof, who gave it, an optional link after it, and the link to the method behind it).",
  },
);

type Benefits = z.infer<typeof benefitsSchema>;

/** What it means for the visitor: three circles round the promise. */
function BenefitsChinese(benefits: Benefits): JSX.Element {
  const { items, headline, tagline, center } = benefits;
  return (
    <section id="benefits" className="tf-zmethod tf-zbenefits">
      <PageWrap className="tf-zmethod__inner">
        <div className="tf-zmethod__head">
          <Label>{benefits.label}</Label>
          <h2 className="tf-zmethod__name tf-reveal">{headline}</h2>
          {tagline && <p className="tf-zmethod__tagline">{tagline}</p>}
        </div>
        <div className="tf-venn" role="list" aria-label={headline}>
          {items.map((item, index) => (
            <div
              key={item.title}
              role="listitem"
              className={`tf-vc tf-v${index + 1} tf-vc--${item.light}`}
            >
              <span className="tf-vbg" aria-hidden="true" />
              <div className="tf-vt">
                <span className="tf-vn">{pad(index)}</span>
                <strong>{item.title}</strong>
                <span>{item.tagline}</span>
              </div>
            </div>
          ))}
          {center && (
            <div role="listitem" className="tf-vcenter">
              <span className="tf-vn">{pad(items.length)}</span>
              <strong>
                <Lines text={center} />
              </strong>
            </div>
          )}
        </div>
      </PageWrap>
    </section>
  );
}
