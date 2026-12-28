import pkg from "../../package.json";

/** The release that's running, straight from package.json, so it can't fall behind. */
export function Version({ className = "" }: { className?: string }) {
  return (
    <p className={`flex flex-wrap items-center gap-x-4 gap-y-1 ${className}`}>
      <span className="num">mpg {pkg.version}</span>
      <a className="link link-tap" href="https://github.com/mrrua/mpg/blob/main/CHANGELOG.md" target="_blank" rel="noreferrer">What’s new</a>
    </p>
  );
}
