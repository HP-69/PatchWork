import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Patchwork",
    short_name: "Patchwork",
    description: "Write Markdown and code together, online or off.",
    start_url: "/",
    display: "standalone",
    background_color: "#f6f7f4",
    theme_color: "#2f4a8a",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
