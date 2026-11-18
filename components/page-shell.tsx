/** Common frame for the list and settings pages: a scrollable, centered column with a title. */
export function PageShell(props: { title: string; note?: React.ReactNode; actions?: React.ReactNode; wide?: boolean; children: React.ReactNode }) {
  return (
    <div className="h-full overflow-y-auto">
      <div className={`mx-auto flex w-full flex-col gap-6 px-4 py-8 ${props.wide ? "max-w-5xl" : "max-w-3xl"}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl font-semibold tracking-tight">{props.title}</h1>
            {props.note && <p className="mt-1 text-sm text-muted-foreground">{props.note}</p>}
          </div>
          {props.actions && <div className="flex flex-wrap gap-2">{props.actions}</div>}
        </div>
        {props.children}
      </div>
    </div>
  );
}

export const ErrorNote = ({ text }: { text: string }) =>
  text ? <p data-error className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">{text}</p> : null;
