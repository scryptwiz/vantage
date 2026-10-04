import { GapInspector } from "@/components/landing/gap-inspector";
import { JourneyLoop } from "@/components/landing/journey-loop";
import { LandingHero } from "@/components/landing/landing-hero";
import { buttonVariants } from "@/components/ui/button";
import { getLanding } from "@/lib/data";
import { cn } from "@/lib/utils";
import Link from "next/link";

export default function LandingPage() {
  const landing = getLanding();

  return (
    <main>
      <LandingHero
        brand={landing.brand}
        headline={landing.headline}
        support={landing.support}
        primaryCta={landing.primaryCta}
        secondaryCta={landing.secondaryCta}
        promise={landing.promise}
      />
      <GapInspector gaps={landing.gaps} />
      <JourneyLoop steps={landing.loop} />
      <section className="border-t border-border px-5 py-16 md:px-10 md:py-20">
        <div className="mx-auto flex max-w-3xl flex-col items-start gap-5 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">
              Ready to see what moved?
            </h2>
            <p className="mt-2 max-w-md text-sm text-muted-foreground">
              Open intelligence. Cases ranked by divergence — with match class
              and rule risk attached.
            </p>
          </div>
          <Link
            href={landing.primaryCta.href}
            className={cn(buttonVariants({ size: "lg" }))}
          >
            {landing.primaryCta.label}
          </Link>
        </div>
      </section>
    </main>
  );
}
