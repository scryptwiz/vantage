const ROW_COUNT = 12;

export function MarketsSkeleton() {
  return (
    <div aria-hidden>
      <p className="sr-only">Loading markets</p>
      <ul>
        {Array.from({ length: ROW_COUNT }, (_, index) => (
          <li
            key={index}
            className="h-[3.25rem] border-b border-border bg-muted/40"
          />
        ))}
      </ul>
    </div>
  );
}
