export type Theme = "store" | "dev";

export function setTheme(theme: Theme, title: string, indexable = false): void {
  document.documentElement.dataset.theme = theme;
  document.title = title;
  const robots = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
  if (robots) robots.content = indexable ? "index, follow" : "noindex, nofollow";
  const light = document.querySelector<HTMLMetaElement>('meta[name="theme-color"][media="(prefers-color-scheme: light)"]');
  if (light) light.content = theme === "dev" ? "#f5f7fb" : "#ffffff";
}
