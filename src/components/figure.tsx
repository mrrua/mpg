/** A headline number that always fits the space it's given: 9.2¢ and $11.254 both stay on one line. */
export function Figure({ children, className = "", ...props }: { children: string; className?: string } & React.HTMLAttributes<HTMLSpanElement>) {
  return <span className="@container block min-w-0"><span className={`figure figure-fit block ${className}`} style={{ "--n": children.length } as React.CSSProperties} {...props}>{children}</span></span>;
}
