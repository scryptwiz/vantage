import { CreateMarketClient } from "@/components/create/create-market-client";

export const metadata = { title: "Create market · Vantage" };

export default async function CreateMarketPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const initialQuestion = typeof q === "string" ? q.trim().slice(0, 280) : "";

  return (
    <div className="flex flex-col">
      <div className="border-b border-border px-4 py-4 md:px-6">
        <h1 className="text-lg font-semibold tracking-tight">Create market</h1>
        <p className="text-xs text-muted-foreground">
          Enter the question, deadline, and resolution — then choose where to
          list it.
        </p>
      </div>
      <CreateMarketClient initialQuestion={initialQuestion || undefined} />
    </div>
  );
}
